import { Actor, log } from 'apify';
import { auditSquarespaceStore, normalizeStoreUrl } from './squarespace.js';
import type { ActorInput } from './types.js';

/**
 * Safely charges a Pay-Per-Event (PPE) event when running on Apify Platform
 * with PPE enabled. Returns true if the user's run budget limit was reached.
 */
async function safeCharge(
    eventName: string,
    idempotencyKey: string,
    count = 1,
): Promise<boolean> {
    try {
        const result = await Actor.charge({
            eventName,
            count,
            idempotencyKey,
        });
        return Boolean(result?.eventChargeLimitReached);
    } catch (err) {
        log.debug(`Skipping PPE charge for '${eventName}': ${err instanceof Error ? err.message : String(err)}`);
        return false;
    }
}

await Actor.init();

try {
    const input = (await Actor.getInput<ActorInput>()) || { storeUrls: [] };

    const rawUrls = Array.isArray(input.storeUrls)
        ? input.storeUrls.map((u) => String(u).trim()).filter(Boolean)
        : [];

    if (rawUrls.length === 0) {
        throw new Error('Input "storeUrls" must contain at least one Squarespace store URL or domain.');
    }

    // Deduplicate stores by normalized domain so users are never charged twice for duplicates
    const uniqueUrls: string[] = [];
    const seenDomains = new Set<string>();
    for (const rawUrl of rawUrls) {
        try {
            const { domain } = normalizeStoreUrl(rawUrl);
            if (!seenDomains.has(domain)) {
                seenDomains.add(domain);
                uniqueUrls.push(rawUrl);
            }
        } catch {
            uniqueUrls.push(rawUrl);
        }
    }

    const outputMode = input.outputMode ?? 'both';
    const maxProductsPerStore = input.maxProductsPerStore ?? 250;
    const customShopPaths = Array.isArray(input.customShopPaths)
        ? input.customShopPaths.map((p) => String(p).trim()).filter(Boolean)
        : [];
    const crawlContactPage = input.crawlContactPage ?? true;
    const onlyInStock = Boolean(input.onlyInStock);
    const includeVariants = input.includeVariants ?? true;
    const includeDescription = input.includeDescription ?? true;
    const requestDelayMs = input.requestDelayMs ?? 400;

    const fetchCatalog = outputMode !== 'summary_only' || maxProductsPerStore !== 0;

    log.info(`Starting Squarespace Store Auditor for ${uniqueUrls.length} unique store(s)`, {
        outputMode,
        maxProductsPerStore,
        crawlContactPage,
        customShopPaths,
        onlyInStock,
    });

    let totalStoresAudited = 0;
    let totalProductsPushed = 0;
    let budgetLimitReached = false;

    for (let i = 0; i < uniqueUrls.length; i++) {
        if (budgetLimitReached) {
            log.warning('User Pay-Per-Event budget limit reached. Stopping cleanly.');
            break;
        }

        const rawUrl = uniqueUrls[i];
        const { summary, products } = await auditSquarespaceStore(rawUrl, {
            maxProductsPerStore:
                outputMode === 'summary_only'
                    ? Math.min(maxProductsPerStore || 250, 250)
                    : maxProductsPerStore,
            customShopPaths,
            crawlContactPage,
            onlyInStock,
            includeVariants,
            includeDescription,
            requestDelayMs,
            fetchCatalog,
        });

        totalStoresAudited += 1;

        if (outputMode === 'both' || outputMode === 'summary_only') {
            await Actor.pushData(summary);
        }

        // Fair billing: only charge 'store-audited' when store audit succeeded without fatal fetch errors
        if (!summary.error) {
            budgetLimitReached = await safeCharge(
                'store-audited',
                `store-${i}-${summary.storeDomain}`,
                1,
            );
        }

        if (outputMode === 'both' || outputMode === 'products_only') {
            const batchSize = 20;
            for (let offset = 0; offset < products.length; offset += batchSize) {
                if (budgetLimitReached) {
                    log.warning('User Pay-Per-Event budget limit reached while pushing products.');
                    break;
                }

                const chunk = products.slice(offset, offset + batchSize);
                await Actor.pushData(chunk);
                totalProductsPushed += chunk.length;

                budgetLimitReached = await safeCharge(
                    'product-extracted',
                    `products-${summary.storeDomain}-${offset}-${chunk.length}`,
                    chunk.length,
                );
            }
        }

        log.info(`Finished ${summary.storeDomain}`, {
            isSquarespace: summary.isSquarespace,
            version: summary.squarespaceVersion,
            appsDetected: summary.detectedAppsCount,
            emailsFound: summary.contactEmails.length,
            shopCollections: summary.shopCollectionsFound,
            productsExtracted: products.length,
        });
    }

    await Actor.setValue('OUTPUT', {
        status: 'completed',
        storesAudited: totalStoresAudited,
        productsPushed: totalProductsPushed,
        budgetLimitReached,
        finishedAt: new Date().toISOString(),
    });

    log.info('Run completed successfully.', {
        storesAudited: totalStoresAudited,
        productsPushed: totalProductsPushed,
    });
} finally {
    await Actor.exit();
}
