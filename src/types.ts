export type OutputMode = 'both' | 'summary_only' | 'products_only';

export interface ActorInput {
    storeUrls: string[];
    outputMode?: OutputMode;
    maxProductsPerStore?: number;
    customShopPaths?: string[];
    crawlContactPage?: boolean;
    onlyInStock?: boolean;
    includeVariants?: boolean;
    includeDescription?: boolean;
    requestDelayMs?: number;
}

export interface DetectedApp {
    name: string;
    category:
        | 'Analytics & Pixels'
        | 'Email & Marketing'
        | 'Booking & Scheduling'
        | 'Payments & BNPL'
        | 'Commerce & Extensions'
        | 'Customer Support'
        | 'Compliance & Privacy';
}

export interface SocialLinks {
    instagram?: string;
    tiktok?: string;
    facebook?: string;
    twitter?: string;
    youtube?: string;
    pinterest?: string;
    linkedin?: string;
}

export interface AgencyLeadInsights {
    isLegacySquarespace70: boolean;
    estimatedCatalogTier: 'none' | 'small (<25)' | 'medium (25-100)' | 'large (100-500)' | 'enterprise (500+)';
    hasEcommerceStore: boolean;
    hasContactEmail: boolean;
    hasPhone: boolean;
    hasBlog: boolean;
    hasScheduling: boolean;
    hasMemberAreas: boolean;
    hasSubscriptions: boolean;
    missingHighValueTools: string[];
    outreachHooks: string[];
}

export interface CatalogAnalytics {
    totalProductsExtracted: number;
    inStockCount: number;
    inStockPercent: number;
    onSaleCount: number;
    onSalePercent: number;
    averagePrice: number | null;
    minPrice: number | null;
    maxPrice: number | null;
    averageDiscountPercent: number | null;
    topCategories: Array<{ name: string; count: number }>;
    topTags: Array<{ name: string; count: number }>;
    newestProductDate: string | null;
}

export interface StoreAuditSummary {
    recordType: 'store_summary';
    storeDomain: string;
    url: string;
    auditedAt: string;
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
    contactPageChecked: string | null;
    socialLinks: SocialLinks;
    detectedAppsCount: number;
    detectedApps: DetectedApp[];
    detectedAppsByCategory: Record<string, string[]>;
    shopCollectionsFound: string[];
    catalogAccessible: boolean;
    totalProductsExtracted: number;
    catalogAnalytics: CatalogAnalytics | null;
    agencyLeadInsights: AgencyLeadInsights | null;
    error: string | null;
}

export interface NormalizedVariant {
    id: string;
    title: string;
    sku: string | null;
    attributes: Record<string, string>;
    price: number | null;
    salePrice: number | null;
    effectivePrice: number | null;
    discountPercent: number | null;
    onSale: boolean;
    available: boolean;
    unlimitedStock: boolean;
    stockQuantity: number | null;
}

export interface ProductRecord {
    recordType: 'product';
    storeDomain: string;
    collectionPath: string;
    productId: string;
    slug: string;
    title: string;
    url: string;
    description?: string | null;
    productType: string | null;
    categories: string[];
    tags: string[];
    currency: string | null;
    minPrice: number | null;
    maxPrice: number | null;
    compareAtMinPrice: number | null;
    maxDiscountPercent: number | null;
    onSale: boolean;
    available: boolean;
    variantCount: number;
    inStockVariantCount: number;
    totalStockQuantity: number | null;
    primaryImage: string | null;
    allImages: string[];
    imageCount: number;
    addedAt: string | null;
    updatedAt: string | null;
    variants?: NormalizedVariant[];
}
