import * as cheerio from 'cheerio';
import type { DetectedApp, SocialLinks } from './types.js';

interface AppSignature {
    name: string;
    category: DetectedApp['category'];
    patterns: RegExp[];
}

const APP_SIGNATURES: AppSignature[] = [
    // Analytics & Pixels
    { name: 'Google Analytics 4', category: 'Analytics & Pixels', patterns: [/gtag\/js\?id=G-/i, /google-analytics\.com/i, /"googleAnalyticsAccountNumber"/i] },
    { name: 'Google Tag Manager', category: 'Analytics & Pixels', patterns: [/googletagmanager\.com\/gtm\.js/i] },
    { name: 'Meta / Facebook Pixel', category: 'Analytics & Pixels', patterns: [/connect\.facebook\.net\/.*\/fbevents\.js/i, /fbq\s*\(/i, /"facebookPixelId"\s*:\s*"[^"]+"/i] },
    { name: 'TikTok Pixel', category: 'Analytics & Pixels', patterns: [/analytics\.tiktok\.com/i, /ttq\.load/i] },
    { name: 'Pinterest Tag', category: 'Analytics & Pixels', patterns: [/s\.pinimg\.com\/ct\/core\.js/i, /pintrk\s*\(/i] },
    { name: 'Snapchat Pixel', category: 'Analytics & Pixels', patterns: [/sc-static\.net\/scevent\.min\.js/i] },
    { name: 'Microsoft Clarity', category: 'Analytics & Pixels', patterns: [/clarity\.ms\/tag/i] },
    { name: 'Hotjar', category: 'Analytics & Pixels', patterns: [/static\.hotjar\.com/i] },
    { name: 'Plausible Analytics', category: 'Analytics & Pixels', patterns: [/plausible\.io\/js/i] },
    { name: 'Fathom Analytics', category: 'Analytics & Pixels', patterns: [/cdn\.usefathom\.com/i] },

    // Email & Marketing
    { name: 'Mailchimp', category: 'Email & Marketing', patterns: [/chimpstatic\.com/i, /mailchimp\.com/i, /list-manage\.com/i] },
    { name: 'Klaviyo', category: 'Email & Marketing', patterns: [/static\.klaviyo\.com/i, /klaviyo\.com\/onsite/i] },
    { name: 'Flodesk', category: 'Email & Marketing', patterns: [/assets\.flodesk\.com/i, /flodesk\.com/i] },
    { name: 'Kit (ConvertKit)', category: 'Email & Marketing', patterns: [/convertkit\.com/i, /ck\.page/i, /f\.convertkit\.com/i] },
    { name: 'HubSpot', category: 'Email & Marketing', patterns: [/js\.hs-scripts\.com/i, /hsforms\.net/i] },
    { name: 'ActiveCampaign', category: 'Email & Marketing', patterns: [/activehosted\.com/i] },
    { name: 'MailerLite', category: 'Email & Marketing', patterns: [/assets\.mailerlite\.com/i, /ml\.mailerlite\.com/i] },
    { name: 'Privy', category: 'Email & Marketing', patterns: [/widget\.privy\.com/i] },
    { name: 'Squarespace Email Campaigns', category: 'Email & Marketing', patterns: [/newsletter-form-wrapper/i, /sqs-block-newsletter/i] },

    // Booking & Scheduling
    { name: 'Acuity / Squarespace Scheduling', category: 'Booking & Scheduling', patterns: [/acuityscheduling\.com/i, /squarespacescheduling\.com/i] },
    { name: 'Calendly', category: 'Booking & Scheduling', patterns: [/assets\.calendly\.com/i, /calendly\.com\//i] },
    { name: 'Mindbody', category: 'Booking & Scheduling', patterns: [/healcode\.com/i, /mindbodyonline\.com/i] },
    { name: 'Tock', category: 'Booking & Scheduling', patterns: [/exploretock\.com/i] },
    { name: 'OpenTable', category: 'Booking & Scheduling', patterns: [/opentable\.com\/widget/i] },

    // Payments & BNPL
    { name: 'Stripe', category: 'Payments & BNPL', patterns: [/js\.stripe\.com/i, /"stripeConnected"\s*:\s*true/i] },
    { name: 'PayPal', category: 'Payments & BNPL', patterns: [/paypal\.com\/sdk\/js/i, /paypalobjects\.com/i, /"paypalConnected"\s*:\s*true/i] },
    { name: 'Apple Pay', category: 'Payments & BNPL', patterns: [/"applePayEnabled"\s*:\s*true/i, /apple-pay/i] },
    { name: 'Afterpay / Clearpay', category: 'Payments & BNPL', patterns: [/afterpay\.com/i, /clearpay\.co/i, /"afterpayEnabled"\s*:\s*true/i] },
    { name: 'Klarna', category: 'Payments & BNPL', patterns: [/klarna\.com/i, /klarnacdn\.net/i, /"klarnaEnabled"\s*:\s*true/i] },
    { name: 'Square', category: 'Payments & BNPL', patterns: [/squareup\.com/i] },

    // Commerce & Extensions
    { name: 'Weglot', category: 'Commerce & Extensions', patterns: [/cdn\.weglot\.com/i] },
    { name: 'Elfsight', category: 'Commerce & Extensions', patterns: [/apps\.elfsight\.com/i, /static\.elfsight\.com/i] },
    { name: 'Judge.me', category: 'Commerce & Extensions', patterns: [/cdn\.judge\.me/i] },
    { name: 'Trustpilot', category: 'Commerce & Extensions', patterns: [/widget\.trustpilot\.com/i] },
    { name: 'Yotpo', category: 'Commerce & Extensions', patterns: [/staticw2\.yotpo\.com/i] },
    { name: 'Printful', category: 'Commerce & Extensions', patterns: [/printful\.com/i] },
    { name: 'MemberSpace', category: 'Commerce & Extensions', patterns: [/memberspace\.com/i] },
    { name: 'Donorbox', category: 'Commerce & Extensions', patterns: [/donorbox\.org/i] },
    { name: 'SquareWebsites Plugins', category: 'Commerce & Extensions', patterns: [/squarewebsites\.org/i] },

    // Customer Support
    { name: 'Intercom', category: 'Customer Support', patterns: [/widget\.intercom\.io/i] },
    { name: 'Zendesk', category: 'Customer Support', patterns: [/static\.zdassets\.com/i] },
    { name: 'Tidio', category: 'Customer Support', patterns: [/code\.tidio\.co/i] },
    { name: 'Crisp Chat', category: 'Customer Support', patterns: [/client\.crisp\.chat/i] },
    { name: 'LiveChat', category: 'Customer Support', patterns: [/cdn\.livechatinc\.com/i] },
    { name: 'Drift', category: 'Customer Support', patterns: [/js\.driftt\.com/i] },

    // Compliance & Privacy
    { name: 'CookieYes', category: 'Compliance & Privacy', patterns: [/cdn-cookieyes\.com/i] },
    { name: 'Cookiebot', category: 'Compliance & Privacy', patterns: [/consent\.cookiebot\.com/i] },
    { name: 'OneTrust', category: 'Compliance & Privacy', patterns: [/cdn\.cookielaw\.org/i, /onetrust/i] },
    { name: 'Termly', category: 'Compliance & Privacy', patterns: [/app\.termly\.io/i] },
    { name: 'Iubenda', category: 'Compliance & Privacy', patterns: [/cdn\.iubenda\.com/i] },
];

export interface HomepageAuditResult {
    isSquarespace: boolean;
    squarespaceSignals: string[];
    squarespaceVersion: string | null;
    siteId: string | null;
    title: string | null;
    metaDescription: string | null;
    currency: string | null;
    country: string | null;
    timeZone: string | null;
    contactEmails: string[];
    socialLinks: SocialLinks;
    detectedApps: DetectedApp[];
    detectedAppsByCategory: Record<string, string[]>;
    candidateNavPaths: string[];
}

export function analyzeSquarespaceHomepage(
    html: string,
    headers: Headers,
    homeJson: Record<string, unknown> | null,
): HomepageAuditResult {
    const $ = cheerio.load(html);
    const squarespaceSignals: string[] = [];

    // 1. Verify Squarespace signals
    const serverHeader = (headers.get('server') || '').toLowerCase();
    if (serverHeader.includes('squarespace') || headers.get('x-contextid')) {
        squarespaceSignals.push('squarespace-http-headers');
    }
    if (/static1\.squarespace\.com|images\.squarespace-cdn\.com/i.test(html)) {
        squarespaceSignals.push('squarespace-cdn');
    }
    if (/Static\.SQUARESPACE_CONTEXT/i.test(html)) {
        squarespaceSignals.push('SQUARESPACE_CONTEXT');
    }
    if (/<!--\s*This is Squarespace/i.test(html)) {
        squarespaceSignals.push('squarespace-html-signature');
    }
    if (homeJson && typeof homeJson === 'object' && ('website' in homeJson || 'websiteSettings' in homeJson)) {
        squarespaceSignals.push('format-json-context');
    }

    const isSquarespace = squarespaceSignals.length > 0;

    // 2. Extract structured website data from ?format=json if available
    const website = (homeJson?.website && typeof homeJson.website === 'object'
        ? homeJson.website
        : null) as Record<string, unknown> | null;
    const websiteSettings = (homeJson?.websiteSettings && typeof homeJson.websiteSettings === 'object'
        ? homeJson.websiteSettings
        : null) as Record<string, unknown> | null;
    const storeSettings = (websiteSettings?.storeSettings && typeof websiteSettings.storeSettings === 'object'
        ? websiteSettings.storeSettings
        : null) as Record<string, unknown> | null;

    // 3. Version detection (7.1 vs 7.0)
    let squarespaceVersion: string | null = null;
    const versionMatch =
        html.match(/"templateVersion"\s*:\s*"([^"]+)"/i) ||
        html.match(/"squarespaceVersion"\s*:\s*"([^"]+)"/i);
    if (versionMatch) {
        squarespaceVersion = versionMatch[1];
    } else if (/data-squarespace-template-version="7\.1"/i.test(html) || /fluid-engine/i.test(html)) {
        squarespaceVersion = '7.1';
    } else if (isSquarespace) {
        squarespaceVersion = '7.0';
    }

    // 4. Metadata
    const siteIdMatch = html.match(/"websiteId"\s*:\s*"([a-f0-9]+)"/i);
    const siteId =
        (typeof website?.id === 'string' ? website.id : null) ||
        (siteIdMatch ? siteIdMatch[1] : null);

    const title =
        (typeof website?.siteTitle === 'string' && website.siteTitle.trim()) ||
        $('title').first().text().trim() ||
        null;

    const metaDescription =
        (typeof website?.siteDescription === 'string' && stripHtml(website.siteDescription)) ||
        $('meta[name="description"]').attr('content')?.trim() ||
        $('meta[property="og:description"]').attr('content')?.trim() ||
        null;

    const currencyMatch =
        html.match(/"currency"\s*:\s*"([A-Z]{3})"/i) ||
        html.match(/"currencyCode"\s*:\s*"([A-Z]{3})"/i);
    const currency =
        (typeof storeSettings?.currency === 'string' ? storeSettings.currency.toUpperCase() : null) ||
        (currencyMatch ? currencyMatch[1].toUpperCase() : null);

    const countryMatch = html.match(/"country"\s*:\s*"([A-Z]{2})"/i);
    const locationObj = (website?.location && typeof website.location === 'object'
        ? website.location
        : null) as Record<string, unknown> | null;
    const country =
        (typeof locationObj?.addressCountry === 'string' && locationObj.addressCountry.trim()) ||
        (countryMatch ? countryMatch[1].toUpperCase() : null);

    const timeZone =
        (typeof website?.timeZone === 'string' ? website.timeZone : null) ||
        (html.match(/"timeZone"\s*:\s*"([^"]+)"/i)?.[1] ?? null);

    // 5. Detect installed integrations, pixels & payment tools
    const combinedScanText = homeJson ? `${html}\n${JSON.stringify(websiteSettings || {})}` : html;
    const detectedApps: DetectedApp[] = [];
    const detectedAppsByCategory: Record<string, string[]> = {};

    for (const sig of APP_SIGNATURES) {
        if (sig.patterns.some((pattern) => pattern.test(combinedScanText))) {
            detectedApps.push({ name: sig.name, category: sig.category });
            if (!detectedAppsByCategory[sig.category]) {
                detectedAppsByCategory[sig.category] = [];
            }
            detectedAppsByCategory[sig.category].push(sig.name);
        }
    }

    // 6. Contact emails (mailto + visible body without scripts/styles)
    const emailSet = new Set<string>();
    $('a[href^="mailto:"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const cleaned = href.replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
        if (isValidContactEmail(cleaned)) {
            emailSet.add(cleaned);
        }
    });

    const $visibleBody = cheerio.load($('body').html() || '');
    $visibleBody('script, style, noscript, svg').remove();
    const bodyText = $visibleBody.root().text();
    const emailMatches = bodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    for (const rawEmail of emailMatches) {
        const cleaned = rawEmail.trim().toLowerCase();
        if (isValidContactEmail(cleaned)) {
            emailSet.add(cleaned);
        }
    }

    // 7. Social links (JSON socialAccounts + HTML links)
    const socialLinks: SocialLinks = {};
    const socialAccounts = Array.isArray(website?.socialAccounts) ? website.socialAccounts : [];
    for (const account of socialAccounts) {
        if (account && typeof account === 'object') {
            const url = (account as Record<string, unknown>).profileUrl;
            if (typeof url === 'string' && url.startsWith('http')) {
                assignSocialLink(socialLinks, url);
            }
        }
    }
    $('a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        if (href.startsWith('http')) {
            assignSocialLink(socialLinks, href);
        }
    });

    // 8. Discover candidate shop collection paths from JSON navigation & HTML links
    const navPathSet = new Set<string>();
    const extractFromNav = (navArray: unknown) => {
        if (!Array.isArray(navArray)) return;
        for (const item of navArray) {
            if (!item || typeof item !== 'object') continue;
            const entry = item as Record<string, unknown>;
            const col = entry.collection as Record<string, unknown> | undefined;
            if (col && typeof col.fullUrl === 'string') {
                const typeName = String(col.typeName || '').toLowerCase();
                const typeNum = Number(col.type);
                if (typeName === 'products' || typeNum === 13 || typeNum === 10 || isShopLikeSlug(col.fullUrl)) {
                    navPathSet.add(normalizePath(col.fullUrl));
                }
            }
            if (Array.isArray(entry.items)) {
                extractFromNav(entry.items);
            }
        }
    };

    extractFromNav(homeJson?.mainNavigation);
    extractFromNav(homeJson?.secondaryNavigation);

    $('header a[href], nav a[href], footer a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
        if (href.startsWith('/') && isShopLikeSlug(href)) {
            navPathSet.add(normalizePath(href));
        }
    });

    return {
        isSquarespace,
        squarespaceSignals,
        squarespaceVersion,
        siteId,
        title,
        metaDescription,
        currency,
        country,
        timeZone,
        contactEmails: Array.from(emailSet).slice(0, 10),
        socialLinks,
        detectedApps,
        detectedAppsByCategory,
        candidateNavPaths: Array.from(navPathSet),
    };
}

