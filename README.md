# Squarespace Store Auditor, Tech Stack, Contacts & Product Catalog Extractor

Audit any **Squarespace 7.0 or 7.1** store in seconds. Automatically verify Squarespace sites, flag **legacy 7.0 migration candidates**, detect **65+ integrations, marketing pixels & payment tools**, enrich **contact emails & phone numbers** from `/contact` pages, auto-discover shop collections (even custom slugs), and extract **full product catalogs** with clean descriptions, all gallery images, variant pricing, discounts, and stock quantities.

Zero browser overhead, ultra-fast execution, fair pay-per-event pricing, and ready for **Excel/CSV, n8n, Make, and AI agents (MCP)**.

---

## What data does it extract?

### 1. Store Audit, Tech Stack & Agency Lead Intelligence (`recordType: "store_summary"`)
- **Squarespace verification & version:** Confirms Squarespace, normalizes exact version (`7.0` vs `7.1`), extracts `templateId`, `siteId`, site title, meta description, currency, country, city, and timezone.
- **Contact & social enrichment:** Extracts public emails, phone numbers, and social profiles (Instagram, TikTok, Facebook, X/Twitter, YouTube, Pinterest, LinkedIn) — and automatically checks `/contact`, `/contact-us`, or `/about` when no email is on the homepage.
- **65+ Integrations, Pixels & Payment Tools (grouped by category):**
  - *Analytics & Pixels:* GA4, Google Tag Manager, Google Ads, Meta Pixel, TikTok Pixel, Pinterest Tag, Snapchat Pixel, LinkedIn Insight Tag, Bing UET, Microsoft Clarity, Hotjar, Plausible, Fathom, Triple Whale.
  - *Email & Marketing:* Mailchimp, Klaviyo, Omnisend, Flodesk, Kit (ConvertKit), HubSpot, ActiveCampaign, MailerLite, Privy, Attentive, Squarespace Email Campaigns, Promotional Pop-ups.
  - *Booking & Scheduling:* Acuity / Squarespace Scheduling, Calendly, Mindbody, Tock, OpenTable, FareHarbor.
  - *Payments & BNPL:* Stripe, PayPal, Apple Pay, Afterpay / Clearpay, Klarna, Square.
  - *Commerce, Support & Privacy:* Weglot, Elfsight, Judge.me, Trustpilot, Yotpo, Stamped.io, Printful, Printify, ShipStation, MemberSpace, Outseta, Donorbox, Typeform, Jotform, SquareWebsites Plugins, Member Areas, Subscriptions, Intercom, Zendesk, Gorgias, Tidio, Crisp, LiveChat, Drift, CookieYes, Cookiebot, OneTrust, Termly, Iubenda, reCAPTCHA.
- **Agency Lead Insights (`agencyLeadInsights`):** Flags `isLegacySquarespace70`, `estimatedCatalogTier`, `missingHighValueTools` (e.g., no Klaviyo, no Meta Pixel, no Reviews, no Live Chat), and ready-to-use `outreachHooks`.
- **Catalog Analytics:** Auto-discovered shop paths, total products, in-stock %, on-sale %, average/min/max price, average discount %, top categories/tags, and newest product date.

### 2. Full Product Catalog (`recordType: "product"`)
- Product ID, slug, title, direct URL, clean plain-text `description`, collection path, product type (`physical`, `digital`, `service`, `gift_card`), categories, tags, and added/updated dates.
- Min/max effective price, compare-at regular price, calculated `maxDiscountPercent`, `onSale` flag, stock availability (`available`, `variantCount`, `inStockVariantCount`, `totalStockQuantity`).
- `primaryImage`, `allImages` gallery array, `imageCount`, and optional full `variants` array (SKU, variant title, option attributes, regular/sale price, discount %, stock).

---

## Use Cases

- **Shopify Migration & Redesign Agencies:** Bulk-audit Squarespace domains to find legacy `7.0` sites, large catalogs (`50+` SKUs), missing email/pixel tools, and public contact emails.
- **Competitor Price & Inventory Monitoring:** Track competitor launches, sale discounts, and out-of-stock ratios on a schedule.
- **Catalog Migration & Export:** Export clean Squarespace product catalogs (descriptions, gallery images, SKUs, variant prices) into CSV/JSON for Shopify or WooCommerce imports.
- **AI Agents & n8n / Make Workflows:** Plug directly into the Apify MCP Server or n8n for live Squarespace store intelligence.

---

## Input Example

```json
{
  "storeUrls": [
    "https://www.supernaturalkitchen.com"
  ],
  "outputMode": "both",
  "maxProductsPerStore": 250,
  "crawlContactPage": true,
  "onlyInStock": false,
  "includeVariants": true,
  "includeDescription": true,
  "requestDelayMs": 400
}
```

### Input Parameters

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `storeUrls` | `string[]` | *(required)* | Squarespace domains or store URLs (supports direct shop URLs like `https://brand.com/shop`). |
| `outputMode` | `string` | `"both"` | `"both"`, `"summary_only"` (fastest for lead gen), or `"products_only"` (flat product table). |
| `maxProductsPerStore` | `integer` | `250` | Max products per store (`0` = unlimited, capped safely at 10,000). |
| `customShopPaths` | `string[]` | `[]` | Optional shop paths (e.g., `["/merch", "/prints"]`) to check first. Leave empty for automatic discovery. |
| `crawlContactPage` | `boolean` | `true` | Automatically checks `/contact`, `/contact-us`, or `/about` if no email is found on the homepage. |
| `onlyInStock` | `boolean` | `false` | Exclude out-of-stock products. |
| `includeVariants` | `boolean` | `true` | Include full variant breakdown per product. |
| `includeDescription` | `boolean` | `true` | Include clean plain-text product descriptions. |
| `requestDelayMs` | `integer` | `400` | Polite delay in ms between requests. |

---

## Notes & Limitations

- Only publicly accessible storefront pages and public JSON contexts are accessed (no login required).
- Failed/unreachable domains are **never billed** for the `store-audited` event.
- Password-protected stores may restrict catalog endpoints; in those cases, the homepage audit and tech stack are still returned with `catalogAccessible: false`.
