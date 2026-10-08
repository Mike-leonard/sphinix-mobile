# Design & UX Architecture

*This file outlines the visual design, user experience (UX) flows, layout structure, and component design patterns for the Sphinix Mobile project.*

---

## 1. Visual Design & Theme
*   **Color Palette:**
    *   **Primary (Brand):** Vibrant Purples. `brand-400` (#a855f7) used heavily in dark mode for a glowing effect, and a deeper `brand-600` (#7c3aed) used in light mode for strict high-contrast legibility.
    *   **Background (Dark):** Deep premium navy/black. Base background is `#090d16`, with `slate-900` (#0f172a) and `slate-950` used for layered surfaces and cards.
    *   **Background (Light):** Clean, spacious whites. Base background is `slate-50` (#f8fafc) with pure `white` (#ffffff) used for elevated surfaces.
    *   **Button Text States:** Public action buttons (e.g. "View All Phones" and "Read More Blogs") implement explicit light/dark contrast (`text-slate-900 dark:text-white`) with active hover states returning to brand accents (`hover:text-brand-600 dark:hover:text-brand-400`).
*   **Unified Neutral Card Backgrounds (Pruned Card Gradients):**
    *   Previously, devices utilized manual `cardGradient` color selection. This was pruned across the database and frontend in favor of cohesive neutral gradients (`from-slate-100 to-slate-200/50` in light mode, `from-slate-800/80 to-slate-900/80` in dark mode). This ensures hero carousels, comparison drawers, thumbnails, and catalog cards maintain visual consistency and high contrast without color bleeding.
*   **Typography:**
    *   **Family:** `Plus Jakarta Sans`, falling back to standard sans-serif system fonts.
    *   **Usage:** Features tight tracking (`tracking-tight`) for headings to give a modern tech feel, and wider tracking (`tracking-wider`) for small uppercase eyebrow labels. Global sizes are dynamic and managed via `SettingsContext` and injected CSS variables (`--font-size-h1-default`, etc.).
*   **Design Paradigm:** 
    *   **Modern Premium & Subtle Glassmorphism:** Uses vibrant, blurred gradient meshes behind device mockups. Employs soft shadows (`shadow-sm`, `shadow-md`), rounded corners (`rounded-2xl`, `rounded-3xl`), and 1px subtle borders (`border-slate-200` in light mode, `border-slate-800` in dark mode) to define layers without heavy lines.

## 2. Layout Structure & Responsive Controls
*   **Global Layout:**
    *   Tailwind CSS v4 handles styling and layout boundaries.
    *   Responsive design strategy is mobile-first, capping out at a `max-w-7xl` or `max-w-[1400px]` centered container for ultra-wide desktop monitors.
*   **Top Navigation Progress Bar (OpenAI Developers Loading Style):**
    *   Mounted in `app/layout.js` via `nextjs-toploader` to eliminate full-page route-blocking skeletons.
    *   Anchored at the very top edge of the browser (`position: fixed; top: 0; left: 0; width: 100%; height: 3px; z-index: 999999;`).
    *   Features a vibrant glowing gradient: `linear-gradient(90deg, #8b5cf6 0%, #a855f7 50%, #6366f1 100%)` with an animated glowing head peg (`box-shadow: 0 0 14px #8b5cf6, 0 0 6px #a855f7`).
    *   Completely non-blocking (`pointer-events: none !important`), allowing visitors to view and interact with the active page during asynchronous route transitions.
*   **Navigation Structure:**
    *   Desktop: Horizontal top navigation with an always-visible search input and quick links.
    *   Tablet/Mobile: Collapses into a Hamburger Menu with sliding overlays placed inside `<Sheet>` containers.
    *   **Theme Management:** Next-Themes `ThemeProvider` handles the `class` toggle, appending `.dark` to the HTML tag instantly without flashing.
*   **Brand Taxonomy Hubs (`/phones/[brandSlug]`):**
    *   Dedicated landing hubs for smartphone manufacturers featuring customizable H1 headers, brand description introductions, logo displays, and targeted brand catalogs.
*   **Admin Dashboard Layout:**
    *   A permanent vertical `DashboardSidebar` tracks navigation state. The main content pane implements strict width caps and independent scrolling to avoid window scrolling.
    *   Dashboard elements utilize a flatter, more condensed layout (e.g. data tables, form sections).
*   **Dynamic Grid Limits & Spec Badges:**
    *   The `/phones` grid layout (items per page, spec card badge limit) and home page section limits are dynamically governed by admin settings stored in PostgreSQL (`settings.appearance.phones` and `settings.appearance.home`).

## 3. UI Component System & Modular Skeletons
*   **Non-Blocking Route Architecture:**
    *   Route-level `loading.js` files were removed from top routes (`app/(main)/loading.js`, `app/(main)/phones/loading.js`, etc.) to prevent Next.js App Router from unmounting active views and flashing full-screen skeletons.
    *   **Modular Skeletons (`components/skeletons/`):** Shimmer skeleton layouts (`MainLoading`, `PhonesLoading`, `CompareLoading`, `ComparisonsLoading`, `DeviceDetailLoading`, `BlogsLoading`, `BlogDetailLoading`, `DashboardLoading`) are preserved as modular components for targeted Suspense boundaries and client redirect fallbacks.
*   **State Orchestrator Pattern:** Complex features (e.g., `BlogsManager`, `DevicesManager`, `BlogEditor`, `CategoryManager`, `AffiliateCountryManager`, `DeviceAffiliateInputs`, and all `SettingsForm` variants) use the Orchestrator pattern. A parent component manages top-level state and API interactions, while modular child components handle UI rendering.
*   **Base Library:** `shadcn/ui` components are heavily integrated to handle accessibility and logic, while strictly preserving custom Tailwind brand aesthetics.
*   **Modals & Drawers:**
    *   **Compare Drawer (`CompareDrawer.jsx`):** Sliding bottom sheet displaying active devices queued for comparison with quick thumbnail removal, comparison counter, and canonical `-vs-` link navigation.
    *   **Custom Modals:** Critical administrative actions (e.g., Delete, Trash, Unsaved Changes, Add Retailer) bypass native `window.confirm()` and `window.prompt()` in favor of custom backdrop-blurred dialog modals (`DeleteCategoryModal`, `BlogsConfirmModal`, `LeaveConfirmationModal`, `AddRetailerModal`).
    *   **Spec Finder Modal (`SpecFinderModal`):** Sleek modal for searching single-attribute values on the web with live Jina scraping and markdown table results.
    *   **Cross-Validation Auditor Modal (`DeviceSpecValidatorModal`):** Side-by-side comparison table showing current specs vs. web ground truth with discrepancy chips and 1-click update buttons.
    *   **R2 Media Importer Modal (`R2MediaImporterModal`):** Drag-and-drop cloud file uploader with bucket browsing and automatic angle slotting.
*   **Cards & Lists:**
    *   `ProductCard` and `BlogCard` are built using Shadcn's `<Card>` and `<CardContent>`.
    *   `StoreInputCard` renders individual store link and price input fields with localized currency symbols and trash icons.
    *   `DeviceSpecBlock.jsx` displays aligned vertical specification terms (`items-start`), preventing awkward text wrapping on complex spec names.
*   **Interactive Analytics & Trends Widgets:**
    *   `PublishTrendsChart.jsx` renders dynamic monthly publication bars with an interactive timeframe dropdown (**Last 6 Months**, **Last 12 Months**, **This Year**, **By Year**) and period-over-period percentage badges.
    *   `SiteKitVisitorsChart.jsx` provides interactive sub-navigation tabs (**Channels**, **Locations**, **Devices**) to toggle pie chart distributions dynamically with smooth color transitions and legends.

## 4. User Experience, Actions & Feedback Systems
*   **Device Editor Action Bar & JSON Portability (`DeviceEditor.jsx`):**
    *   Features responsive `flex-wrap gap-2.5` action bar containing **Export JSON**, **Import JSON**, **Cross-Validate Specs**, **Preview**, **Save Draft**, and **Publish**.
    *   Hidden file input triggered via ref allows importing any valid device JSON file with unsaved-change confirmation guard.
    *   Floating Action Toast notifications appear dynamically on bottom-left for immediate non-blocking user feedback.
*   **Interactive Status Badge Buttons & Cursor Styling:**
    *   In `/dashboard/blogs` and `/dashboard/phones` tables, status badges (`Published` / `Draft`) act as interactive toggle buttons with hover feedback (`hover:bg-emerald-200`, `hover:bg-amber-200`).
    *   All action buttons (`Edit`, `Publish`, `Draft`, `Duplicate`, `Trash`, `View`, `Restore`, `Delete Permanently`) strictly enforce `cursor-pointer` (and `disabled:cursor-not-allowed` when disabled).
*   **Status Protection & Disabled Button Cues:**
    *   Published items display a disabled `Trash` button (`opacity-50 cursor-not-allowed`) accompanied by informative tooltips ("Cannot delete published blog / phone. Move to draft first.").
*   **Formatted Date & Time Column Cells:**
    *   Table columns displaying creation dates format both Date and Time on distinct lines (e.g. `Jun 21, 2026` + `2:43 PM`).
*   **Custom 404 & Error Boundaries:**
    *   `app/not-found.js`: Provides a high-contrast 404 page with glowing brand tags, inline search bar, quick action navigation buttons, and popular brand filter pills.
    *   `app/error.js` & `app/dashboard/error.js`: Catch unhandled route errors gracefully, rendering clean recovery cards with **"Try Again"** and **"Go Home"** buttons while keeping the top Navbar and Admin Sidebar intact.
*   **Cookie Consent Banner (`components/CookieConsent.jsx`):**
    *   Floating bottom banner offering GDPR-compliant acceptance controls with smooth entrance animations.
