# Toolstack & Environment Configuration

*This file documents the tools, libraries, frameworks, database drivers, and configuration settings utilized in the project.*

---

## 1. Core Framework & Runtimes
*   **Framework:** Next.js (Version 16.x with App Router, Server Actions, React Server Components, and Turbopack dev/build bundler)
*   **UI Library:** React (Version 19.x)
*   **Runtime:** Node.js (v20+ LTS recommended)

## 2. Styling, UI & Motion Libraries
*   **CSS Framework:** Tailwind CSS v4 (configured via `@import "tailwindcss";` in `app/globals.css` with OKLCH color tokens)
*   **Component Library:** `shadcn/ui` (Base UI & Radix primitives customized with Tailwind)
*   **Theme Management:** `@teispace/next-themes` (Provides Light/Dark/System mode toggling using `class` strategy)
*   **Top Navigation Progress Bar:** `nextjs-toploader` (`v3.9.x`) powered by `nprogress` for non-blocking horizontal page transition progress, styled with custom glowing purple-to-indigo brand gradients (`linear-gradient(90deg, #8b5cf6, #a855f7, #6366f1)`)
*   **Icon Library:** `lucide-react` (Scalable, tree-shakeable SVG icons)
*   **Animation Library:** `tw-animate-css` and Tailwind CSS transition utilities

## 3. Database, Object Storage & Caching
*   **Database:** PostgreSQL (Supabase PostgreSQL with direct session-mode connection pooler support)
*   **ORM & Query Engine:** Prisma ORM (`@prisma/client`, `prisma`, `@prisma/adapter-pg`, `pg`)
*   **Object Storage (Media CDN):** Cloudflare R2 via AWS SDK S3Client (`@aws-sdk/client-s3`):
    - Smartphone 4-angle gallery uploads (`<brand>/<device>/gallery/`)
    - Description article hero/poster media (`<brand>/<device>/posters/`)
    - Custom brand logos and media assets
*   **Caching Strategy:** Next.js `unstable_cache` with tag invalidation (`revalidateTag`) and path revalidation (`revalidatePath`)

## 4. Advanced Features & Integrations
*   **Geo-IP Location Detection:** `geoip-lite` (Dynamic runtime execution for visitor country code lookup, combined with Vercel `x-vercel-ip-country` & Cloudflare `cf-ipcountry` headers)
*   **Rich Text Editor:** `@tiptap/react`, `@tiptap/starter-kit`, and extensions (Heading, Image, Link, Placeholder, YouTube) for headless content editing in admin panel
*   **Data Visualization:** `recharts` (Admin dashboard analytics charts & dynamic `PublishTrendsChart.jsx` with multi-timeframe filtering)
*   **Analytics APIs:** `@google-analytics/data` (GA4 Data API) and `googleapis` (Search Console API)
*   **AI Integration:** Multi-provider text generation engine (`lib/ai/text-generator.js` & `@google/genai`) supporting Gemini, OpenAI, Anthropic, OpenRouter, Kilo, and Ollama
*   **HTML Sanitization:** `isomorphic-dompurify` (Secures generated HTML output and user rich text)
*   **Web Scraping & Ground-Truth Spec Search:** Jina Reader API (`https://r.jina.ai/`) & Jina Search API (`https://s.jina.ai/`) for clean Markdown web page scraping, single-attribute searches, and automated spec cross-validation (`SpecFinderModal`, `DeviceSpecValidatorModal`)
*   **Privacy & GDPR Compliance:** `CookieConsent.jsx` with Google Analytics gating wrapper (`AnalyticsWrapper.jsx`)
*   **Authentication:** Supabase SSR Auth (`@supabase/ssr`, `@supabase/supabase-js`) & custom signed cookie sessions (`actions/auth.js`)
*   **Bot Protection & CAPTCHA:** Cloudflare Turnstile (`@marsidev/react-turnstile` integrated into authentication forms)
*   **Transactional Email:** `nodemailer` for contact inquiries, system alerts, and notification dispatches

## 5. Development, Linting & Testing
*   **Unit & Integration Testing:** Vitest & React Testing Library (`npx vitest run`)
*   **End-to-End Testing:** Playwright (`npx playwright test`)
*   **Linting:** ESLint (`eslint`, `eslint-config-next`)
*   **Database Migrations:** `npx prisma db push` and `npx prisma migrate dev`
