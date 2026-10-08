# Lib Functions & Utilities Reference

*This file lists the shared library utilities, helper functions, formatters, modular API abstraction wrappers, and global instances configuration.*

---

## 1. Directory Structure
*   Utility modules and helper functions are situated in: `lib/...`

## 2. Utility References

### Module: `lib/devices/comparison-helpers.js`
*   **Purpose:** Core helper module for the canonical comparison engine, parsing hyphenated permalink slugs and formatting comparison matrices.
*   **Key Functions:**
    *   `buildComparisonSlug(ids)`: Converts an array of device ID strings into a canonical, SEO-friendly hyphenated slug (e.g. `['apple-iphone-17-pro-max', 'samsung-galaxy-s26-ultra']` ➔ `'apple-iphone-17-pro-max-vs-samsung-galaxy-s26-ultra'`).
    *   `parseComparisonSlug(slug)`: Parses a canonical `-vs-` URL slug back into an array of clean device ID strings.
    *   `formatDeviceForComparison(device)`: Normalizes hardware specifications and pricing into standardized comparison rows.
    *   `normalizeComparisonSpecValue(val)`: Standardizes unit labels (RAM, mAh, MP, GHz) for side-by-side spec evaluation.

### Module: `lib/r2-client.js`
*   **Purpose:** Initializes AWS SDK S3Client configured for Cloudflare R2 object storage.
*   **Key Exports:**
    *   `r2Client`: Initialized `S3Client` pointing to `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`.
    *   `R2_CONFIG`: Configuration object exposing `bucketName` and `publicDomain`.
*   **Storage Directory Conventions:**
    *   `<brand>/<device>/gallery/`: 4-angle device gallery photos (`Front View`, `Back View`, `Camera`, `Side Profile`).
    *   `<brand>/<device>/posters/`: Hero and inline article/description posters.
    *   `brands/`: Manufacturer logos and iconography.

### Module: `lib/mail.js`
*   **Purpose:** Transactional email transport layer built on `nodemailer`.
*   **Key Functions:**
    *   `getMailTransporter()`: Creates a reusable SMTP transport using environment variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) or database settings fallback (`settings.smtp`).
    *   `sendMail({ to, subject, html, text })`: Dispatches transactional messages with error handling and fallback logging.

### Module: `lib/rate-limit.js`
*   **Purpose:** In-memory sliding window rate limiter designed to guard high-value endpoints against abuse without external Redis dependencies.
*   **Key Functions:**
    *   `rateLimit(identifier, limit, windowMs)`: Verifies request frequency for a given client IP or user ID, returning `{ success: boolean, remaining: number, reset: number }`.

### Module: `lib/affiliate-helpers.js`
*   **Purpose:** Pure helper module for affiliate country normalization, store link state mutations, and active market counts.
*   **Key Functions:**
    *   `normalizeCountryRecord(c)`: Normalizes country database records, ensuring ISO code, flag, currency symbol, and lowercase store arrays are formatted consistently.
    *   `normalizeAffiliates(affiliates, availableCountries)`: Guarantees active markets structure and default stores exist for every active country record.
    *   `updateStoreInAffiliates(current, countryCode, storeId, field, value)`: Pure state updater for modifying store URL/price entries.
    *   `deleteStoreFromAffiliates(current, countryCode, storeId)`: Pure state updater for removing a store from a country's affiliate links.
    *   `countActiveMarkets(affiliates)`: Returns total count of countries with at least 1 configured store link.

### Module: `lib/utils.js`
*   **Purpose:** Miscellaneous utility functions (formatting, Tailwind class name concatenation, slug formatting, image extraction).
*   **Key Functions:**
    *   `cn(...inputs)`: Merges Tailwind/CSS class names cleanly using `clsx` and `tailwind-merge`.
    *   `generateBlogSlug(title)`: Creates URL-safe slugs for blog dynamic routing.
    *   `generateDeviceSlug(title)`: Generates permanent device ID strings for `/phones/[brandSlug]/[deviceSlug]`.
    *   `generateBrandSlug(brand)`: Generates URL-friendly brand slugs for `/phones/[brandSlug]` dynamic hubs.
    *   `getDeviceFirstImage(device)` / `getFirstImageUrl(device)`: Intelligently extracts the primary display image from either top-level device `images` or nested `specs.images`, returning a valid string URL or fallback placeholder.
    *   `getDeviceImageAlt(device, index)`: Returns targeted SEO alt text for a specific image index.

