# API Logics & Route Handler Architecture

*This file outlines the REST API design, Route Handlers, middleware, authentication, external API integrations, and request validation logic.*

---

> **Current Architecture Principle**: Sphinix Mobile intentionally utilizes Next.js Server Actions (documented in `server_actions.md`) for mutations and primary data fetching passes. Standard `app/api/` route handlers are reserved for streaming binaries, OAuth protocol callbacks, and automated search engine crawlers. This minimizes network roundtrips, ensures end-to-end type safety between client and server, and enables smooth non-blocking client navigation.

## 1. Directory Structure & Route Handlers
*   **OAuth Callback Route Handler (`app/api/auth/callback/route.js`)**: Processes Supabase Auth exchange codes following Google OAuth authentication, syncs/upserts user profile information in Prisma, and redirects users to role-appropriate destinations (`/dashboard` or `/`) with origin sanitization (preventing `0.0.0.0:3000` redirect anomalies by prioritizing `NEXT_PUBLIC_BASE_URL` or `BASE_URL`).
*   **Backup Stream Route Handler (`app/api/backup/download/route.js`)**: Streams encrypted JSON database backups directly to admin browsers with streaming HTTP response headers.
*   **Robots & Sitemap Route Handlers (`app/robots.txt/route.js`, `app/sitemap.js`)**: Dynamically generates robot crawling rules and standards-compliant XML sitemaps indexing all published phones, brand hubs, comparisons, and blog articles.
*   **Server Actions Core (`actions/`)**: All main backend database operations, forms, media uploads, and status mutations reside in the `actions/` directory, exporting `async function` definitions marked with `"use server"`.
*   **Modular API Helpers (`lib/`)**: Shared integration clients, S3/R2 storage instances, analytics callers, and AI client initializations reside in `lib/` (e.g. `lib/ai/`, `lib/analytics/`, `lib/r2-client.js`, `lib/mail.js`).

## 2. Global Middleware & Security
*   **Authentication Guards:** Enforced dynamically via layout boundary checks and functional session verification inside each Server Action (`await verifySession()`) using Supabase SSR (`@supabase/ssr`).
*   **Status Protection Security Guard:** Administrative server actions (`trashBlog`, `trashDevice`) enforce a strict safety rule: published posts or devices cannot be trashed directly. They must first be transitioned into `draft` status.
*   **Rate Limiting (`lib/rate-limit.js`):** High-value server actions (e.g. AI Content Generation, Authentication attempts, and Contact Form dispatches) include memory-efficient sliding-window rate limiting to prevent abuse.
*   **Origin Sanitization & Base URL Fallbacks:** Both client and server auth helpers fallback across `NEXT_PUBLIC_BASE_URL`, `BASE_URL`, and `x-forwarded-host` to ensure redirects resolve to the canonical live domain (`https://sphinix.xyz`).
*   **Bot Protection:** Cloudflare Turnstile verification ensures human visitor verification prior to processing authentication or public submission forms.
*   **Service Account Security:** Google Analytics and Search Console integration credentials strictly resolve from environment variables (`GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY`) in production, with a fallback to local `data/google-credentials.json` if environment variables are not set.

## 3. External API Logics & Consumers
While internal endpoints use Server Actions, the application acts as an API Consumer for third-party services:

### 1. Dynamic AI Providers (Gemini, OpenAI, Ollama, OpenRouter, Anthropic, Kilo)
*   **Module Location:** `lib/ai/text-generator.js` & `@google/genai`
*   **Usage:** Generating tech blog content from titles/URLs, extracting device specifications, generating structured JSON for SEO metadata, and validating specifications.
*   **Authentication:** AI configurations (`provider`, `model`, `apiKey`, `temperature`, `systemPrompt`) are resolved dynamically from database settings (`settings.ai`) or `.env` overrides at runtime.

### 2. Jina Reader & Search API (`https://r.jina.ai/` & `https://s.jina.ai/`)
*   **Module Location:** `lib/ai/jina-scraper.js` & `lib/ai/device-query-optimizer.js`
*   **Usage:** 
    1. Scrapes clean Markdown content from external specification URLs bypassing Cloudflare anti-bot blocks.
    2. Executes live web searches for specific technical attributes to eradicate AI hallucinations (`SpecFinderModal`).
    3. Powers the **Cross-Validation & Accuracy Auditor** (`DeviceSpecValidatorModal`), fetching web ground truth to compare against generated device specs.
*   **Pattern:** Server-side `fetch()` with timeout handling, regex markdown table parsing, and retry fallbacks.

### 3. Cloudflare R2 Object Storage (S3-Compatible API)
*   **Module Location:** `lib/r2-client.js` & `actions/media-actions.js`
*   **Usage:**
    - High-speed direct uploads and management of smartphone 4-angle gallery images (`<brand>/<device>/gallery/`).
    - Inline rich-text article posters and device overview images (`<brand>/<device>/posters/`), offloading heavy media from database JSON columns and optimizing global edge caching.
    - Cloudflare CDN edge serving via configured R2 public dev/custom domain.

### 4. Google Analytics 4 (`@google-analytics/data`) & Search Console (`googleapis`)
*   **Module Location:** `lib/analytics/google-clients.js`
*   **Usage:** Fetches 28-day active users, page views, search clicks, and impressions for the admin dashboard metrics widget.
*   **Credentials Resolution:** Dynamically parses `GOOGLE_CLIENT_EMAIL` and `GOOGLE_PRIVATE_KEY` (formatted with newline replacement) or reads `data/google-credentials.json`. Falls back to `getDummySiteKitData()` when credentials are missing.

### 5. Transactional Email Dispatch (SMTP via Nodemailer)
*   **Module Location:** `lib/mail.js` & `actions/contactAction.js`
*   **Usage:** Dispatches verified contact inquiry emails, feedback notices, and automated administrator system alerts.

## 4. Client-Side Data Portability & Comparison Routing
*   **Device Configuration Export:** Client-side generation of structured `.json` payloads via `Blob` and `URL.createObjectURL`, capturing all website-filled values (name, brand, pricing, badges, overview HTML, gallery images, SEO alts, quick specs, detailed spec groups, international affiliate links, expert ratings, and SEO tags).
*   **Device Configuration Import:** Client-side `FileReader` parsing with schema normalization, dirty-form unsaved edits protection, and intelligent fallback for external/AI spec formats (`quickSpecs`, `detailedSpecs`).
*   **Canonical Comparison Slug Routing (`lib/devices/comparison-helpers.js`):**
    - Converts selected comparison device pairs/triplets into canonical, search-engine-friendly hyphenated slugs (e.g. `/compare/apple-iphone-17-pro-max-vs-samsung-galaxy-s26-ultra`).
    - Automatically canonicalizes legacy comma-delimited parameters (`/compare?ids=...`) to permalink `-vs-` routes.

## 5. Error Handling & Validation Guidelines
*   **Prisma Enum Sanitization:** Queries normalize UI status strings (`'draft'`, `'published'`, `'trash'`) to match Prisma schema `StatusType` (`DRAFT`, `PUBLISHED`, `TRASHED`), preventing schema validation exceptions.
*   **Permanent Primary Key Slugs:** The `id` string (e.g., `samsung-galaxy-s26-ultra-copy`) serves as the permanent primary key and URL slug. It is generated upon creation or duplication, but does NOT change when updating device titles later. This ensures external links, comparisons, and SEO URLs do not break.
*   **Standardized Return Format:** All server actions return a consistent JavaScript Object structure: `{ success: boolean, data?: any, error?: string, message?: string, newId?: string }`.
