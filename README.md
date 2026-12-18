# Squarespace Store Auditor, Tech Stack & Product Catalog Extractor

Audit any **Squarespace 7.0 or 7.1** store in seconds. Automatically verify Squarespace sites, detect **45+ integrations, marketing pixels & payment tools**, auto-discover shop collections (even on custom slugs), extract **full product catalogs** with variant pricing, discounts, and stock quantities, and compute **store-level catalog analytics** — all in clean JSON/CSV ready for **spreadsheets, n8n, Make, and AI agents (MCP)**.

Zero browser overhead, ultra-fast execution, and minimal compute cost.

---

## What data does it extract?

### 1. Store Audit & Tech Stack Summary (`recordType: "store_summary"`)
- **Squarespace verification & version:** Confirms whether a domain runs on Squarespace (`7.1` vs `7.0`), extracts site ID, website title, description, currency, country, and timezone.
- **Contact & social intelligence:** Extracts public contact emails and social profiles (Instagram, TikTok, Facebook, X/Twitter, YouTube, Pinterest, LinkedIn) from both structured site data and HTML.
- **45+ Integrations, Pixels & Payment Tools detected (grouped by category):**
  - *Analytics & Pixels:* GA4, Google Tag Manager, Meta Pixel, TikTok Pixel, Pinterest Tag, Snapchat Pixel, Microsoft Clarity, Hotjar, Plausible, Fathom.
  - *Email & Marketing:* Mailchimp, Klaviyo, Flodesk, Kit (ConvertKit), HubSpot, ActiveCampaign, MailerLite, Privy, Squarespace Email Campaigns.
  - *Booking & Scheduling:* Acuity / Squarespace Scheduling, Calendly, Mindbody, Tock, OpenTable.
  - *Payments & BNPL:* Stripe, PayPal, Apple Pay, Afterpay / Clearpay, Klarna, Square.
  - *Commerce, Support & Privacy:* Weglot, Elfsight, Judge.me, Trustpilot, Yotpo, Printful, MemberSpace, Donorbox, SquareWebsites Plugins, Intercom, Zendesk, Tidio, Crisp, LiveChat, Drift, CookieYes, Cookiebot, OneTrust, Termly, Iubenda.
- **Auto-discovered Shop Collections & Catalog Analytics:** Lists discovered shop paths (`/shop`, `/store`, custom slugs) plus total products extracted, in-stock %, on-sale %, average/min/max price, average discount %, top categories, top tags, and newest product date.

### 2. Full Product Catalog (`recordType: "product"`)
- Product ID, slug, title, direct URL, collection path, product type (`physical`, `digital`, `service`, `gift_card`), categories, tags, and added/updated dates.
- Min/max effective price, compare-at regular price, calculated `maxDiscountPercent`, `onSale` flag, stock availability (`available`, `variantCount`, `inStockVariantCount`, `totalStockQuantity`).
- Primary image URL, image count, and optional full `variants` array (SKU, attributes, regular price, sale price, discount %, unlimited/quantity stock).

---

## Use Cases

- **E-commerce & Shopify Migration Agencies:** Audit Squarespace stores at scale (catalog size, variant complexity, installed apps, contact emails) to qualify leads for platform migrations or CRO services.
- **Competitor Price & Inventory Monitoring:** Track competitor product launches, price drops, discounts, and out-of-stock rates on a schedule.
- **Catalog Export & Migration Prep:** Export structured Squarespace product catalogs (with SKUs, variants, images, and categories) into CSV/Excel/JSON.
- **AI Agents & n8n / Make Workflows:** Plug directly into the Apify MCP Server or n8n for instant Squarespace store intelligence.

---

## Input Example

```json
{
  "storeUrls": [
    "https://www.supernaturalkitchen.com",
    "https://www.minna-goods.com"
  ],
  "outputMode": "both",
  "maxProductsPerStore": 250,
  "onlyInStock": false,
  "includeVariants": true,
  "requestDelayMs": 400
}
```

### Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `storeUrls` | `string[]` | *(required)* | List of Squarespace domains or store URLs (you can also pass a direct shop URL like `https://brand.com/shop`). |
| `outputMode` | `string` | `"both"` | `"both"`, `"summary_only"` (fastest), or `"products_only"` (flat product table). |
| `maxProductsPerStore` | `integer` | `250` | Max products to extract per store (`0` = unlimited, capped safely at 10,000). |
| `customShopPaths` | `string[]` | `[]` | Optional custom shop slugs (e.g., `["/merch", "/prints"]`) to check first. Leave empty for automatic discovery. |
| `onlyInStock` | `boolean` | `false` | Exclude products where all variants are out of stock. |
| `includeVariants` | `boolean` | `true` | Include full variant-level breakdown per product. |
| `requestDelayMs` | `integer` | `400` | Polite delay in ms between collection/pagination requests. |

---

## Output Examples

### Store Summary Record
```json
{
  "recordType": "store_summary",
  "storeDomain": "supernaturalkitchen.com",
  "url": "https://www.supernaturalkitchen.com",
  "auditedAt": "2026-12-18T10:30:00.000Z",
  "isSquarespace": true,
  "squarespaceVersion": "7.1",
  "currency": "USD",
  "detectedAppsCount": 9,
  "shopCollectionsFound": ["/shop"],
  "catalogAccessible": true,
  "totalProductsExtracted": 38,
  "catalogAnalytics": {
    "totalProductsExtracted": 38,
    "inStockCount": 35,
    "inStockPercent": 92.11,
    "onSaleCount": 4,
    "onSalePercent": 10.53,
    "averagePrice": 18.45,
    "minPrice": 6.99,
    "maxPrice": 49.99,
    "averageDiscountPercent": 15.0
  }
}
```

### Product Record
```json
{
  "recordType": "product",
  "storeDomain": "supernaturalkitchen.com",
  "collectionPath": "/shop",
  "productId": "61a2f8c9b0e4...",
  "slug": "rainbow-softies",
  "title": "Rainbow Softies Sprinkles",
  "url": "https://www.supernaturalkitchen.com/shop/rainbow-softies",
  "productType": "physical",
  "currency": "USD",
  "minPrice": 9.99,
  "maxPrice": 19.99,
  "onSale": false,
  "available": true,
  "variantCount": 2,
  "inStockVariantCount": 2
}
```

---

## Notes & Limitations

- Only publicly accessible Squarespace storefront pages and public JSON contexts are accessed (no login required).
- Password-protected stores or stores with custom headless storefronts may restrict catalog access; in those cases, the Actor still returns the homepage audit with `catalogAccessible: false`.