function assignSocialLink(socialLinks: SocialLinks, href: string): void {
    const lower = href.toLowerCase();
    if (!socialLinks.instagram && lower.includes('instagram.com/')) socialLinks.instagram = href;
    else if (!socialLinks.tiktok && lower.includes('tiktok.com/')) socialLinks.tiktok = href;
    else if (!socialLinks.facebook && lower.includes('facebook.com/') && !lower.includes('sharer')) socialLinks.facebook = href;
    else if (!socialLinks.twitter && (lower.includes('twitter.com/') || lower.includes('x.com/')) && !lower.includes('intent/')) socialLinks.twitter = href;
    else if (!socialLinks.youtube && (lower.includes('youtube.com/') || lower.includes('youtu.be/'))) socialLinks.youtube = href;
    else if (!socialLinks.pinterest && lower.includes('pinterest.com/')) socialLinks.pinterest = href;
    else if (!socialLinks.linkedin && lower.includes('linkedin.com/')) socialLinks.linkedin = href;
}

export function normalizePath(path: string): string {
    const withoutQuery = path.split('?')[0].split('#')[0].trim();
    const withLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
    return withLeading.length > 1 ? withLeading.replace(/\/+$/, '') : '/';
}

export function isShopLikeSlug(path: string): boolean {
    const lower = path.toLowerCase();
    return /\/(shop|store|products?|merch|catalog|collections?|buy|order|tienda|boutique|prints|books|coffee|goods|apparel|gifts?|all-products)\b/.test(
        lower,
    );
}

function stripHtml(raw: string): string | null {
    const text = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return text || null;
}

function isValidContactEmail(email: string): boolean {
    if (!email || email.length > 100 || !email.includes('@')) return false;
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,12}$/.test(email)) return false;
    const blockedSubstrings = [
        'example.com',
        'sentry.io',
        'squarespace.com',
        'wixpress.com',
        'yourdomain',
        'email.com',
        'domain.com',
        'noreply@',
        'no-reply@',
        '.png',
        '.jpg',
        '.jpeg',
        '.gif',
        '.svg',
        '.webp',
    ];
    return !blockedSubstrings.some((b) => email.includes(b));
}
