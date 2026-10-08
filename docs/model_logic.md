# Model Logic & Schema Design

*This file outlines the PostgreSQL database models, Prisma schemas, JSON configurations, validations, and relational mappings within the project.*

---

## 1. Relational Database Architecture (Prisma & PostgreSQL)
Database persistence is managed via **Prisma ORM** connecting to a PostgreSQL database hosted on Supabase (with direct session-mode connection pooler support).

### Schema File: `prisma/schema.prisma`

---

## 2. Model Definitions & Entities

### Model: `SiteSettings` (Table: `SiteSettings`)
*   **Description:** Stores global application configuration columns formatted as JSON/JsonB. Uses a **Singleton Pattern** where `id = 1`.
*   **Fields:**
    *   `id`: Int (Primary Key, Default: `1`)
    *   `version`: Int (Default: `1`)
    *   `seo`: Json? (Meta titles, meta descriptions, open graph, structured data rules)
    *   `typography`: Json? (Dynamic H1-H3, body paragraph, button font sizes)
    *   `appearance`: Json? (Theme mode, primary brand colors, home/phones/blogs layout limits)
    *   `analytics`: Json? (GA4 property ID, Search Console site URL, visitor stats toggle)
    *   `advertisements`: Json? (Network config, ad placement toggles, in-feed injection frequencies)
    *   `comments`: Json? (Comment enablement, approval flags)
    *   `localization`: Json? (Site language, timezone)
    *   `maintenance`: Json? (Maintenance mode toggle, custom offline message)
    *   `socialMedia`: Json? (Brand social channel links)
    *   `media`: Json? (Max upload size, image compression, WebP conversion, CDN settings)
    *   `security`: Json? (Rate limit rules, reCAPTCHA keys, login attempt caps)
    *   `ai`: Json? (AI feature toggles, active provider, model name, API key, prompt configuration)
    *   `recaptcha`: Json? (Turnstile / reCAPTCHA configuration)
    *   `backups`: Json? (Backup frequency and logs)
    *   `smtp`: Json? (Email service configuration for Nodemailer)
    *   `updatedAt`: DateTime (`@updatedAt`)

---

### Model: `AffiliateCountry` (Table: `AffiliateCountry`)
*   **Description:** Manages multi-country affiliate target markets, localized currency symbols, default retailer lists, and active status for Geo-IP target routing.
*   **Fields:**
    *   `id`: String (Primary Key, `uuid()`)
    *   `name`: String (Country name e.g. `"Italy"`, `"United States"`)
    *   `code`: String (Unique ISO country code e.g. `"IT"`, `"US"`, `"ES"`, `"BD"`)
    *   `flag`: String (Flag emoji e.g. `"🇮🇹"`, `"🇺🇸"`)
    *   `currencySymbol`: String (Localized symbol e.g. `"€"`, `"$"`, `"৳"`, `"CA$"`)
    *   `currencyCode`: String (ISO currency code e.g. `"EUR"`, `"USD"`, `"BDT"`)
    *   `isDefault`: Boolean (Default: `false`, fallback market indicator)
    *   `enabled`: Boolean (Default: `true`)
    *   `order`: Int (Default: `0`)
    *   `stores`: Json? (Array of default store names e.g. `["Amazon Italy", "MediaWorld", "Unieuro"]`)
    *   `createdAt`, `updatedAt`: DateTime

---

### Model: `User` (Table: `User`)
*   **Description:** Manages user profiles, credentials, role-based access control, and Supabase auth synchronization.
*   **Enums:** `UserRole` (`Normal`, `Admin`, `Moderator`, `ContentWriter`)
*   **Fields:**
    *   `id`: String (Primary Key, UUID or Supabase Auth ID)
    *   `email`: String (Unique)
    *   `name`: String
    *   `role`: UserRole Enum (Default: `Normal`)
    *   `emailVerified`: Boolean (Default: `false`)
    *   `createdAt`: DateTime (`@default(now())`)
    *   `modifiedAt`: DateTime (`@updatedAt`)

---

### Model: `DeviceBrand` (Table: `DeviceBrand`)
*   **Description:** Smartphone manufacturer database supporting dedicated SEO landing hubs (`/phones/[brandSlug]`).
*   **Fields:**
    *   `id`: Int (Primary Key, `autoincrement()`)
    *   `name`: String (Unique brand name e.g. `"Samsung"`, `"Apple"`, `"Xiaomi"`)
    *   `slug`: String? (Unique URL slug e.g. `"samsung"`, `"apple"`)
    *   `h1`: String? (Custom SEO H1 header e.g. `"Samsung Phones & Galaxy Specifications"`)
    *   `intro`: String? (Rich intro paragraph and buyer guidance text)
    *   `devices`: Device[] (Relation to `Device` model)
    *   `createdAt`, `updatedAt`: DateTime

---

