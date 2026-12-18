import * as cheerio from 'cheerio';
import type { DetectedApp, SocialLinks } from './types.js';

interface AppSignature {
    name: string;
    category: DetectedApp['category'];
    patterns: RegExp[];
}

const APP_SIGNATURES: AppSignature[] = [
    // Analytics & Pixels
    { name: 'Google Analytics 4', category: 'Analytics & Pixels', patterns: [/gtag\/js\?id=G-/i, /google-analytics\.com/i, /"googleAnalyticsAccountNumber"\s*:\s*"[^"]+"/i] },
    { name: 'Google Tag Manager', category: 'Analytics & Pixels', patterns: [/googletagmanager\.com\/gtm\.js/i] },
    { name: 'Google Ads Conversion Tag', category: 'Analytics & Pixels', patterns: [/gtag\/js\?id=AW-/i, /googleadservices\.com\/pagead\/conversion/i] },
    { name: 'Meta / Facebook Pixel', category: 'Analytics & Pixels', patterns: [/connect\.facebook\.net\/.*\/fbevents\.js/i, /fbq\s*\(/i, /"facebookPixelId"\s*:\s*"[^"]+"/i] },
    { name: 'TikTok Pixel', category: 'Analytics & Pixels', patterns: [/analytics\.tiktok\.com/i, /ttq\.load/i] },
    { name: 'Pinterest Tag', category: 'Analytics & Pixels', patterns: [/s\.pinimg\.com\/ct\/core\.js/i, /pintrk\s*\(/i] },
    { name: 'Snapchat Pixel', category: 'Analytics & Pixels', patterns: [/sc-static\.net\/scevent\.min\.js/i] },
    { name: 'LinkedIn Insight Tag', category: 'Analytics & Pixels', patterns: [/snap\.licdn\.com\/li\.lms-analytics/i, /_linkedin_partner_id/i] },
    { name: 'Microsoft / Bing UET', category: 'Analytics & Pixels', patterns: [/bat\.bing\.com\/bat\.js/i] },
    { name: 'Microsoft Clarity', category: 'Analytics & Pixels', patterns: [/clarity\.ms\/tag/i] },
    { name: 'Hotjar', category: 'Analytics & Pixels', patterns: [/static\.hotjar\.com/i] },
    { name: 'Plausible Analytics', category: 'Analytics & Pixels', patterns: [/plausible\.io\/js/i] },
    { name: 'Fathom Analytics', category: 'Analytics & Pixels', patterns: [/cdn\.usefathom\.com/i] },
    { name: 'Triple Whale', category: 'Analytics & Pixels', patterns: [/triplewhale\.com/i, /TriplePixel/i] },

    // Email & Marketing
    { name: 'Mailchimp', category: 'Email & Marketing', patterns: [/chimpstatic\.com/i, /mailchimp\.com/i, /list-manage\.com/i] },
    { name: 'Klaviyo', category: 'Email & Marketing', patterns: [/static\.klaviyo\.com/i, /klaviyo\.com\/onsite/i] },
    { name: 'Omnisend', category: 'Email & Marketing', patterns: [/omnisnippet1\.com/i, /omnisend\.com/i] },
    { name: 'Flodesk', category: 'Email & Marketing', patterns: [/assets\.flodesk\.com/i, /flodesk\.com/i] },
    { name: 'Kit (ConvertKit)', category: 'Email & Marketing', patterns: [/convertkit\.com/i, /ck\.page/i, /f\.convertkit\.com/i] },
    { name: 'HubSpot', category: 'Email & Marketing', patterns: [/js\.hs-scripts\.com/i, /hsforms\.net/i] },
    { name: 'ActiveCampaign', category: 'Email & Marketing', patterns: [/activehosted\.com/i] },
    { name: 'MailerLite', category: 'Email & Marketing', patterns: [/assets\.mailerlite\.com/i, /ml\.mailerlite\.com/i] },
    { name: 'Privy', category: 'Email & Marketing', patterns: [/widget\.privy\.com/i] },
    { name: 'Attentive', category: 'Email & Marketing', patterns: [/cdn\.attn\.tv/i] },
    { name: 'Squarespace Email Campaigns', category: 'Email & Marketing', patterns: [/newsletter-form-wrapper/i, /sqs-block-newsletter/i] },
    { name: 'Squarespace Promotional Pop-up', category: 'Email & Marketing', patterns: [/sqs-popup-overlay/i, /"popupOverlaySettings"/i] },

    // Booking & Scheduling
    { name: 'Acuity / Squarespace Scheduling', category: 'Booking & Scheduling', patterns: [/acuityscheduling\.com/i, /squarespacescheduling\.com/i] },
    { name: 'Calendly', category: 'Booking & Scheduling', patterns: [/assets\.calendly\.com/i, /calendly\.com\//i] },
    { name: 'Mindbody', category: 'Booking & Scheduling', patterns: [/healcode\.com/i, /mindbodyonline\.com/i] },
    { name: 'Tock', category: 'Booking & Scheduling', patterns: [/exploretock\.com/i] },
    { name: 'OpenTable', category: 'Booking & Scheduling', patterns: [/opentable\.com\/widget/i] },
    { name: 'FareHarbor', category: 'Booking & Scheduling', patterns: [/fareharbor\.com/i] },

    // Payments & BNPL
    { name: 'Stripe', category: 'Payments & BNPL', patterns: [/js\.stripe\.com/i, /"stripeConnected"\s*:\s*true/i, /"squarespacePaymentsEnabled"\s*:\s*true/i] },
    { name: 'PayPal', category: 'Payments & BNPL', patterns: [/paypal\.com\/sdk\/js/i, /paypalobjects\.com/i, /"paypalConnected"\s*:\s*true/i] },
    { name: 'Apple Pay', category: 'Payments & BNPL', patterns: [/"applePayEnabled"\s*:\s*true/i, /apple-pay/i] },
    { name: 'Afterpay / Clearpay', category: 'Payments & BNPL', patterns: [/afterpay\.com/i, /clearpay\.co/i, /"afterpayEnabled"\s*:\s*true/i, /"clearpayEnabled"\s*:\s*true/i] },
    { name: 'Klarna', category: 'Payments & BNPL', patterns: [/klarna\.com/i, /klarnacdn\.net/i, /"klarnaEnabled"\s*:\s*true/i] },
    { name: 'Square', category: 'Payments & BNPL', patterns: [/squareup\.com/i] },

    // Commerce & Extensions
    { name: 'Weglot', category: 'Commerce & Extensions', patterns: [/cdn\.weglot\.com/i] },
    { name: 'Elfsight', category: 'Commerce & Extensions', patterns: [/apps\.elfsight\.com/i, /static\.elfsight\.com/i] },
    { name: 'Judge.me', category: 'Commerce & Extensions', patterns: [/cdn\.judge\.me/i] },
    { name: 'Trustpilot', category: 'Commerce & Extensions', patterns: [/widget\.trustpilot\.com/i] },
    { name: 'Yotpo', category: 'Commerce & Extensions', patterns: [/staticw2\.yotpo\.com/i] },
    { name: 'Stamped.io', category: 'Commerce & Extensions', patterns: [/cdn1\.stamped\.io/i] },
    { name: 'Printful', category: 'Commerce & Extensions', patterns: [/printful\.com/i] },
    { name: 'Printify', category: 'Commerce & Extensions', patterns: [/printify\.com/i] },
    { name: 'ShipStation', category: 'Commerce & Extensions', patterns: [/shipstation\.com/i] },
    { name: 'MemberSpace', category: 'Commerce & Extensions', patterns: [/memberspace\.com/i] },
    { name: 'Outseta', category: 'Commerce & Extensions', patterns: [/outseta\.com/i] },
    { name: 'Donorbox', category: 'Commerce & Extensions', patterns: [/donorbox\.org/i] },
    { name: 'Typeform', category: 'Commerce & Extensions', patterns: [/embed\.typeform\.com/i, /typeform\.com\/to\//i] },
    { name: 'Jotform', category: 'Commerce & Extensions', patterns: [/form\.jotform\.com/i, /cdn\.jotfor\.ms/i] },
    { name: 'SquareWebsites Plugins', category: 'Commerce & Extensions', patterns: [/squarewebsites\.org/i] },
    { name: 'Squarespace Member Areas', category: 'Commerce & Extensions', patterns: [/member-areas/i, /"hasMemberAreas"\s*:\s*true/i] },
    { name: 'Squarespace Subscriptions', category: 'Commerce & Extensions', patterns: [/"subscriptionPlan"/i, /sqs-add-to-cart-button.*subscribe/i, /"subscriptionsEnabled"\s*:\s*true/i] },

    // Customer Support
    { name: 'Intercom', category: 'Customer Support', patterns: [/widget\.intercom\.io/i] },
    { name: 'Zendesk', category: 'Customer Support', patterns: [/static\.zdassets\.com/i] },
    { name: 'Gorgias', category: 'Customer Support', patterns: [/config\.gorgias\.chat/i, /gorgias\.io/i] },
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
    { name: 'Google reCAPTCHA', category: 'Compliance & Privacy', patterns: [/google\.com\/recaptcha/i, /gstatic\.com\/recaptcha/i] },
];

export interface HomepageAuditResult {
    isSquarespace: boolean;
    squarespaceSignals: string[];
    squarespaceVersion: string | null;
    templateId: string | null;
    siteId: string | null;
    title: string | null;
    metaDescription: string | null;
    currency: string | null;
    country: string | null;
    city: string | null;
    timeZone: string | null;
    contactEmails: string[];
    phoneNumbers: string[];
    socialLinks: SocialLinks;
    detectedApps: DetectedApp[];
    detectedAppsByCategory: Record<string, string[]>;
    candidateNavPaths: string[];
    contactPageCandidates: string[];
    hasBlog: boolean;
    hasScheduling: boolean;
    hasMemberAreas: boolean;
    hasSubscriptions: boolean;
}

export function extractContactsFromHtml(html: string): {
    emails: string[];
    phones: string[];
    socialLinks: SocialLinks;
} {
    const $ = cheerio.load(html);
    const emailSet = new Set<string>();
    const phoneSet = new Set<string>();
    const socialLinks: SocialLinks = {};

    $('a[href^="mailto:"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const cleaned = decodeURIComponent(href.replace(/^mailto:/i, '').split('?')[0]).trim().toLowerCase();
        if (isValidContactEmail(cleaned)) {
            emailSet.add(cleaned);
        }
    });

    $('a[href^="tel:"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const cleaned = normalizePhone(href.replace(/^tel:/i, '').split('?')[0]);
        if (cleaned) phoneSet.add(cleaned);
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

    $('a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        if (href.startsWith('http')) {
            assignSocialLink(socialLinks, href);
        }
    });

    return {
        emails: Array.from(emailSet).slice(0, 10),
        phones: Array.from(phoneSet).slice(0, 5),
        socialLinks,
    };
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

    // 3. Version detection (normalized strictly to 7.1 vs 7.0)
    let squarespaceVersion: string | null = null;
    const versionMatch =
        html.match(/"templateVersion"\s*:\s*"([^"]+)"/i) ||
        html.match(/"squarespaceVersion"\s*:\s*"([^"]+)"/i);
    if (versionMatch) {
        const rawVer = versionMatch[1].trim();
        squarespaceVersion = rawVer === '7' ? '7.0' : rawVer;
    } else if (/data-squarespace-template-version="7\.1"/i.test(html) || /fluid-engine/i.test(html)) {
        squarespaceVersion = '7.1';
    } else if (isSquarespace) {
        squarespaceVersion = '7.0';
    }

    const templateIdMatch = html.match(/"templateId"\s*:\s*"([a-f0-9]+)"/i);
    const templateId =
        (typeof homeJson?.templateId === 'string' ? homeJson.templateId : null) ||
        (templateIdMatch ? templateIdMatch[1] : null);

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
    const city =
        typeof locationObj?.addressLine2 === 'string' && locationObj.addressLine2.trim()
            ? locationObj.addressLine2.trim()
            : typeof locationObj?.city === 'string' && locationObj.city.trim()
              ? locationObj.city.trim()
              : null;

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

    // 6. Contacts & social links
    const extracted = extractContactsFromHtml(html);
    const emailSet = new Set<string>(extracted.emails);
    const phoneSet = new Set<string>(extracted.phones);
    const socialLinks: SocialLinks = { ...extracted.socialLinks };

    if (typeof website?.contactEmail === 'string' && isValidContactEmail(website.contactEmail.trim().toLowerCase())) {
        emailSet.add(website.contactEmail.trim().toLowerCase());
    }
    if (typeof website?.contactPhoneNumber === 'string') {
        const cleanedPhone = normalizePhone(website.contactPhoneNumber);
        if (cleanedPhone) phoneSet.add(cleanedPhone);
    }

    const socialAccounts = Array.isArray(website?.socialAccounts) ? website.socialAccounts : [];
    for (const account of socialAccounts) {
        if (account && typeof account === 'object') {
            const url = (account as Record<string, unknown>).profileUrl;
            if (typeof url === 'string' && url.startsWith('http')) {
                assignSocialLink(socialLinks, url);
            }
        }
    }

    // 7. Discover shop collections, contact pages, and site capabilities
    const navPathSet = new Set<string>();
    const contactPathSet = new Set<string>();
    let hasBlog = false;

    const inspectPath = (fullUrl: string, typeName = '', typeNum = 0) => {
        const cleaned = normalizePath(fullUrl);
        if (cleaned === '/') return;
        const lowerType = typeName.toLowerCase();
        if (lowerType === 'blog' || typeNum === 1 || /^\/(blog|journal|news|articles)\b/i.test(cleaned)) {
            hasBlog = true;
        }
        if (lowerType === 'products' || typeNum === 13 || typeNum === 10 || isShopLikeSlug(cleaned)) {
            navPathSet.add(cleaned);
        }
        if (/^\/(contact|contact-us|contacto|about|about-us|support|help|faq)\b/i.test(cleaned)) {
            contactPathSet.add(cleaned);
        }
    };

    const extractFromNav = (navArray: unknown) => {
        if (!Array.isArray(navArray)) return;
        for (const item of navArray) {
            if (!item || typeof item !== 'object') continue;
            const entry = item as Record<string, unknown>;
            const col = entry.collection as Record<string, unknown> | undefined;
            if (col && typeof col.fullUrl === 'string') {
                inspectPath(col.fullUrl, String(col.typeName || ''), Number(col.type || 0));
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
        if (href.startsWith('/')) {
            inspectPath(href);
        }
    });

    const detectedNames = new Set(detectedApps.map((a) => a.name));
    const hasScheduling = detectedApps.some((a) => a.category === 'Booking & Scheduling');
    const hasMemberAreas = detectedNames.has('Squarespace Member Areas') || detectedNames.has('MemberSpace');
    const hasSubscriptions = detectedNames.has('Squarespace Subscriptions');

    return {
        isSquarespace,
        squarespaceSignals,
        squarespaceVersion,
        templateId,
        siteId,
        title,
        metaDescription,
        currency,
        country,
        city,
        timeZone,
        contactEmails: Array.from(emailSet).slice(0, 10),
        phoneNumbers: Array.from(phoneSet).slice(0, 5),
        socialLinks,
        detectedApps,
        detectedAppsByCategory,
        candidateNavPaths: Array.from(navPathSet),
        contactPageCandidates: Array.from(contactPathSet),
        hasBlog,
        hasScheduling,
        hasMemberAreas,
        hasSubscriptions,
    };
}

export function mergeSocialLinks(base: SocialLinks, extra: SocialLinks): SocialLinks {
    return {
        instagram: base.instagram || extra.instagram,
        tiktok: base.tiktok || extra.tiktok,
        facebook: base.facebook || extra.facebook,
        twitter: base.twitter || extra.twitter,
        youtube: base.youtube || extra.youtube,
        pinterest: base.pinterest || extra.pinterest,
        linkedin: base.linkedin || extra.linkedin,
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
    return /\/(shop|store|products?|merch|catalog|collections?|buy|order|tienda|boutique|prints|books|coffee|goods|apparel|gifts?|all-products)([/-]|$)/.test(
        lower,
    );
}

export function stripHtml(raw: string): string | null {
    const text = raw
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
    return text || null;
}

function normalizePhone(raw: string): string | null {
    const cleaned = decodeURIComponent(raw).replace(/[^\d+()\-\s.]/g, '').trim();
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return null;
    return cleaned;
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