### Module: `lib/settings-helpers.js`
*   **Purpose:** Deep merging default settings schemas with database JSON values.
*   **Key Functions:**
    *   `deepMergeSettings(target, source)`: Recursively merges target default objects with user override values from PostgreSQL, ensuring missing schema keys are safely populated without crashing the UI.

### Module: `config/default-settings.js`
*   **Purpose:** Single source of truth constant for all default application settings (`defaultSettings`), covering SEO, typography, appearance, analytics, advertisements, comments, localization, maintenance, media, security, and AI defaults.

### Module: `lib/ai/text-generator.js`
*   **Purpose:** Multi-provider LLM text generator driver supporting Gemini, OpenAI, Anthropic, OpenRouter, Kilo, and Ollama.
*   **Key Functions:**
    *   `generateText(prompt, systemInstruction, jsonMode)`: Queries the active AI provider configured in settings or `.env` and returns raw or structured JSON output.

### Module: `lib/ai/device-query-optimizer.js`
*   **Purpose:** Generates targeted search engine query strings for specific smartphone models and technical specification attributes.
*   **Key Functions:**
    *   `buildAttributeSearchQuery(deviceName, brand, groupName, attrName, attrSlug)`: Constructs high-precision search query terms to find exact hardware specifications.
    *   `cleanAttributeSearchMarkdown(markdown)`: Parses raw scraped web content to isolate specification tables and attribute rows.

### Module: `lib/ai/jina-scraper.js`
*   **Purpose:** Integration with Jina Reader & Search API (`https://r.jina.ai/` & `https://s.jina.ai/`).
*   **Key Functions:**
    *   `fetchPageContentWithJina(url, timeoutMs)`: Scrapes clean Markdown text from web URLs with timeout guards.
    *   `searchWebWithJina(query, timeoutMs)`: Executes live web search via Jina to retrieve ground-truth specification data.
    *   `fetchSpecSearchWithJina(deviceName, brand, query)`: Combines query optimization and Jina search for device attributes.

### Module: `lib/analytics/google-clients.js`
*   **Purpose:** Authentication and client initialization for Google Analytics 4 Data API (`@google-analytics/data`) and Google Search Console API (`googleapis`).
*   **Key Functions:**
    *   `getGoogleAuthCredentials()`: Resolves credentials from `.env` (`GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY` with newline replacement) or falls back to `data/google-credentials.json`.
    *   `getGoogleApiClients()`: Returns initialized `BetaAnalyticsDataClient` and Google Webmasters client instances.

### Module: `lib/analytics/dummy-data.js`
*   **Purpose:** Generates mock analytics and search traffic chart data when Google API credentials are not present or when API error boundaries trigger.
*   **Key Functions:**
    *   `getDummySiteKitData()`: Returns fallback metrics, 28-day chart arrays, and channels breakdown.

### Module: `lib/prisma.js`
*   **Purpose:** Singleton Prisma Client instance manager with hot-reload protection for Next.js development server environments.

---

## 3. Global Contexts

### Module: `context/CompareContext.jsx`
*   **Purpose:** Centralized global state provider for managing device comparisons across the application.
*   **Exports:**
    *   `CompareProvider`: Context Provider component wrapping the app.
    *   `useCompare()`: Custom hook to access comparison state (`compareList`, `isCompareOpen`) and toggle actions (`handleToggleCompare`, `clearCompare`).

### Module: `context/SettingsContext.jsx`
*   **Purpose:** Exposes dynamic site settings (such as dynamic typography font sizes and global SEO rules) to client components without prop-drilling.
*   **Exports:**
    *   `SettingsProvider`: Injects settings into CSS custom properties (`--font-size-h1-default`, etc.).
    *   `useSettings()`: Hook to read dynamic site configuration variables.