### Model: `Device` (Table: `Device`)
*   **Description:** Smartphone catalog database. Primary key `id` string serves as the permanent URL slug (`/phones/[brandSlug]/[deviceSlug]`). Includes indexed columns for fast faceted catalog searches and comprehensive JSON payloads for specs and media.
*   **Fields:**
    *   `id`: String (Primary Key / URL Slug). Generated upon creation or duplication, and remains permanent even if the device title is updated later to prevent broken SEO URLs.
    *   `name`: String (Model name e.g. `"Samsung Galaxy S26 Ultra"`)
    *   `brandName`: String (`@map("brand")`, Foreign Key referencing `DeviceBrand.name`)
    *   `deviceBrand`: Relation to `DeviceBrand` (`onDelete: Cascade`)
    *   `price`: String (e.g. `"$1,199"`)
    *   `rating`: Float (Default: `0`)
    *   `isNew`: Boolean (Default: `false`)
    *   `isTopRated`: Boolean (Default: `false`)
    *   `status`: StatusType Enum (`DRAFT`, `PUBLISHED`, `TRASHED`)
    *   **Extracted Hardware Columns for High-Speed Filtering:**
        *   `batteryMah`: Int? (e.g. `5000`)
        *   `cameraMainMp`: Int? (e.g. `200`)
        *   `displaySize`: Float? (e.g. `6.8`)
        *   `ramMinGb`: Int? (e.g. `12`)
        *   `ramMaxGb`: Int? (e.g. `16`)
        *   `storageOptionsGb`: Int[] (e.g. `[256, 512, 1024]`)
        *   `chipset`: String? (e.g. `"Snapdragon 8 Gen 5"`)
        *   `os`: String? (e.g. `"Android 16"`)
        *   `bluetoothVersion`: String? (e.g. `"5.4"`)
        *   `wifiVersion`: String? (e.g. `"Wi-Fi 7"`)
        *   `hasNfc`: Boolean?
    *   `specs`: Json (Comprehensive payload housing `quickSpecs`, `detailedSpecs`, `description` with Cloudflare R2 poster links, `expertRatings`, 4-angle `images`, `imageAlts`, `affiliates`, `allowReviews`, and `seo` metadata).
    *   `createdAt`, `updatedAt`: DateTime
*   **Composite Performance Indexes:**
    *   `@@index([status, createdAt])`
    *   `@@index([status, brandName, createdAt])`
    *   `@@index([status, batteryMah])`
    *   `@@index([status, displaySize])`
    *   `@@index([status, cameraMainMp])`
    *   `@@index([status, ramMinGb, ramMaxGb])`

---

### Model: `Blog` & `BlogCategory` (Tables: `Blog`, `BlogCategory`)
*   **Description:** Content articles for the tech news and benchmark blog.
*   **Fields (`Blog`):**
    *   `id`: Int (Primary Key, `autoincrement()`)
    *   `title`: String
    *   `excerpt`: String?
    *   `date`: String
    *   `readTime`: String?
    *   `author`: String
    *   `category`: String (Default: `"General"`)
    *   `categoryId`: Int? (Foreign Key to `BlogCategory`)
    *   `color`: String?
    *   `image`: String?
    *   `content`: String (HTML content output from Tiptap editor with Cloudflare R2 media links)
    *   `status`: StatusType Enum (`DRAFT`, `PUBLISHED`, `TRASHED`)
    *   `seo`: Json? (`metaTitle`, `metaDescription`, `keywords`)
    *   `createdAt`, `updatedAt`: DateTime
    *   `@@index([status])`

---

### Models: `DeviceAttribute`, `DeviceGroup`, `DeviceFilter`, `RatingBar`
*   **Description:** Normalization and configuration tables for dynamic mobile spec groups, sidebar filters, and rating criteria.
*   **Key Fields:**
    *   `DeviceGroup`: `id` (Int PK), `name` (Unique), `order`, `attributes` (Relation).
    *   `DeviceAttribute`: `id` (String PK), `name`, `slug` (Unique), `terms` (String[]), `group`, `groupId` (FK to `DeviceGroup`), `placeholder`, `order`.
    *   `DeviceFilter`: `id` (String PK), `title`, `attributeSlug`, `options` (String[]), `order`.
    *   `RatingBar`: `id` (String PK), `name`, `slug` (Unique), `description`, `defaultValue`, `order`.

---

## 3. Data Caching & Merging Logic

1. **Singleton Helper (`getSettingsRow()`)**:
   ```javascript
   prisma.siteSettings.upsert({
     where: { id: 1 },
     update: {},
     create: { id: 1 }
   })
   ```
2. **Layered Settings Hydration Pipeline**:
   ```
   defaultSettings (code) ──► PostgreSQL (DB Row 1) ──► deepMergeSettings() ──► Cached Settings
   ```
3. **Aggressive Cache Layer (`unstable_cache`)**:
   Settings queries are wrapped in Next.js `unstable_cache` with tag `['site-settings']`. Updating settings invalidates the cache via `revalidateTag('site-settings')`.
