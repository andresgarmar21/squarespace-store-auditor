import { log } from 'apify';
import {
    analyzeSquarespaceHomepage,
    extractContactsFromHtml,
    isShopLikeSlug,
    mergeSocialLinks,
    normalizePath,
    stripHtml,
} from './detectors.js';
import type {
    AgencyLeadInsights,
    CatalogAnalytics,
    DetectedApp,
    NormalizedVariant,
    ProductRecord,
    StoreAuditSummary,
} from './types.js';

const USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FALLBACK_SHOP_PATHS = ['/shop', '/store', '/products', '/merch', '/catalog', '/collections', '/tienda'];

export function normalizeStoreUrl(rawInput: string): { origin: string; domain: string; initialPath: string | null } {
    let trimmed = rawInput.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
        trimmed = `https://${trimmed}`;
    }
    const parsed = new URL(trimmed);
    const cleanedPath = normalizePath(parsed.pathname);
    return {
        origin: parsed.origin,
        domain: parsed.hostname.replace(/^www\./i, '').toLowerCase(),
        initialPath: cleanedPath !== '/' ? cleanedPath : null,
    };
}

export async function sleep(ms: number): Promise<void> {
    if (ms <= 0) return;
    await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
    url: string,
    maxRetries = 3,
    timeoutMs = 20000,
): Promise<Response> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                method: 'GET',
                redirect: 'follow',
                signal: controller.signal,
                headers: {
                    'User-Agent': USER_AGENT,
                    Accept: 'text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9',
                },
            });

            clearTimeout(timer);

            if (response.status === 429 || response.status >= 500) {
                const retryAfter = Number(response.headers.get('retry-after')) || attempt * 2;
                if (attempt < maxRetries) {
                    log.warning(`HTTP ${response.status} on ${url}, retrying in ${retryAfter}s (attempt ${attempt}/${maxRetries})`);
                    await sleep(retryAfter * 1000);
                    continue;
                }
            }

            return response;
        } catch (err) {
            clearTimeout(timer);
            lastError = err;
            if (attempt < maxRetries) {
                const backoffMs = attempt * 1500;
                log.warning(`Request failed for ${url}, retrying in ${backoffMs}ms (attempt ${attempt}/${maxRetries})`);
                await sleep(backoffMs);
            }
        }
    }

    throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${url}`);
}

async function fetchJsonSafe(url: string): Promise<Record<string, unknown> | null> {
    try {
        const res = await fetchWithRetry(url, 2, 18000);
        if (!res.ok) return null;
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('json')) return null;
        const parsed = (await res.json()) as unknown;
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

function withFormatJson(rawUrl: string, origin: string): string {
    const resolved = new URL(rawUrl, origin);
    resolved.searchParams.set('format', 'json');
    return resolved.toString();
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

function parseSquarespacePrice(moneyObj: unknown, centsFallback: unknown): number | null {
    if (moneyObj && typeof moneyObj === 'object') {
        const val = (moneyObj as Record<string, unknown>).value;
        if (val !== undefined && val !== null && val !== '') {
            const num = Number(val);
            if (Number.isFinite(num)) return round2(num);
        }
    }
    if (typeof centsFallback === 'number' && Number.isFinite(centsFallback)) {
        return round2(centsFallback / 100);
    }
    if (typeof centsFallback === 'string' && centsFallback.trim() !== '') {
        const num = Number(centsFallback);
        if (Number.isFinite(num)) {
            return centsFallback.includes('.') ? round2(num) : round2(num / 100);
        }
    }
    return null;
}

function parseIsoTimestamp(val: unknown): string | null {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        return new Date(val).toISOString();
    }
    if (typeof val === 'string' && val.trim()) {
        const asNum = Number(val);
        if (Number.isFinite(asNum) && asNum > 1e10) {
            return new Date(asNum).toISOString();
        }
        return val.trim();
    }
    return null;
}

function mapProductType(rawType: unknown): string | null {
    if (typeof rawType === 'string' && rawType.trim()) return rawType.trim().toLowerCase();
    if (rawType === 1) return 'physical';
    if (rawType === 2) return 'digital';
    if (rawType === 3) return 'service';
    if (rawType === 4) return 'gift_card';
    return null;
}

function isProductItem(item: Record<string, unknown>): boolean {
    const sc = (item.structuredContent && typeof item.structuredContent === 'object'
        ? item.structuredContent
        : null) as Record<string, unknown> | null;
    if (Array.isArray(sc?.variants) || Array.isArray(item.variants)) return true;
    if (typeof sc?.productType === 'number' || typeof item.itemType === 'number') return true;
    if (item.price !== undefined || item.priceMoney !== undefined) return true;
    return false;
}

function extractVariants(item: Record<string, unknown>): NormalizedVariant[] {
    const sc = (item.structuredContent && typeof item.structuredContent === 'object'
        ? item.structuredContent
        : null) as Record<string, unknown> | null;
    const rawVariants = Array.isArray(sc?.variants)
        ? sc.variants
        : Array.isArray(item.variants)
          ? item.variants
          : [];

    return rawVariants
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .map((v, idx) => {
            const regularPrice = parseSquarespacePrice(v.priceMoney, v.price);
            const onSaleFlag = Boolean(v.onSale);
            const rawSalePrice = parseSquarespacePrice(v.salePriceMoney, v.salePrice);
            const salePrice =
                onSaleFlag && rawSalePrice !== null && (regularPrice === null || rawSalePrice < regularPrice)
                    ? rawSalePrice
                    : null;
            const effectivePrice = salePrice !== null ? salePrice : regularPrice;

            let discountPercent: number | null = null;
            if (regularPrice !== null && salePrice !== null && regularPrice > 0 && salePrice < regularPrice) {
                discountPercent = round2(((regularPrice - salePrice) / regularPrice) * 100);
            }

            const stockObj = (v.stock && typeof v.stock === 'object' ? v.stock : null) as Record<string, unknown> | null;
            const unlimitedStock = Boolean(v.unlimited ?? stockObj?.unlimited ?? false);
            const qtyRaw = v.qtyInStock ?? stockObj?.quantity;
            const stockQuantity =
                typeof qtyRaw === 'number' && Number.isFinite(qtyRaw) ? qtyRaw : null;
            const available = unlimitedStock || (stockQuantity !== null ? stockQuantity > 0 : true);

            const attributes: Record<string, string> = {};
            if (v.attributes && typeof v.attributes === 'object') {
                for (const [k, val] of Object.entries(v.attributes as Record<string, unknown>)) {
                    if (val !== undefined && val !== null && String(val).trim() !== '') {
                        attributes[k] = String(val).trim();
                    }
                }
            }

            const attrValues = Object.values(attributes);
            const title = attrValues.length > 0 ? attrValues.join(' / ') : 'Default';

            return {
                id: String(v.id ?? `v-${idx}`),
                title,
                sku: typeof v.sku === 'string' && v.sku.trim() ? v.sku.trim() : null,
                attributes,
                price: regularPrice,
                salePrice,
                effectivePrice,
                discountPercent,
                onSale: salePrice !== null,
                available,
                unlimitedStock,
                stockQuantity,
            };
        });
}

export function normalizeSquarespaceProduct(
    item: Record<string, unknown>,
    origin: string,
    storeDomain: string,
    collectionPath: string,
    currency: string | null,
    includeVariants: boolean,
    includeDescription: boolean,
): ProductRecord {
    const sc = (item.structuredContent && typeof item.structuredContent === 'object'
        ? item.structuredContent
        : null) as Record<string, unknown> | null;

    const variants = extractVariants(item);

    let resolvedCurrency = currency;
    if (!resolvedCurrency) {
        const rawVars = Array.isArray(sc?.variants) ? sc.variants : Array.isArray(item.variants) ? item.variants : [];
        const firstVar = rawVars[0] as Record<string, unknown> | undefined;
        const money = firstVar?.priceMoney as Record<string, unknown> | undefined;
        if (typeof money?.currency === 'string') {
            resolvedCurrency = money.currency.toUpperCase();
        }
    }

    const effectivePrices: number[] = [];
    const compareAtPrices: number[] = [];
    const discounts: number[] = [];

    for (const v of variants) {
        if (v.effectivePrice !== null) effectivePrices.push(v.effectivePrice);
        if (v.onSale && v.price !== null) compareAtPrices.push(v.price);
        if (v.discountPercent !== null && v.discountPercent > 0) discounts.push(v.discountPercent);
    }

    if (effectivePrices.length === 0) {
        const basePrice = parseSquarespacePrice(item.priceMoney, item.price);
        const salePrice = item.onSale ? parseSquarespacePrice(item.salePriceMoney, item.salePrice) : null;
        if (salePrice !== null && basePrice !== null && salePrice < basePrice) {
            effectivePrices.push(salePrice);
            compareAtPrices.push(basePrice);
            discounts.push(round2(((basePrice - salePrice) / basePrice) * 100));
        } else if (basePrice !== null) {
            effectivePrices.push(basePrice);
        }
    }

    const inStockVariantCount = variants.filter((v) => v.available).length;
    const anyUnlimited = variants.some((v) => v.unlimitedStock);
    const finiteStocks = variants
        .map((v) => v.stockQuantity)
        .filter((q): q is number => q !== null);
    const totalStockQuantity =
        !anyUnlimited && finiteStocks.length > 0
            ? finiteStocks.reduce((sum, q) => sum + q, 0)
            : null;

    const imageUrls: string[] = [];
    if (typeof item.assetUrl === 'string' && item.assetUrl.startsWith('http')) {
        imageUrls.push(item.assetUrl);
    }
    if (Array.isArray(item.items)) {
        for (const media of item.items) {
            if (media && typeof media === 'object') {
                const url = (media as Record<string, unknown>).assetUrl;
                if (typeof url === 'string' && url.startsWith('http') && !imageUrls.includes(url)) {
                    imageUrls.push(url);
                }
            }
        }
    }
    if (Array.isArray(item.images)) {
        for (const img of item.images) {
            if (typeof img === 'string' && img.startsWith('http') && !imageUrls.includes(img)) {
                imageUrls.push(img);
            }
        }
    }

    const fullUrl = typeof item.fullUrl === 'string' ? item.fullUrl : '';
    const slug = typeof item.urlId === 'string' ? item.urlId : fullUrl.split('/').filter(Boolean).pop() || String(item.id || '');
    const productUrl = fullUrl.startsWith('http')
        ? fullUrl
        : `${origin}${fullUrl.startsWith('/') ? fullUrl : `${collectionPath === '/' ? '' : collectionPath}/${slug}`}`;

    const categories = Array.isArray(item.categories)
        ? item.categories.map((c) => String(c).trim()).filter(Boolean)
        : [];
    const tags = Array.isArray(item.tags)
        ? item.tags.map((t) => String(t).trim()).filter(Boolean)
        : [];

    const record: ProductRecord = {
        recordType: 'product',
        storeDomain,
        collectionPath,
        productId: String(item.id || slug),
        slug,
        title: typeof item.title === 'string' ? item.title.trim() : slug,
        url: productUrl,
        productType: mapProductType(sc?.productType ?? item.itemTypeName ?? item.itemType),
        categories,
        tags,
        currency: resolvedCurrency,
        minPrice: effectivePrices.length > 0 ? Math.min(...effectivePrices) : null,
        maxPrice: effectivePrices.length > 0 ? Math.max(...effectivePrices) : null,
        compareAtMinPrice: compareAtPrices.length > 0 ? Math.min(...compareAtPrices) : null,
        maxDiscountPercent: discounts.length > 0 ? Math.max(...discounts) : null,
        onSale: discounts.length > 0 || Boolean(item.onSale),
        available: variants.length > 0 ? inStockVariantCount > 0 : true,
        variantCount: variants.length,
        inStockVariantCount,
        totalStockQuantity,
        primaryImage: imageUrls[0] || null,
        allImages: imageUrls,
        imageCount: imageUrls.length,
        addedAt: parseIsoTimestamp(item.addedOn ?? item.publishOn),
        updatedAt: parseIsoTimestamp(item.updatedOn),
    };

    if (includeDescription) {
        const rawDesc =
            (typeof item.excerpt === 'string' && item.excerpt.trim()) ||
            (typeof item.body === 'string' && item.body.trim()) ||
            '';
        const cleanDesc = rawDesc ? stripHtml(rawDesc) : null;
        record.description = cleanDesc ? cleanDesc.slice(0, 2000) : null;
    }

    if (includeVariants) {
        record.variants = variants;
    }

    return record;
}

export function computeCatalogAnalytics(products: ProductRecord[]): CatalogAnalytics {
    const total = products.length;
    const inStockCount = products.filter((p) => p.available).length;
    const onSaleProducts = products.filter((p) => p.onSale);

    let minPrice: number | null = null;
    let maxPrice: number | null = null;
    let priceSum = 0;
    let priceCount = 0;

    let discountSum = 0;
    let discountCount = 0;

    const categoryCounts = new Map<string, number>();
    const tagCounts = new Map<string, number>();
    let newestDate: string | null = null;

    for (const p of products) {
        if (p.minPrice !== null) {
            priceSum += p.minPrice;
            priceCount += 1;
            if (minPrice === null || p.minPrice < minPrice) minPrice = p.minPrice;
            if (maxPrice === null || p.minPrice > maxPrice) maxPrice = p.minPrice;
        }
        if (p.onSale && p.maxDiscountPercent !== null) {
            discountSum += p.maxDiscountPercent;
            discountCount += 1;
        }
        for (const cat of p.categories) {
            categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
        }
        for (const tag of p.tags) {
            tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        }
        const dateCandidate = p.addedAt || p.updatedAt;
        if (dateCandidate && (!newestDate || dateCandidate > newestDate)) {
            newestDate = dateCandidate;
        }
    }

    const topCategories = Array.from(categoryCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, count]) => ({ name, count }));

    const topTags = Array.from(tagCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, count]) => ({ name, count }));

    return {
        totalProductsExtracted: total,
        inStockCount,
        inStockPercent: total > 0 ? round2((inStockCount / total) * 100) : 0,
        onSaleCount: onSaleProducts.length,
        onSalePercent: total > 0 ? round2((onSaleProducts.length / total) * 100) : 0,
        averagePrice: priceCount > 0 ? round2(priceSum / priceCount) : null,
        minPrice,
        maxPrice,
        averageDiscountPercent: discountCount > 0 ? round2(discountSum / discountCount) : null,
        topCategories,
        topTags,
        newestProductDate: newestDate,
    };
}

function buildAgencyLeadInsights(params: {
    squarespaceVersion: string | null;
    detectedApps: DetectedApp[];
    totalProducts: number;
    catalogAccessible: boolean;
    contactEmails: string[];
    phoneNumbers: string[];
    hasBlog: boolean;
    hasScheduling: boolean;
    hasMemberAreas: boolean;
    hasSubscriptions: boolean;
    catalogAnalytics: CatalogAnalytics | null;
}): AgencyLeadInsights {
    const isLegacySquarespace70 = params.squarespaceVersion === '7.0';
    const appNames = new Set(params.detectedApps.map((a) => a.name));
    const categories = new Set(params.detectedApps.map((a) => a.category));

    let estimatedCatalogTier: AgencyLeadInsights['estimatedCatalogTier'] = 'none';
    if (params.totalProducts >= 500) estimatedCatalogTier = 'enterprise (500+)';
    else if (params.totalProducts >= 100) estimatedCatalogTier = 'large (100-500)';
    else if (params.totalProducts >= 25) estimatedCatalogTier = 'medium (25-100)';
    else if (params.totalProducts > 0) estimatedCatalogTier = 'small (<25)';

    const missingHighValueTools: string[] = [];
    const outreachHooks: string[] = [];

    if (isLegacySquarespace70) {
        outreachHooks.push('Running legacy Squarespace 7.0 — prime candidate for 7.1 redesign or Shopify migration.');
    }
    if (!appNames.has('Google Analytics 4') && !appNames.has('Google Tag Manager')) {
        missingHighValueTools.push('No GA4 or Google Tag Manager detected');
    }
    if (!appNames.has('Meta / Facebook Pixel') && !appNames.has('TikTok Pixel')) {
        missingHighValueTools.push('No paid social tracking pixel (Meta/TikTok) detected');
    }
    if (!appNames.has('Klaviyo') && !appNames.has('Mailchimp') && !appNames.has('Omnisend') && !appNames.has('Flodesk')) {
        missingHighValueTools.push('No dedicated Email/SMS CRM (Klaviyo/Mailchimp/Omnisend) detected');
        if (params.catalogAccessible) {
            outreachHooks.push('Active e-commerce store with no dedicated email marketing CRM detected.');
        }
    }
    if (!appNames.has('Judge.me') && !appNames.has('Yotpo') && !appNames.has('Trustpilot') && !appNames.has('Stamped.io')) {
        missingHighValueTools.push('No third-party product reviews widget detected');
    }
    if (!categories.has('Customer Support')) {
        missingHighValueTools.push('No live chat or helpdesk widget detected');
    }
    if (params.totalProducts >= 50) {
        outreachHooks.push(`Catalog has ${params.totalProducts}+ products — strong Shopify migration or CRO prospect.`);
    }
    if (params.catalogAnalytics && params.catalogAnalytics.inStockPercent < 80) {
        outreachHooks.push(
            `${round2(100 - params.catalogAnalytics.inStockPercent)}% of extracted products are currently out of stock (inventory/back-in-stock alerts opportunity).`,
        );
    }

    return {
        isLegacySquarespace70,
        estimatedCatalogTier,
        hasEcommerceStore: params.catalogAccessible || params.totalProducts > 0,
        hasContactEmail: params.contactEmails.length > 0,
        hasPhone: params.phoneNumbers.length > 0,
        hasBlog: params.hasBlog,
        hasScheduling: params.hasScheduling,
        hasMemberAreas: params.hasMemberAreas,
        hasSubscriptions: params.hasSubscriptions,
        missingHighValueTools,
        outreachHooks,
    };
}

async function discoverPathsFromSitemap(origin: string): Promise<string[]> {
    try {
        const res = await fetchWithRetry(`${origin}/sitemap.xml`, 2, 12000);
        if (!res.ok) return [];
        const xml = await res.text();
        const locMatches = xml.match(/<loc>([^<]+)<\/loc>/gi) || [];
        const pathCounts = new Map<string, number>();
        const shopSlugs = new Set<string>();

        for (const tag of locMatches) {
            const urlText = tag.replace(/<\/?loc>/gi, '').trim();
            try {
                const parsed = new URL(urlText);
                const segments = parsed.pathname.split('/').filter(Boolean);
                if (segments.length >= 2) {
                    const topLevel = `/${segments[0]}`;
                    pathCounts.set(topLevel, (pathCounts.get(topLevel) || 0) + 1);
                }
                if (segments.length === 1 && isShopLikeSlug(`/${segments[0]}`)) {
                    shopSlugs.add(`/${segments[0]}`);
                }
            } catch {
                // Skip invalid sitemap URL
            }
        }

        const rankedPrefixes = Array.from(pathCounts.entries())
            .filter(([prefix]) => !/^\/(blog|news|journal|events|about|contact|pages|tag|category)/i.test(prefix))
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([prefix]) => prefix);

        return Array.from(new Set([...shopSlugs, ...rankedPrefixes]));
    } catch {
        return [];
    }
}

export interface AuditStoreOptions {
    maxProductsPerStore: number;
    customShopPaths: string[];
    crawlContactPage: boolean;
    onlyInStock: boolean;
    includeVariants: boolean;
    includeDescription: boolean;
    requestDelayMs: number;
    fetchCatalog: boolean;
}

export async function auditSquarespaceStore(
    rawUrl: string,
    options: AuditStoreOptions,
): Promise<{ summary: StoreAuditSummary; products: ProductRecord[] }> {
    const auditedAt = new Date().toISOString();
    let origin = rawUrl;
    let domain = rawUrl.trim().toLowerCase();

    try {
        const normalized = normalizeStoreUrl(rawUrl);
        origin = normalized.origin;
        domain = normalized.domain;

        log.info(`Auditing Squarespace store homepage: ${origin}`);
        const homeRes = await fetchWithRetry(origin);
        if (!homeRes.ok) {
            throw new Error(`Homepage returned HTTP ${homeRes.status}`);
        }

        if (homeRes.url) {
            try {
                const finalParsed = new URL(homeRes.url);
                origin = finalParsed.origin;
                domain = finalParsed.hostname.replace(/^www\./i, '').toLowerCase();
            } catch {
                // Keep initial normalized values
            }
        }

        const html = await homeRes.text();
        const homeJson = await fetchJsonSafe(`${origin}/?format=json`);
        const homeAudit = analyzeSquarespaceHomepage(html, homeRes.headers, homeJson);

        // Optional lightweight contact-page enrichment when no email was found on homepage
        const emailSet = new Set<string>(homeAudit.contactEmails);
        const phoneSet = new Set<string>(homeAudit.phoneNumbers);
        let socialLinks = { ...homeAudit.socialLinks };
        let contactPageChecked: string | null = null;

        if (options.crawlContactPage && emailSet.size === 0) {
            const contactCandidates = Array.from(
                new Set([...homeAudit.contactPageCandidates, '/contact', '/contact-us', '/about']),
            ).slice(0, 3);

            for (const cPath of contactCandidates) {
                try {
                    const cUrl = `${origin}${cPath}`;
                    const cRes = await fetchWithRetry(cUrl, 1, 10000);
                    if (!cRes.ok) continue;
                    const cType = (cRes.headers.get('content-type') || '').toLowerCase();
                    if (!cType.includes('text/html')) continue;
                    const cHtml = await cRes.text();
                    contactPageChecked = cPath;
                    const extra = extractContactsFromHtml(cHtml);
                    for (const em of extra.emails) emailSet.add(em);
                    for (const ph of extra.phones) phoneSet.add(ph);
                    socialLinks = mergeSocialLinks(socialLinks, extra.socialLinks);
                    if (emailSet.size > 0) break;
                } catch {
                    // Ignore unreachable contact paths
                }
            }
        }

        const products: ProductRecord[] = [];
        const seenProductIds = new Set<string>();
        const shopCollectionsFound: string[] = [];
        let catalogAccessible = false;

        if (options.fetchCatalog) {
            const candidateSet = new Set<string>();
            if (normalized.initialPath) {
                candidateSet.add(normalized.initialPath);
            }
            for (const customPath of options.customShopPaths) {
                if (customPath.trim()) {
                    candidateSet.add(normalizePath(customPath));
                }
            }
            const homeCollection = (homeJson?.collection && typeof homeJson.collection === 'object'
                ? homeJson.collection
                : null) as Record<string, unknown> | null;
            if (
                String(homeCollection?.typeName || '').toLowerCase() === 'products' ||
                (Array.isArray(homeJson?.items) &&
                    homeJson.items.some((it) => it && typeof it === 'object' && isProductItem(it as Record<string, unknown>)))
            ) {
                candidateSet.add('/');
            }
            for (const navPath of homeAudit.candidateNavPaths) {
                candidateSet.add(navPath);
            }
            for (const fallback of ['/shop', '/store', '/products']) {
                candidateSet.add(fallback);
            }

            const effectiveLimit = options.maxProductsPerStore === 0 ? 10000 : options.maxProductsPerStore;
            const checkedPaths = new Set<string>();

            const scanCandidatePaths = async (pathsToScan: string[]) => {
                for (const shopPath of pathsToScan) {
                    if (products.length >= effectiveLimit) break;
                    if (checkedPaths.has(shopPath)) continue;
                    checkedPaths.add(shopPath);

                    let nextUrl: string | null = withFormatJson(shopPath, origin);
                    let pageNum = 0;
                    const maxPagesPerCollection = 40;
                    let collectionAddedProducts = false;

                    while (nextUrl && pageNum < maxPagesPerCollection && products.length < effectiveLimit) {
                        pageNum += 1;
                        const data =
                            shopPath === '/' && pageNum === 1 && homeJson
                                ? homeJson
                                : await fetchJsonSafe(nextUrl);
                        if (!data) break;

                        const collection = (data.collection && typeof data.collection === 'object'
                            ? data.collection
                            : null) as Record<string, unknown> | null;
                        const colTypeName = String(collection?.typeName || '').toLowerCase();
                        const colTypeNum = Number(collection?.type);
                        const rawItems = Array.isArray(data.items)
                            ? data.items.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
                            : [];

                        const isProductCollection =
                            colTypeName === 'products' ||
                            colTypeNum === 13 ||
                            colTypeNum === 10 ||
                            rawItems.some((item) => isProductItem(item));

                        if (!isProductCollection) {
                            break;
                        }

                        catalogAccessible = true;
                        if (!shopCollectionsFound.includes(shopPath)) {
                            shopCollectionsFound.push(shopPath);
                        }

                        let newInPage = 0;
                        for (const rawItem of rawItems) {
                            if (!isProductItem(rawItem)) continue;

                            const product = normalizeSquarespaceProduct(
                                rawItem,
                                origin,
                                domain,
                                shopPath,
                                homeAudit.currency,
                                options.includeVariants,
                                options.includeDescription,
                            );

                            if (seenProductIds.has(product.productId)) continue;
                            seenProductIds.add(product.productId);
                            newInPage += 1;

                            if (options.onlyInStock && !product.available) continue;

                            products.push(product);
                            collectionAddedProducts = true;

                            if (products.length >= effectiveLimit) break;
                        }

                        const pagination = (data.pagination && typeof data.pagination === 'object'
                            ? data.pagination
                            : null) as Record<string, unknown> | null;

                        if (newInPage === 0 || !pagination?.nextPage) {
                            nextUrl = null;
                        } else if (typeof pagination.nextPageUrl === 'string' && pagination.nextPageUrl) {
                            nextUrl = withFormatJson(pagination.nextPageUrl, origin);
                        } else if (pagination.nextPageOffset !== undefined && pagination.nextPageOffset !== null) {
                            const offsetUrl = new URL(shopPath, origin);
                            offsetUrl.searchParams.set('offset', String(pagination.nextPageOffset));
                            offsetUrl.searchParams.set('format', 'json');
                            nextUrl = offsetUrl.toString();
                        } else {
                            nextUrl = null;
                        }

                        if (nextUrl) {
                            await sleep(options.requestDelayMs);
                        }
                    }

                    if (collectionAddedProducts) {
                        await sleep(options.requestDelayMs);
                    }
                }
            };

            await scanCandidatePaths(Array.from(candidateSet).slice(0, 10));

            if (shopCollectionsFound.length === 0 && products.length < effectiveLimit) {
                const sitemapPaths = await discoverPathsFromSitemap(origin);
                const pass2Paths = Array.from(new Set([...sitemapPaths, ...FALLBACK_SHOP_PATHS])).slice(0, 10);
                await scanCandidatePaths(pass2Paths);
            }
        }

        const resolvedCurrency = homeAudit.currency || products.find((p) => p.currency)?.currency || null;
        const isSquarespaceFinal = homeAudit.isSquarespace || catalogAccessible;
        const contactEmails = Array.from(emailSet).slice(0, 10);
        const phoneNumbers = Array.from(phoneSet).slice(0, 5);
        const catalogAnalytics = products.length > 0 ? computeCatalogAnalytics(products) : null;

        const agencyLeadInsights = isSquarespaceFinal
            ? buildAgencyLeadInsights({
                  squarespaceVersion: homeAudit.squarespaceVersion,
                  detectedApps: homeAudit.detectedApps,
                  totalProducts: products.length,
                  catalogAccessible,
                  contactEmails,
                  phoneNumbers,
                  hasBlog: homeAudit.hasBlog,
                  hasScheduling: homeAudit.hasScheduling,
                  hasMemberAreas: homeAudit.hasMemberAreas,
                  hasSubscriptions: homeAudit.hasSubscriptions,
                  catalogAnalytics,
              })
            : null;

        const summary: StoreAuditSummary = {
            recordType: 'store_summary',
            storeDomain: domain,
            url: origin,
            auditedAt,
            isSquarespace: isSquarespaceFinal,
            squarespaceSignals: homeAudit.squarespaceSignals,
            squarespaceVersion: homeAudit.squarespaceVersion,
            templateId: homeAudit.templateId,
            siteId: homeAudit.siteId,
            title: homeAudit.title,
            metaDescription: homeAudit.metaDescription,
            currency: resolvedCurrency,
            country: homeAudit.country,
            city: homeAudit.city,
            timeZone: homeAudit.timeZone,
            contactEmails,
            phoneNumbers,
            contactPageChecked,
            socialLinks,
            detectedAppsCount: homeAudit.detectedApps.length,
            detectedApps: homeAudit.detectedApps,
            detectedAppsByCategory: homeAudit.detectedAppsByCategory,
            shopCollectionsFound,
            catalogAccessible,
            totalProductsExtracted: products.length,
            catalogAnalytics,
            agencyLeadInsights,
            error: null,
        };

        return { summary, products };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        log.error(`Error auditing ${origin}: ${message}`);
        const summary: StoreAuditSummary = {
            recordType: 'store_summary',
            storeDomain: domain,
            url: origin,
            auditedAt,
            isSquarespace: false,
            squarespaceSignals: [],
            squarespaceVersion: null,
            templateId: null,
            siteId: null,
            title: null,
            metaDescription: null,
            currency: null,
            country: null,
            city: null,
            timeZone: null,
            contactEmails: [],
            phoneNumbers: [],
            contactPageChecked: null,
            socialLinks: {},
            detectedAppsCount: 0,
            detectedApps: [],
            detectedAppsByCategory: {},
            shopCollectionsFound: [],
            catalogAccessible: false,
            totalProductsExtracted: 0,
            catalogAnalytics: null,
            agencyLeadInsights: null,
            error: message,
        };
        return { summary, products: [] };
    }
}
