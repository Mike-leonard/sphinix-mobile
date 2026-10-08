# Query Logic & Data Fetching Strategies

*This file outlines the database query abstraction layer (`queries/`), caching strategies, pagination patterns, and server-side data fetching techniques.*

---

## 1. Modular Query Abstraction Layer (`queries/`)
Database interactions are isolated from Server Actions inside dedicated query modules, complete with standardized JSDoc documentation headers (`@description`, `@table`, `@where`, `@param`, `@returns`):

*   `queries/settings.js`: Manages PostgreSQL `SiteSettings` Singleton fetches and updates (`getSettingsRow`, `updateSettingsRow`). Wrapped in `unstable_cache` with tag `['site-settings']`.
*   `queries/device-brands.js`:
    *   `getAllBrands()`: Fetches all registered brands ordered by name.
    *   `getBrandBySlug(slug)`: Fetches brand metadata including custom SEO `h1` and `intro` copy for dedicated brand landing hubs (`/phones/[brandSlug]`).
    *   Auto-seeding logic ensures core manufacturers exist on cold starts.
*   `queries/devices.js`:
    *   `publishedDevices({ limit, offset, query, brand, filters })`: Executes high-performance parallel queries with `findMany` and `count`. Uses direct indexed database columns (`batteryMah`, `displaySize`, `cameraMainMp`, `ramMinGb`, `ramMaxGb`, `storageOptionsGb`) for fast faceted filtering.
    *   `getAllDevicesQuery({ sortField, sortOrder, brand, search })`: Powers administrative catalog tables with backend sorting and search filtering directly inside Prisma.
    *   `getDeviceById(id)`: Fetches full device records with permanent primary key slugs.
    *   `getDevicesForComparison(slugs)`: Resolves multiple devices simultaneously for canonical `-vs-` comparison matrices (`/compare/apple-iphone-17-pro-max-vs-samsung-galaxy-s26-ultra`).
    *   `formatDevice(device)`: Normalizes specs, first images, and SEO alt texts for presentation layers.
*   `queries/affiliate-countries.js`: Manages target country markets (`AffiliateCountry`), default target market seeding (7 ISO presets), and published country listings. Uses `getPrisma()` singleton accessor to prevent hot-reload caching errors.
*   `queries/device-attributes.js`: Queries device spec attributes and group relations.
*   `queries/device-groups.js`: Handles spec categories and group reordering.
*   `queries/device-filters.js`: Catalog search filter definition queries and batch upserts.
*   `queries/rating-bars.js`: Expert rating bar criteria definitions and transaction reordering.
*   `queries/blogs.js`: Manages blog articles, category counts, status filtering (`published`, `draft`, `trash`), and pagination. Normalizes UI status strings to Prisma `StatusType` (`DRAFT`, `PUBLISHED`, `TRASHED`).
*   `queries/categories.js`: Manages blog category CRUD operations and slugification.
*   `queries/users.js`: User profiles, email verification upserts (`upsertUserEmailVerified`), role checks, and authentication query logic.

---

## 2. Caching & Revalidation Strategy

### 1. Next.js `unstable_cache` & Tag Invalidation
*   **Site Settings Caching:** `getSettings()` wraps the PostgreSQL fetch in `unstable_cache` with cache tag `['site-settings']`:
    ```javascript
    export const getSettings = unstable_cache(
      async () => { ... },
      ['site-settings'],
      { tags: ['site-settings'] }
    );
    ```
*   **Targeted Revalidation:** On setting updates, `revalidateTag('site-settings')` purges the stale cache immediately so administrative changes reflect instant site-wide updates.
*   **Path Revalidation:** Server Actions trigger `revalidatePath(...)` on dynamic routes (e.g. `/phones`, `/phones/[brandSlug]`, `/compare/[slug]`, `/blogs`, `/dashboard/phones/affiliate-country`, `/dashboard/settings/...`).

### 2. Hot-Reload Prisma Client Accessor (`lib/prisma.js` & `getPrisma()`)
To prevent `TypeError: Cannot read properties of undefined` during Next.js Turbopack hot-reloads when models are generated dynamically, query modules use `getPrisma()` or the pooled singleton export:
```javascript
function getPrisma() {
  if (globalThis.prisma && globalThis.prisma.device) {
    return globalThis.prisma;
  }
  const client = new PrismaClient({ adapter });
  globalThis.prisma = client;
  return client;
}
```

---

## 3. Query Patterns & Layout Limit Propagation

### 1. Dynamic Layout Limit Controls
*   Public list pages (`app/(main)/phones/page.js` and `app/(main)/blogs/page.js`) query site settings to determine pagination size (`ITEMS_PER_PAGE`):
    ```javascript
    const settings = await getSettings();
    const ITEMS_PER_PAGE = settings?.appearance?.phones?.deviceLimit 
      ?? settings?.appearance?.devices?.deviceLimit 
      ?? 12;
    ```
*   `DeviceGrid` passes `deviceCardSpecLimit` down to `ProductCard`, controlling how many key specification badges display on each product card dynamically.

### 2. Faceted Filtering via Indexed Columns
*   Catalog queries map frontend filter inputs (`filter_battery`, `filter_ram`, `filter_storage`) to structured Prisma queries targeting indexed database fields:
    ```javascript
    const where = {
      status: 'PUBLISHED',
      ...(batteryMin && { batteryMah: { gte: Number(batteryMin) } }),
      ...(ramMin && { ramMaxGb: { gte: Number(ramMin) } }),
      ...(storage && { storageOptionsGb: { has: Number(storage) } }),
    };
    ```
*   **Primary Image Extraction:** List cards, product carousels, and comparison headers use `getFirstImageUrl()` to resolve the first valid image from database payload arrays (`device.images` or `specs.images`), avoiding unnecessary full-payload transformations.

### 3. Canonical Brand Hub Querying
*   When a visitor navigates to `/phones/[brandSlug]`, `getBrandBySlug(slug)` queries the brand record to retrieve custom SEO `h1` and `intro` copy.
*   Simultaneously, `publishedDevices({ brand: brand.name })` retrieves devices belonging exclusively to that manufacturer, pairing custom brand storytelling with catalog listings.
