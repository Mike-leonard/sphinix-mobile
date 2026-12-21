/**
 * Curated high-priority smartphone comparison pages (Tiers 1–3)
 * and slug alias resolution for SEO canonicalization.
 *
 * Canonical URL format: /compare/<sorted-id-a>-vs-<sorted-id-b>
 * where IDs match Prisma Device.id primary keys.
 */

export const COMPARISON_TIERS = {
  1: {
    id: 1,
    label: 'Tier 1 — Flagship Showdowns',
    shortLabel: 'Flagship Battle',
    description: 'Head-to-head battles between the biggest flagship phones of 2026.',
  },
  2: {
    id: 2,
    label: 'Tier 2 — Upgrade Guides',
    shortLabel: 'Upgrade Guide',
    description: 'Generation-over-generation comparisons to decide if upgrading is worth it.',
  },
  3: {
    id: 3,
    label: 'Tier 3 — Mid-Range & Foldables',
    shortLabel: 'Value & Foldables',
    description: 'Best budget, mid-range, and next-gen foldable phone matchups.',
  },
};

/**
 * Maps alternate / marketing device slugs (e.g. with redundant brand prefixes
 * or slightly different naming) to the real Device.id stored in PostgreSQL.
 */
export const DEVICE_SLUG_ALIASES = {
  'apple-iphone-18-pro-max': 'iphone-18-pro-max',
  'apple-iphone-18-pro': 'iphone-18-pro',
  'apple-iphone-17-pro-max': 'iphone-17-pro-max',
  'apple-iphone-17-pro': 'iphone-17-pro',
  'apple-iphone-16-pro-max': 'iphone-16-pro',
  'iphone-16-pro-max': 'iphone-16-pro',
  'apple-iphone-duo': 'iphone-duo',
  'samsung-galaxy-s24-ultra': 'samsung-s24-ultra',
};

/**
 * Resolves a single device ID or alias to its canonical PostgreSQL Device.id.
 * @param {string} rawId
 * @returns {string}
 */
export function resolveDeviceSlugAlias(rawId) {
  const clean = String(rawId || '').trim().toLowerCase();
  if (!clean) return '';
  return DEVICE_SLUG_ALIASES[clean] || clean;
}

/**
 * Resolves an array of raw device slugs into deduplicated canonical Device.ids.
 * @param {string[]} rawIds
 * @returns {string[]}
 */
export function resolveComparisonDeviceIds(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set();
  const resolved = [];
  for (const id of rawIds) {
    const canonical = resolveDeviceSlugAlias(id);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      resolved.push(canonical);
    }
  }
  return resolved;
}

function makeCanonicalSlug(slugA, slugB) {
  return [slugA, slugB].map(s => String(s).trim().toLowerCase()).sort().join('-vs-');
}

/**
 * 30 prioritized SEO comparison matchups.
 * Each entry references verified PostgreSQL Device.id values (`slugA`, `slugB`)
 * alongside its legacy/marketing `csvSlug` alias, custom `seoTitle`,
 * `metaDescription`, and spec-backed editorial verdict.
 */
const RAW_CURATED_COMPARISONS = [
  // === TIER 1: FLAGSHIP SHOWDOWNS ===
  {
    priority: 1,
    tier: 1,
    slugA: 'samsung-galaxy-s26-ultra',
    slugB: 'iphone-18-pro-max',
    csvSlug: 'samsung-galaxy-s26-ultra-vs-apple-iphone-18-pro-max',
    seoTitle: 'Galaxy S26 Ultra vs iPhone 18 Pro Max: Which Flagship Wins?',
    metaDescription:
      'Compare Samsung Galaxy S26 Ultra vs Apple iPhone 18 Pro Max side by side: 200MP quad zoom camera vs variable-aperture 48MP triple camera, Snapdragon 8 Elite Gen 5 vs Apple A20 Pro, battery endurance, and $1,299 value.',
    verdictSummary:
      'Both flagships launch at $1,299 with sprawling 6.9-inch 120Hz displays, but they win in different ways. The iPhone 18 Pro Max pulls ahead on raw efficiency and endurance thanks to its 2nm Apple A20 Pro chip, larger 5,391 mAh battery, variable-aperture 48MP main camera, and storage options up to 2TB. The Samsung Galaxy S26 Ultra counters with a versatile 200MP quad-camera zoom system, up to 16GB RAM, faster 45W wired charging, and Android power-user flexibility.',
    chooseA: [
      'You want a 200MP quad-camera system with dedicated long-range zoom versatility.',
      'You prefer Android customization, multitasking with up to 16GB RAM, and faster 45W charging.',
    ],
    chooseB: [
      'You want class-leading 2nm Apple A20 Pro performance, iOS longevity, and up to 2TB storage.',
      'You prioritize longer battery capacity (5,391 mAh) and variable-aperture photo/video consistency.',
    ],
  },
  {
    priority: 2,
    tier: 1,
    slugA: 'iphone-18-pro-max',
    slugB: 'google-pixel-11-pro-xl',
    csvSlug: 'apple-iphone-18-pro-max-vs-google-pixel-11-pro-xl',
    seoTitle: 'iPhone 18 Pro Max vs Pixel 11 Pro XL: Camera Battery AI Compared',
    metaDescription:
      'Apple iPhone 18 Pro Max vs Google Pixel 11 Pro XL full comparison: A20 Pro vs Tensor G6 AI features, 5,391 mAh vs 5,115 mAh battery, variable-aperture 48MP vs 50MP Pixel camera, and $1,299 pricing.',
    verdictSummary:
      'Priced identically at $1,299, the iPhone 18 Pro Max is the stronger hardware all-rounder with its 2nm A20 Pro processor, slightly bigger 6.9-inch OLED display, larger 5,391 mAh battery, and 2TB storage ceiling. The Google Pixel 11 Pro XL fights back with Android 17, up to 16GB RAM, Google Tensor G6 on-device AI tools, and effortless point-and-shoot computational photography.',
    chooseA: [
      'You want maximum CPU/GPU headroom from the 2nm A20 Pro and best-in-class video capture.',
      'You need a larger 5,391 mAh battery or 2TB internal storage inside the Apple ecosystem.',
    ],
    chooseB: [
      'You want Google’s cleanest Android 17 experience with Tensor G6 AI features and 16GB RAM.',
      'You prefer Pixel’s signature 50MP computational still photography and Super Actua display.',
    ],
  },
  {
    priority: 3,
    tier: 1,
    slugA: 'samsung-galaxy-s26-ultra',
    slugB: 'google-pixel-11-pro-xl',
    csvSlug: 'samsung-galaxy-s26-ultra-vs-google-pixel-11-pro-xl',
    seoTitle: 'Galaxy S26 Ultra vs Pixel 11 Pro XL: Which Android Flagship?',
    metaDescription:
      'Samsung Galaxy S26 Ultra vs Google Pixel 11 Pro XL compared: Snapdragon 8 Elite Gen 5 vs Tensor G6, 200MP quad vs 50MP triple camera, 6.9-inch vs 6.8-inch display, and battery life.',
    verdictSummary:
      'At the same $1,299 price point, the Galaxy S26 Ultra is the hardware powerhouse: its Snapdragon 8 Elite Gen 5 silicon easily outpaces Tensor G6 in gaming and sustained workloads, and its 200MP quad camera offers broader focal flexibility. The Pixel 11 Pro XL wins on software freshness with Android 17 out of the box, slightly larger 5,115 mAh battery capacity, 1TB UFS 4.0 storage availability, and smarter native AI integration.',
    chooseA: [
      'You want top-tier Snapdragon 8 Elite Gen 5 performance and a 200MP quad-camera array.',
      'You prefer a slightly larger 6.9-inch Dynamic AMOLED panel and Samsung’s Ultra feature set.',
    ],
    chooseB: [
      'You want day-one Android 17 updates, clean Pixel UI, and Tensor G6 AI workflows.',
      'You want a slightly larger 5,115 mAh battery and storage configurations up to 1TB.',
    ],
  },
  {
    priority: 4,
    tier: 1,
    slugA: 'iphone-17-pro-max',
    slugB: 'samsung-galaxy-s26-ultra',
    csvSlug: 'apple-iphone-17-pro-max-vs-samsung-galaxy-s26-ultra',
    seoTitle: 'iPhone 17 Pro Max vs Galaxy S26 Ultra',
    metaDescription:
      'Compare Apple iPhone 17 Pro Max ($1,199) vs Samsung Galaxy S26 Ultra ($1,299): A19 Pro vs Snapdragon 8 Elite Gen 5, 48MP triple vs 200MP quad camera, battery, and display specs.',
    verdictSummary:
      'The iPhone 17 Pro Max undercuts the Galaxy S26 Ultra by $100 ($1,199 vs $1,299) while delivering Apple A19 Pro speed, 6.9-inch OLED clarity, and up to 2TB storage. However, the Galaxy S26 Ultra edges ahead on camera resolution (200MP quad vs 48MP triple), battery capacity (5,000 mAh vs 4,832 mAh), and RAM (up to 16GB vs 12GB).',
    chooseA: [
      'You want to save $100 while staying in iOS with A19 Pro efficiency and up to 2TB storage.',
      'You rely on Apple ecosystem continuity and reliable pro-grade video capture.',
    ],
    chooseB: [
      'You want a 200MP quad-camera system, higher RAM (up to 16GB), and 45W wired charging.',
      'You prefer Android multitasking and a larger 5,000 mAh battery.',
    ],
  },
  {
    priority: 5,
    tier: 1,
    slugA: 'iphone-18-pro',
    slugB: 'xiaomi-18-pro',
    csvSlug: 'apple-iphone-18-pro-vs-xiaomi-18-pro',
    seoTitle: 'iPhone 18 Pro vs Xiaomi 18 Pro: Best Compact Flagship',
    metaDescription:
      'Apple iPhone 18 Pro vs Xiaomi 18 Pro side-by-side: 6.3-inch vs 6.4-inch compact flagships compared across A20 Pro vs Snapdragon 8 Elite Gen 6, 4,288 mAh vs 6,000 mAh battery, and Leica cameras.',
    verdictSummary:
      'Both phones pack flagship specs into pocket-friendly frames around $1,189–$1,199, yet their priorities diverge sharply. The Xiaomi 18 Pro crushes the battery test with a massive 6,000 mAh cell (over 1,700 mAh larger than the iPhone 18 Pro’s 4,288 mAh) alongside a Dual-200MP Leica camera system and Snapdragon 8 Elite Gen 6. The iPhone 18 Pro counters with a slightly more compact 6.3-inch chassis, Apple’s 2nm A20 Pro chip, variable-aperture main camera, and storage up to 2TB.',
    chooseA: [
      'You want the smaller 6.3-inch hand feel, 2nm A20 Pro silicon, and iOS 27 longevity.',
      'You need 1TB or 2TB storage options and Apple’s variable-aperture pro video pipeline.',
    ],
    chooseB: [
      'You want vastly superior compact battery life (6,000 mAh vs 4,288 mAh).',
      'You want Dual-200MP Leica optics and Snapdragon 8 Elite Gen 6 speed on Android 17.',
    ],
  },
  {
    priority: 6,
    tier: 1,
    slugA: 'oppo-find-x9-ultra',
    slugB: 'samsung-galaxy-s26-ultra',
    csvSlug: 'oppo-find-x9-ultra-vs-samsung-galaxy-s26-ultra',
    seoTitle: 'OPPO Find X9 Ultra vs Galaxy S26 Ultra: Camera King?',
    metaDescription:
      'OPPO Find X9 Ultra vs Samsung Galaxy S26 Ultra full specs comparison: 200MP Hasselblad quad camera and 7,050 mAh battery vs Samsung 200MP quad camera and 6.9-inch Dynamic AMOLED.',
    verdictSummary:
      'For pure hardware specs per dollar, the OPPO Find X9 Ultra is hard to beat: it packs the same Snapdragon 8 Elite Gen 5 chip and a 200MP Hasselblad quad-camera array while delivering a massive 7,050 mAh battery (over 40% larger than the S26 Ultra’s 5,000 mAh) and 512GB/1TB storage for less ($1,241 vs $1,299). The Galaxy S26 Ultra remains the safer mainstream pick thanks to global availability, a slightly bigger 6.9-inch display, and Samsung’s polished Ultra ecosystem.',
    chooseA: [
      'You want multi-day battery life (7,050 mAh), Hasselblad 200MP quad optics, and 512GB base storage.',
      'You want stronger hardware value at a lower launch price (~$1,241 vs $1,299).',
    ],
    chooseB: [
      'You prefer Samsung’s global warranty support, 6.9-inch Dynamic AMOLED panel, and One UI ecosystem.',
      'You want broader carrier compatibility and mainstream accessory support.',
    ],
  },
  {
    priority: 7,
    tier: 1,
    slugA: 'oppo-find-x9-ultra',
    slugB: 'iphone-18-pro-max',
    csvSlug: 'oppo-find-x9-ultra-vs-apple-iphone-18-pro-max',
    seoTitle: 'OPPO Find X9 Ultra vs iPhone 18 Pro Max',
    metaDescription:
      'Compare OPPO Find X9 Ultra vs Apple iPhone 18 Pro Max: 7,050 mAh vs 5,391 mAh battery, 200MP Hasselblad quad vs 48MP variable-aperture triple camera, Snapdragon 8 Elite Gen 5 vs A20 Pro.',
    verdictSummary:
      'The OPPO Find X9 Ultra dominates on battery capacity (7,050 mAh vs 5,391 mAh), RAM (up to 16GB vs 12GB), and high-resolution 200MP Hasselblad quad photography while costing slightly less (~$1,241 vs $1,299). The iPhone 18 Pro Max strikes back with its cutting-edge 2nm Apple A20 Pro chip, variable-aperture video/photo tuning, up to 2TB storage, and tighter ecosystem integration.',
    chooseA: [
      'You want extreme battery capacity (7,050 mAh) and 200MP Hasselblad quad-camera versatility.',
      'You want 16GB RAM and 512GB starting storage on Android 16.',
    ],
    chooseB: [
      'You want 2nm Apple A20 Pro performance, iOS software support, and up to 2TB storage.',
      'You shoot lots of video and value Apple’s variable-aperture main camera.',
    ],
  },
  {
    priority: 8,
    tier: 1,
    slugA: 'xiaomi-18-pro-max',
    slugB: 'samsung-galaxy-s26-ultra',
    csvSlug: 'xiaomi-18-pro-max-vs-samsung-galaxy-s26-ultra',
    seoTitle: 'Xiaomi 18 Pro Max vs Galaxy S26 Ultra',
    metaDescription:
      'Xiaomi 18 Pro Max vs Samsung Galaxy S26 Ultra compared: Snapdragon 8 Elite Extreme Gen 6, 7,050 mAh 100W battery, and dual 200MP Leica camera vs Galaxy S26 Ultra.',
    verdictSummary:
      'On raw specifications, the Xiaomi 18 Pro Max outmuscles the Galaxy S26 Ultra almost across the board—bringing a newer Snapdragon 8 Elite Extreme Gen 6 chip, dual 200MP Leica sensors, Android 17, 1TB UFS 4.1 storage, and a giant 7,050 mAh battery with 100W charging for roughly $60 more ($1,359 vs $1,299). The Galaxy S26 Ultra wins on global accessibility, slightly lower price, and Samsung’s mature software polish.',
    chooseA: [
      'You want next-gen Snapdragon 8 Elite Extreme Gen 6 power and dual 200MP Leica cameras.',
      'You want a huge 7,050 mAh battery with 100W fast charging and Android 17.',
    ],
    chooseB: [
      'You want Samsung’s trusted global support, familiar One UI experience, and slightly lower $1,299 price.',
      'You prefer a quad-lens camera arrangement with dedicated mid-range zoom.',
    ],
  },
  {
    priority: 9,
    tier: 1,
    slugA: 'vivo-x500-pro-max',
    slugB: 'oppo-find-x10-pro-max',
    csvSlug: 'vivo-x500-pro-max-vs-oppo-find-x10-pro-max',
    seoTitle: 'vivo X500 Pro Max vs OPPO Find X10 Pro Max',
    metaDescription:
      'vivo X500 Pro Max ($900) vs OPPO Find X10 Pro Max ($1,599) comparison: Dimensity 9600 Pro, 144Hz LTPO AMOLED, 7,800 mAh vs 8,000 mAh battery, and ZEISS vs triple 200MP cameras.',
    verdictSummary:
      'Both flagships share the Dimensity 9600 Pro chip, 144Hz LTPO AMOLED panels, up to 16GB RAM, and Android 17—making the massive price gap the real headline. The vivo X500 Pro Max delivers ~95% of the hardware (7,800 mAh battery, 6.85-inch 144Hz screen, ZEISS 50MP+200MP+50MP cameras) at $900, making it the value winner. The OPPO Find X10 Pro Max justifies its $1,599 flagship tier only if you demand its unprecedented triple-200MP f/1.5 camera setup and 8,000 mAh cell.',
    chooseA: [
      'You want dramatically better value (~$900 vs $1,599) with the same Dimensity 9600 Pro chip.',
      'You love ZEISS portrait tuning and a slightly larger 6.85-inch 144Hz display.',
    ],
    chooseB: [
      'You want an uncompromising triple-200MP camera array with an f/1.5 main aperture.',
      'You want an 8,000 mAh battery and UFS 4.1 storage regardless of price.',
    ],
  },
  {
    priority: 10,
    tier: 1,
    slugA: 'honor-magic9-pro-max',
    slugB: 'xiaomi-18-pro-max',
    csvSlug: 'honor-magic9-pro-max-vs-xiaomi-18-pro-max',
    seoTitle: 'Honor Magic9 Pro Max vs Xiaomi 18 Pro Max',
    metaDescription:
      'Honor Magic9 Pro Max ($969) vs Xiaomi 18 Pro Max ($1,359): Snapdragon 8 Elite Extreme Gen 6, 8,800 mAh vs 7,050 mAh battery, 10,000-nit OLED, and dual 200MP cameras compared.',
    verdictSummary:
      'Both flagships run Qualcomm’s Snapdragon 8 Elite Extreme Gen 6 with Android 17, dual 200MP sensors, up to 16GB RAM, and 100W wired charging—yet the Honor Magic9 Pro Max costs nearly $390 less ($969 vs $1,359) while packing an even larger battery (up to 8,800 mAh in China / 8,000 mAh global), 80W wireless charging, and a dazzling 10,000-nit peak OLED display. The Xiaomi 18 Pro Max appeals primarily to buyers committed to Leica color science and a slightly larger 6.9-inch panel.',
    chooseA: [
      'You want unbeatable flagship value (~$969), a colossal 8,000–8,800 mAh battery, and 80W wireless charging.',
      'You want an ultra-bright 10,000-nit Dolby Vision LTPO OLED screen.',
    ],
    chooseB: [
      'You specifically prefer Leica camera color profiles and Xiaomi’s HyperOS ecosystem.',
      'You want a slightly larger 6.9-inch screen footprint.',
    ],
  },

  // === TIER 2: GENERATIONAL UPGRADES ===
  {
    priority: 11,
    tier: 2,
    slugA: 'samsung-galaxy-s25-ultra',
    slugB: 'samsung-galaxy-s26-ultra',
    csvSlug: 'samsung-galaxy-s25-ultra-vs-samsung-galaxy-s26-ultra',
    seoTitle: 'Galaxy S25 Ultra vs S26 Ultra: Worth the Upgrade?',
    metaDescription:
      'Samsung Galaxy S25 Ultra vs Galaxy S26 Ultra upgrade comparison: Snapdragon 8 Elite vs Elite Gen 5, 6.8-inch vs 6.9-inch display, 200MP cameras, and battery specs.',
    verdictSummary:
      'If you already own a Galaxy S25 Ultra, upgrading to the S26 Ultra is an incremental step rather than a revolution. Both cost $1,299 and share a 5,000 mAh battery with 45W charging, 200MP primary sensors, and up to 16GB RAM. The S26 Ultra bumps the processor to Snapdragon 8 Elite Gen 5 and edges screen size up from 6.8 to 6.9 inches—worth it for new buyers, skippable for happy S25 Ultra owners.',
    chooseA: [
      'You already own the S25 Ultra or find it discounted—it matches the 5,000 mAh battery and 1TB storage option.',
      'You want dual 50MP secondary cameras (50MP ultrawide + 50MP telephoto) at a lower street price.',
    ],
    chooseB: [
      'You are buying new at full price and want the faster Snapdragon 8 Elite Gen 5 chip.',
      'You want Samsung’s largest 6.9-inch Dynamic AMOLED panel.',
    ],
  },
  {
    priority: 12,
    tier: 2,
    slugA: 'iphone-17-pro-max',
    slugB: 'iphone-18-pro-max',
    csvSlug: 'apple-iphone-17-pro-max-vs-apple-iphone-18-pro-max',
    seoTitle: 'iPhone 17 Pro Max vs 18 Pro Max: Worth Upgrade?',
    metaDescription:
      'Apple iPhone 17 Pro Max vs iPhone 18 Pro Max compared: A19 Pro vs 2nm A20 Pro, 4,832 mAh vs 5,391 mAh battery, variable-aperture camera, and $100 price difference.',
    verdictSummary:
      'The iPhone 18 Pro Max delivers a meaningful year-over-year leap over the 17 Pro Max for $100 more ($1,299 vs $1,199): you get Apple’s 2nm A20 Pro chip, a substantially bigger 5,391 mAh battery (+559 mAh), and a hardware variable-aperture (f/1.5–f/4.0) 48MP main camera. Still, if you already own the 17 Pro Max, its 6.9-inch screen, 12GB RAM, and A19 Pro chip remain plenty fast.',
    chooseA: [
      'You want to save $100+ and still get a 6.9-inch flagship iPhone with 12GB RAM and A19 Pro speed.',
      'You already own the 17 Pro Max and don’t need variable aperture or extra battery headroom.',
    ],
    chooseB: [
      'You want a noticeably bigger battery (5,391 mAh vs 4,832 mAh) and 2nm A20 Pro efficiency.',
      'You care about variable-aperture depth-of-field control on the 48MP main camera.',
    ],
  },
  {
    priority: 13,
    tier: 2,
    slugA: 'google-pixel-10-pro-xl',
    slugB: 'google-pixel-11-pro-xl',
    csvSlug: 'google-pixel-10-pro-xl-vs-google-pixel-11-pro-xl',
    seoTitle: 'Pixel 10 Pro XL vs 11 Pro XL: Worth Upgrade?',
    metaDescription:
      'Google Pixel 10 Pro XL vs Pixel 11 Pro XL comparison: Tensor G5 vs 3nm Tensor G6, Android 16 vs Android 17, 5,200 mAh vs 5,115 mAh battery, and Super Actua display.',
    verdictSummary:
      'The Pixel 11 Pro XL moves from Tensor G5 to the newer 3nm 7-core Tensor G6 with Android 17 and upgraded Super Actua LTPO OLED optics, though it costs $100 more ($1,299 vs $1,199) and carries a marginally smaller battery (5,115 mAh vs 5,200 mAh). For Pixel 10 Pro XL owners, holding off another year makes sense; for upgraders from older Pixels, the 11 Pro XL offers longer software support and stronger AI silicon.',
    chooseA: [
      'You want $100 savings with nearly identical 6.8-inch OLED size, 16GB RAM, and a 5,200 mAh battery.',
      'You already own the Pixel 10 Pro XL—Tensor G5 still handles daily tasks smoothly.',
    ],
    chooseB: [
      'You want the newer 3nm Tensor G6 chip, Android 17, and an extra year of Google feature drops.',
      'You want the brightest Super Actua display and UFS 4.0 storage performance.',
    ],
  },
  {
    priority: 14,
    tier: 2,
    slugA: 'samsung-s24-ultra',
    slugB: 'samsung-galaxy-s26-ultra',
    csvSlug: 'samsung-galaxy-s24-ultra-vs-samsung-galaxy-s26-ultra',
    seoTitle: 'Galaxy S24 Ultra vs S26 Ultra: 2 Years Later',
    metaDescription:
      'Samsung Galaxy S24 Ultra vs Galaxy S26 Ultra two-year upgrade guide: Snapdragon 8 Gen 3 vs 8 Elite Gen 5, 12GB vs 16GB RAM, 6.8-inch vs 6.9-inch screen, and 200MP cameras.',
    verdictSummary:
      'Two generations after the Galaxy S24 Ultra, the Galaxy S26 Ultra delivers a substantial performance jump from Snapdragon 8 Gen 3 to Snapdragon 8 Elite Gen 5, bumps top RAM from 12GB to 16GB, and expands the display slightly to 6.9 inches. Both retain a 5,000 mAh / 45W battery and 200MP primary camera—so upgrade if you want major speed and AI headroom, or keep the S24 Ultra if your battery health and 5x/3x zoom still satisfy you.',
    chooseA: [
      'Your S24 Ultra is still running smoothly and you appreciate its dedicated 10MP 3x + 50MP 5x zoom combo.',
      'You can pick up a heavily discounted S24 Ultra with up to 1TB storage.',
    ],
    chooseB: [
      'You want a two-generation leap in CPU/GPU performance with Snapdragon 8 Elite Gen 5 and up to 16GB RAM.',
      'You want a fresh battery, slightly larger 6.9-inch screen, and longer remaining software support.',
    ],
  },
  {
    priority: 15,
    tier: 2,
    slugA: 'iphone-16-pro',
    slugB: 'iphone-17-pro-max',
    csvSlug: 'apple-iphone-16-pro-max-vs-apple-iphone-17-pro-max',
    seoTitle: 'iPhone 16 Pro Max vs 17 Pro Max',
    metaDescription:
      'Apple iPhone 16 Pro Max vs iPhone 17 Pro Max comparison: A18 Pro vs A19 Pro, 8GB vs 12GB RAM, 4,685 mAh vs 4,832 mAh battery, and up to 2TB storage.',
    verdictSummary:
      'At the same $1,199 launch price, the iPhone 17 Pro Max brings key future-proofing upgrades over the iPhone 16 Pro Max: 50% more RAM (12GB vs 8GB) for Apple Intelligence multitasking, the faster A19 Pro chip, a slightly bigger 4,832 mAh battery (up from 4,685 mAh), and a new 2TB top storage tier.',
    chooseA: [
      'You find the iPhone 16 Pro Max at a steep discount and don’t need 12GB RAM or 2TB storage.',
      'You already own it—its 6.9-inch Super Retina XDR display and A18 Pro chip remain highly capable.',
    ],
    chooseB: [
      'You want 12GB RAM, the newer A19 Pro processor, and longer iOS AI feature support.',
      'You want a bigger 4,832 mAh battery and storage options up to 2TB.',
    ],
  },
  {
    priority: 16,
    tier: 2,
    slugA: 'xiaomi-17-ultra',
    slugB: 'xiaomi-18-pro-max',
    csvSlug: 'xiaomi-17-ultra-vs-xiaomi-18-pro-max',
    seoTitle: 'Xiaomi 17 Ultra vs 18 Pro Max',
    metaDescription:
      'Xiaomi 17 Ultra ($1,299) vs Xiaomi 18 Pro Max ($1,359) compared: 1-inch 50MP Leica quad camera & 24GB RAM vs dual 200MP Leica camera & 7,050 mAh battery.',
    verdictSummary:
      'This intra-brand clash pits camera-purist specs against next-gen endurance. The Xiaomi 18 Pro Max ($1,359) jumps ahead in battery life with a massive 7,050 mAh cell (vs 5,500 mAh), dual 200MP Leica sensors, and a slightly larger 6.9-inch screen. The Xiaomi 17 Ultra ($1,299) still holds unique advantages: a 1-inch 50MP Leica quad-camera setup, a 144Hz screen, faster 120W wired + 80W wireless charging, and up to 24GB RAM.',
    chooseA: [
      'You want a 1-inch main camera sensor, up to 24GB RAM, 144Hz refresh rate, and 120W/80W charging.',
      'You want to save $60 with 512GB starting storage.',
    ],
    chooseB: [
      'You want vastly longer battery endurance (7,050 mAh vs 5,500 mAh).',
      'You want Snapdragon 8 Elite Extreme Gen 6 power and dual 200MP Leica zoom detail.',
    ],
  },
  {
    priority: 17,
    tier: 2,
    slugA: 'oneplus-15',
    slugB: 'oneplus-16',
    csvSlug: 'oneplus-15-vs-oneplus-16',
    seoTitle: 'OnePlus 15 vs 16: Worth Upgrade?',
    metaDescription:
      'OnePlus 15 ($899) vs OnePlus 16 ($896) comparison: 7,300 mAh vs 9,000 mAh battery, 50MP vs 200MP camera, 165Hz vs 185Hz OLED, and Snapdragon 8 Elite Gen 5 vs Extreme Gen 6.',
    verdictSummary:
      'The OnePlus 16 is one of the most aggressive generational upgrades in smartphones—and launches at virtually the exact same price ($896 vs $899). It leaps from a 7,300 mAh battery to an astonishing 9,000 mAh (with 100W charging), upgrades the main sensor from 50MP to 200MP, boosts the 6.78-inch LTPO AMOLED from 165Hz to 185Hz, and moves to Snapdragon 8 Elite Extreme Gen 6 with Android 17. Easy recommendation to buy or upgrade to the OnePlus 16.',
    chooseA: [
      'You find the OnePlus 15 heavily discounted below $700—its 7,300 mAh battery and 165Hz display are still great.',
    ],
    chooseB: [
      'You want a jaw-dropping 9,000 mAh battery, 200MP main camera, and 185Hz LTPO AMOLED display.',
      'You want Snapdragon 8 Elite Extreme Gen 6 and Android 17 at the same sub-$900 price.',
    ],
  },
  {
    priority: 18,
    tier: 2,
    slugA: 'samsung-galaxy-z-fold7',
    slugB: 'samsung-galaxy-z-fold-8',
    csvSlug: 'samsung-galaxy-z-fold7-vs-samsung-galaxy-z-fold-8',
    seoTitle: 'Galaxy Z Fold7 vs Fold8: Worth Upgrade?',
    metaDescription:
      'Samsung Galaxy Z Fold7 ($1,999) vs Galaxy Z Fold 8 ($1,899) comparison: 4,400 mAh vs 4,600 mAh 45W battery, 200MP vs 108MP camera, and 8.0-inch foldable screens.',
    verdictSummary:
      'Both foldables offer an expansive 8.0-inch Dynamic AMOLED 2X inner canvas and up to 16GB RAM / 1TB storage, but the Galaxy Z Fold 8 arrives $100 cheaper ($1,899 vs $1,999) with a larger 4,600 mAh battery, faster 45W wired charging, and Snapdragon 8 Gen 5 efficiency. The Z Fold7 still holds an edge in headline main camera resolution (200MP vs 108MP), making it unnecessary to upgrade if you already own a Fold7.',
    chooseA: [
      'You already own the Z Fold7 or specifically want its 200MP main camera sensor.',
    ],
    chooseB: [
      'You are buying new and want to save $100 while getting a bigger 4,600 mAh battery and 45W charging.',
      'You want the newer Snapdragon 8 Gen 5 platform and longer update cycle.',
    ],
  },
  {
    priority: 19,
    tier: 2,
    slugA: 'apple-iphone-17',
    slugB: 'iphone-18-pro',
    csvSlug: 'apple-iphone-17-vs-apple-iphone-18-pro',
    seoTitle: 'iPhone 17 vs 18 Pro: Is Pro Worth It?',
    metaDescription:
      'Apple iPhone 17 ($799) vs iPhone 18 Pro ($1,199) side-by-side: A19 vs 2nm A20 Pro, 8GB vs 12GB RAM, dual 48MP vs triple variable-aperture cameras, and 3,692 mAh vs 4,288 mAh battery.',
    verdictSummary:
      'The $400 jump from the Apple iPhone 17 ($799) to the iPhone 18 Pro ($1,199) buys real hardware upgrades inside the same 6.3-inch 120Hz OLED form factor: the 2nm A20 Pro chip, 12GB RAM (vs 8GB), a 16% larger 4,288 mAh battery (vs 3,692 mAh), a dedicated telephoto + variable-aperture triple camera, and storage up to 2TB. Stick with the iPhone 17 if you want compact flagship value; go Pro for zoom, endurance, and longevity.',
    chooseA: [
      'You want a 6.3-inch 120Hz OLED iPhone with 256GB starting storage while saving $400.',
      'You rarely use optical telephoto zoom or pro video formats.',
    ],
    chooseB: [
      'You want 12GB RAM, 2nm A20 Pro performance, and a noticeably larger 4,288 mAh battery.',
      'You want a triple camera with telephoto zoom, variable aperture, and 1TB/2TB storage options.',
    ],
  },
  {
    priority: 20,
    tier: 2,
    slugA: 'google-pixel-11',
    slugB: 'google-pixel-11-pro',
    csvSlug: 'google-pixel-11-vs-google-pixel-11-pro',
    seoTitle: 'Pixel 11 vs 11 Pro: Which to Buy?',
    metaDescription:
      'Google Pixel 11 ($899) vs Pixel 11 Pro ($1,099) compared: Tensor G6, 12GB vs 16GB RAM, 48MP vs 50MP triple camera, 4,985 mAh vs 4,850 mAh battery, and Super Actua display.',
    verdictSummary:
      'Both 6.3-inch Android 17 phones run Google Tensor G6, so the $200 decision comes down to cameras, RAM, and display quality. The Pixel 11 Pro ($1,099) upgrades you to a triple 50MP Pro camera system with telephoto, up to 16GB RAM, a brighter Super Actua LTPO OLED screen, and a 1TB storage option. The standard Pixel 11 ($899) fights back with a slightly bigger 4,985 mAh battery (vs 4,850 mAh) and strong everyday value.',
    chooseA: [
      'You want to save $200 while keeping Tensor G6 speed, 12GB RAM, and a slightly bigger 4,985 mAh battery.',
      'You don’t need a dedicated telephoto lens or 1TB internal storage.',
    ],
    chooseB: [
      'You want Google’s full 50MP triple Pro camera system and Super Actua LTPO OLED display.',
      'You want up to 16GB RAM for heavy on-device AI and storage up to 1TB.',
    ],
  },

  // === TIER 3: MID-RANGE, VALUE & FOLDABLES ===
  {
    priority: 21,
    tier: 3,
    slugA: 'poco-f8-ultra',
    slugB: 'poco-f8-pro',
    csvSlug: 'poco-f8-ultra-vs-poco-f8-pro',
    seoTitle: 'POCO F8 Ultra vs F8 Pro',
    metaDescription:
      'POCO F8 Ultra ($729) vs POCO F8 Pro ($579) comparison: Snapdragon 8 Elite Gen 5 vs 8 Elite, 5x periscope telephoto, 6.9-inch vs 6.59-inch AMOLED, and 6,500 mAh vs 6,210 mAh battery.',
    verdictSummary:
      'For $150 more ($729 vs $579), the POCO F8 Ultra delivers a true flagship-killer upgrade over the POCO F8 Pro: Snapdragon 8 Elite Gen 5 (up from 8 Elite), a dedicated 50MP 5x periscope telephoto lens, up to 16GB RAM, a bigger 6.9-inch AMOLED display, and a 6,500 mAh battery with 100W wired charging. Choose the F8 Pro if you prefer a more compact 6.59-inch screen and sub-$600 pricing.',
    chooseA: [
      'You want Snapdragon 8 Elite Gen 5 gaming power, up to 16GB RAM, and a 50MP 5x periscope zoom lens.',
      'You prefer a large 6.9-inch display and a 6,500 mAh 100W battery.',
    ],
    chooseB: [
      'You want to save $150 while still getting Snapdragon 8 Elite speed and a 6,210 mAh battery.',
      'You prefer a slightly more manageable 6.59-inch screen.',
    ],
  },
  {
    priority: 22,
    tier: 3,
    slugA: 'poco-x8-pro-max',
    slugB: 'redmi-note-15-pro-4g',
    csvSlug: 'poco-x8-pro-max-vs-redmi-note-15-pro-4g',
    seoTitle: 'POCO X8 Pro Max vs Redmi Note 15 Pro',
    metaDescription:
      'POCO X8 Pro Max ($549) vs REDMI Note 15 Pro 4G ($379): Dimensity 9500s & 8,500 mAh 100W battery vs Helio G200-Ultra, 200MP OIS camera, and microSD support.',
    verdictSummary:
      'The POCO X8 Pro Max ($549) is in a completely different performance and battery league: its MediaTek Dimensity 9500s chip, sharper 1.5K 6.83-inch AMOLED display, and colossal 8,500 mAh battery with 100W charging crush the REDMI Note 15 Pro 4G for gaming and multi-day endurance. The REDMI Note 15 Pro 4G ($379) stays compelling on a tighter budget thanks to $170 savings, a 200MP OIS main sensor, 32MP selfie camera, and microSD storage expansion.',
    chooseA: [
      'You want far faster Dimensity 9500s performance, a 1.5K display, and an 8,500 mAh 100W battery.',
      'You play demanding mobile games and want future-ready 5G performance.',
    ],
    chooseB: [
      'You want to spend $170 less ($379) while still getting a 6,500 mAh battery and 120Hz AMOLED.',
      'You value a 200MP main camera and hybrid microSD card expandability.',
    ],
  },
  {
    priority: 23,
    tier: 3,
    slugA: 'samsung-galaxy-a56',
    slugB: 'samsung-galaxy-a36',
    csvSlug: 'samsung-galaxy-a56-vs-samsung-galaxy-a36',
    seoTitle: 'Galaxy A56 vs A36: Which Samsung to Buy?',
    metaDescription:
      'Samsung Galaxy A56 ($499) vs Galaxy A36 ($399) compared: Exynos 1580 vs Snapdragon 6 Gen 3, 12MP vs 8MP ultrawide camera, shared 6.7-inch 120Hz Super AMOLED and 5,000 mAh 45W battery.',
    verdictSummary:
      'The Galaxy A56 ($499) and Galaxy A36 ($399) share the same 6.7-inch 120Hz Super AMOLED display, 5,000 mAh battery, 45W fast charging, and 50MP main camera. Paying the extra $100 for the Galaxy A56 gets you noticeably faster Exynos 1580 performance, a sharper 12MP ultrawide lens (vs 8MP), and a higher 8GB base RAM floor. Pick the A36 for straightforward $399 value, or step up to the A56 for smoother multitasking and better ultrawide photos.',
    chooseA: [
      'You want snappier Exynos 1580 performance, 8GB minimum RAM, and a better 12MP ultrawide camera.',
      'You plan to keep your mid-range Samsung for 4+ years of heavy multitasking.',
    ],
    chooseB: [
      'You want to save $100 while keeping the exact same 6.7-inch 120Hz Super AMOLED screen and 5,000 mAh / 45W battery.',
      'You prefer Qualcomm Snapdragon 6 Gen 3 efficiency for everyday apps.',
    ],
  },
  {
    priority: 24,
    tier: 3,
    slugA: 'apple-iphone-17e',
    slugB: 'google-pixel-10a',
    csvSlug: 'apple-iphone-17e-vs-google-pixel-10a',
    seoTitle: 'iPhone 17e vs Pixel 10a: Best Budget Flagship?',
    metaDescription:
      'Apple iPhone 17e ($599) vs Google Pixel 10a ($499) comparison: Apple A19 & 256GB base storage vs 120Hz P-OLED, 5,100 mAh battery, and dual 48MP+13MP cameras.',
    verdictSummary:
      'These two affordable flagships take opposite paths. The Apple iPhone 17e ($599) packs flagship-class Apple A19 performance, 256GB starting storage, and MagSafe/Qi2 wireless charging into a compact 6.1-inch frame. The Google Pixel 10a ($499) saves you $100 while adding a smoother 6.3-inch 120Hz P-OLED display, a dedicated 13MP ultrawide lens, and a much bigger 5,100 mAh battery (vs 4,005 mAh).',
    chooseA: [
      'You want flagship Apple A19 speed, double the starting storage (256GB), and MagSafe/Qi2 support.',
      'You prefer a compact 6.1-inch iPhone inside the Apple ecosystem.',
    ],
    chooseB: [
      'You want to save $100 ($499) while getting a 120Hz display and a second ultrawide camera.',
      'You prioritize battery capacity (5,100 mAh vs 4,005 mAh) and Google AI on Android 16.',
    ],
  },
  {
    priority: 25,
    tier: 3,
    slugA: 'redmi-note-15-pro-4g',
    slugB: 'samsung-galaxy-a56',
    csvSlug: 'redmi-note-15-pro-4g-vs-samsung-galaxy-a56',
    seoTitle: 'Redmi Note 15 Pro vs Galaxy A56',
    metaDescription:
      'REDMI Note 15 Pro 4G ($379) vs Samsung Galaxy A56 ($499) comparison: 6,500 mAh battery & 200MP camera vs Exynos 1580 5G performance and One UI 7 software support.',
    verdictSummary:
      'The REDMI Note 15 Pro 4G ($379) undercuts the Galaxy A56 ($499) by $120 while offering a bigger 6,500 mAh battery, a 200MP OIS main camera, 256GB base storage, and a microSD slot. However, the Samsung Galaxy A56 is the smarter long-term daily driver thanks to its significantly faster Exynos 1580 5G chipset, cleaner One UI 7 software, and superior 12MP ultrawide lens.',
    chooseA: [
      'You want maximum battery capacity (6,500 mAh), 200MP daylight detail, 256GB base storage, and microSD support under $400.',
    ],
    chooseB: [
      'You want much stronger Exynos 1580 5G performance and Samsung’s polished One UI 7 update longevity.',
      'You want a stronger 12MP ultrawide camera and more consistent all-around software.',
    ],
  },
  {
    priority: 26,
    tier: 3,
    slugA: 'poco-m8-pro',
    slugB: 'redmi-note-15-pro-4g',
    csvSlug: 'poco-m8-pro-vs-redmi-note-15-pro-4g',
    seoTitle: 'POCO M8 Pro vs Redmi Note 15 Pro',
    metaDescription:
      'POCO M8 Pro vs REDMI Note 15 Pro 4G specs compared: Snapdragon 7s Gen 4, 1.5K CrystalRes AMOLED & 100W HyperCharge vs Helio G200-Ultra, 200MP OIS camera & microSD slot.',
    verdictSummary:
      'Both Xiaomi-family mid-rangers pack a huge 6,500 mAh battery, 256GB/512GB storage, 32MP selfie camera, and 120Hz AMOLED screen—making the choice remarkably clear-cut. The POCO M8 Pro wins on raw performance (Snapdragon 7s Gen 4 5G vs Helio G200-Ultra), screen sharpness (1.5K CrystalRes vs 1080p), and charging speed (100W HyperCharge vs 45W). Choose the REDMI Note 15 Pro 4G only if you specifically want its 200MP main camera or microSD expansion.',
    chooseA: [
      'You want faster Snapdragon 7s Gen 4 5G performance, a sharper 1.5K display, and 100W HyperCharge.',
    ],
    chooseB: [
      'You want a 200MP OIS main sensor and hybrid microSD card expandability at $379.',
    ],
  },
  {
    priority: 27,
    tier: 3,
    slugA: 'nothing-phone-4a-pro',
    slugB: 'google-pixel-11',
    csvSlug: 'nothing-phone-4a-pro-vs-google-pixel-11',
    seoTitle: 'Nothing Phone 4a Pro vs Pixel 11',
    metaDescription:
      'Nothing Phone 4a Pro ($499) vs Google Pixel 11 ($899) comparison: 50MP periscope zoom, 144Hz 6.83-inch AMOLED & 5,400 mAh battery vs Tensor G6 flagship power and Android 17.',
    verdictSummary:
      'Despite costing $400 less ($499 vs $899), the Nothing Phone 4a Pro punches well above its weight with a dedicated 50MP periscope telephoto camera, a bigger 6.83-inch 144Hz AMOLED screen, and a larger 5,400 mAh battery with 50W charging. The Google Pixel 11 justifies its $899 tier with flagship Tensor G6 processing, Android 17 out of the box, faster UFS 4.x storage, Google’s superior computational camera tuning, and a compact 6.3-inch build.',
    chooseA: [
      'You want standout design, a 50MP periscope lens, 144Hz large screen, and 5,400 mAh battery while saving $400.',
    ],
    chooseB: [
      'You want flagship Tensor G6 performance, Android 17 longevity, and a pocketable 6.3-inch body.',
      'You value Google’s computational photography and faster UFS 4.x storage (256GB/512GB).',
    ],
  },
  {
    priority: 28,
    tier: 3,
    slugA: 'motorola-razr-ultra-2026',
    slugB: 'samsung-galaxy-z-flip-8',
    csvSlug: 'motorola-razr-ultra-2026-vs-samsung-galaxy-z-flip-8',
    seoTitle: 'razr ultra 2026 vs Galaxy Z Flip8',
    metaDescription:
      'Motorola razr ultra (2026) ($1,499) vs Samsung Galaxy Z Flip 8 ($1,099): 7.0-inch 165Hz OLED & 5,000 mAh 68W battery vs $400 savings, Snapdragon 8 Gen 5, and One UI polish.',
    verdictSummary:
      'This clamshell showdown pits spec-sheet dominance against smart pricing. The Motorola razr ultra (2026) ($1,499) blows past the Flip 8 on hardware with a larger 7.0-inch 165Hz inner display, 4.0-inch 165Hz cover screen, 5,000 mAh battery with 68W wired + 30W wireless charging, dual 50MP cameras, 16GB RAM, and 512GB base storage. The Samsung Galaxy Z Flip 8 ($1,099) fights back with $400 savings, a newer Snapdragon 8 Gen 5 chip, and Samsung’s polished foldable software.',
    chooseA: [
      'You want the best flip-phone hardware: 165Hz inner/cover screens, 5,000 mAh 68W battery, 16GB RAM, and 512GB storage.',
    ],
    chooseB: [
      'You want to save $400 ($1,099 vs $1,499) with a Snapdragon 8 Gen 5 chip and Samsung’s proven foldable durability.',
    ],
  },
  {
    priority: 29,
    tier: 3,
    slugA: 'samsung-galaxy-z-fold-8',
    slugB: 'google-pixel-11-pro-fold',
    csvSlug: 'samsung-galaxy-z-fold-8-vs-google-pixel-11-pro-fold',
    seoTitle: 'Galaxy Z Fold8 vs Pixel 11 Pro Fold',
    metaDescription:
      'Samsung Galaxy Z Fold 8 vs Google Pixel 11 Pro Fold ($1,899 each): Snapdragon 8 Gen 5 & 108MP camera vs Tensor G6, Android 17, and 4,806 mAh battery on 8.0-inch foldables.',
    verdictSummary:
      'Tied at $1,899 with matching 8.0-inch inner displays, up to 16GB RAM, and up to 1TB storage, these book-style foldables come down to silicon and software philosophy. The Galaxy Z Fold 8 leads in raw CPU/GPU power (Snapdragon 8 Gen 5), 108MP main sensor resolution, and mature multi-window productivity. The Google Pixel 11 Pro Fold counters with a slightly bigger 4,806 mAh battery (vs 4,600 mAh), Android 17 out of the box, and clean Pixel AI software.',
    chooseA: [
      'You want Snapdragon 8 Gen 5 performance, a 108MP main camera, and Samsung’s mature foldable multitasking tools.',
    ],
    chooseB: [
      'You want a slightly bigger 4,806 mAh battery, Android 17 on day one, and clean Google Tensor G6 AI features.',
    ],
  },
  {
    priority: 30,
    tier: 3,
    slugA: 'iphone-duo',
    slugB: 'samsung-galaxy-z-fold-8',
    csvSlug: 'apple-iphone-duo-vs-samsung-galaxy-z-fold-8',
    seoTitle: 'iPhone Duo vs Galaxy Z Fold8',
    metaDescription:
      'Apple iPhone Duo ($1,999) vs Samsung Galaxy Z Fold 8 ($1,899) foldable comparison: 2nm A20 Pro, 4,883 mAh battery & 2TB storage vs 8.0-inch screen, 16GB RAM & 108MP camera.',
    verdictSummary:
      'Apple’s first-gen foldable enters at $1,999—just $100 above the Galaxy Z Fold 8 ($1,899). The iPhone Duo takes the lead in chip efficiency (2nm Apple A20 Pro), battery capacity (4,883 mAh vs 4,600 mAh), iOS 27 ecosystem integration, and storage up to 2TB. The Galaxy Z Fold 8 strikes back with a noticeably bigger 8.0-inch inner screen (vs 7.6-inch), more RAM (up to 16GB vs 12GB), a higher-resolution 108MP triple camera, and eight generations of foldable refinement.',
    chooseA: [
      'You want a foldable inside the Apple ecosystem with 2nm A20 Pro power, 4,883 mAh battery, and up to 2TB storage.',
    ],
    chooseB: [
      'You want a larger 8.0-inch inner display, up to 16GB RAM, a triple 108MP camera array, and $100 savings.',
    ],
  },
];

export const CURATED_COMPARISONS = RAW_CURATED_COMPARISONS.map((entry) => {
  const canonicalSlug = makeCanonicalSlug(entry.slugA, entry.slugB);
  const aliases = Array.from(
    new Set(
      [entry.csvSlug, `${entry.slugA}-vs-${entry.slugB}`, `${entry.slugB}-vs-${entry.slugA}`]
        .filter(Boolean)
        .map(s => s.toLowerCase())
    )
  ).filter(s => s !== canonicalSlug);

  return {
    ...entry,
    canonicalSlug,
    aliases,
  };
});

const CURATED_BY_CANONICAL_SLUG = new Map(
  CURATED_COMPARISONS.map((entry) => [entry.canonicalSlug, entry])
);

const CURATED_BY_ALIAS_SLUG = new Map();
for (const entry of CURATED_COMPARISONS) {
  for (const alias of entry.aliases) {
    CURATED_BY_ALIAS_SLUG.set(alias, entry);
  }
}

/**
 * Looks up a curated comparison entry by canonical slug or any known alias slug.
 * @param {string} slug
 * @returns {object|null}
 */
export function getCuratedComparisonBySlug(slug) {
  if (!slug) return null;
  const normalized = String(slug).trim().toLowerCase();
  return CURATED_BY_CANONICAL_SLUG.get(normalized) || CURATED_BY_ALIAS_SLUG.get(normalized) || null;
}

/**
 * Looks up a curated comparison entry from an array of device IDs (only for 2-device pairs).
 * @param {string[]} deviceIds
 * @returns {object|null}
 */
export function getCuratedComparisonByDeviceIds(deviceIds) {
  if (!Array.isArray(deviceIds) || deviceIds.length !== 2) return null;
  const resolved = resolveComparisonDeviceIds(deviceIds);
  if (resolved.length !== 2) return null;
  const canonical = makeCanonicalSlug(resolved[0], resolved[1]);
  return CURATED_BY_CANONICAL_SLUG.get(canonical) || null;
}

/**
 * Parses a numeric price string like "$1,299" or "896" into a finite number, or null.
 * @param {string|number|null|undefined} rawPrice
 * @returns {number|null}
 */
function parsePriceNumber(rawPrice) {
  if (rawPrice === null || rawPrice === undefined) return null;
  const cleaned = String(rawPrice).replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function formatPriceDisplay(rawPrice) {
  const num = parsePriceNumber(rawPrice);
  if (num === null) return rawPrice ? String(rawPrice) : 'N/A';
  return `$${num.toLocaleString('en-US')}`;
}

/**
 * Computes structured key spec comparisons + verdict data for any 2+ device comparison,
 * combining curated editorial copy (when available) with live database specs.
 *
 * @param {Array<object>} compareList - Array of formatted Device objects
 * @param {object|null} curatedEntry - Optional curated comparison config
 * @returns {object|null}
 */
export function buildComparisonVerdict(compareList, curatedEntry = null) {
  if (!Array.isArray(compareList) || compareList.length < 2) return null;

  const [devA, devB] = compareList;

  // Map curated chooseA/chooseB accurately to compareList order (compareList is sorted by DB query/canonical order)
  let chooseForDevA = [];
  let chooseForDevB = [];
  if (curatedEntry) {
    if (devA.id === curatedEntry.slugA && devB.id === curatedEntry.slugB) {
      chooseForDevA = curatedEntry.chooseA || [];
      chooseForDevB = curatedEntry.chooseB || [];
    } else if (devA.id === curatedEntry.slugB && devB.id === curatedEntry.slugA) {
      chooseForDevA = curatedEntry.chooseB || [];
      chooseForDevB = curatedEntry.chooseA || [];
    }
  }

  const priceA = parsePriceNumber(devA.price);
  const priceB = parsePriceNumber(devB.price);
  const battA = Number(devA.batteryMah) || null;
  const battB = Number(devB.batteryMah) || null;
  const camA = Number(devA.cameraMainMp) || null;
  const camB = Number(devB.cameraMainMp) || null;
  const dispA = Number(devA.displaySize) || null;
  const dispB = Number(devB.displaySize) || null;
  const ramA = Number(devA.ramMaxGb) || null;
  const ramB = Number(devB.ramMaxGb) || null;

  const highlights = [];

  if (priceA !== null && priceB !== null) {
    const diff = Math.abs(priceA - priceB);
    highlights.push({
      label: 'Price',
      valueA: formatPriceDisplay(devA.price),
      valueB: formatPriceDisplay(devB.price),
      winner: diff === 0 ? 'tie' : priceA < priceB ? 'a' : 'b',
      note: diff === 0 ? 'Same launch price' : `$${diff.toLocaleString('en-US')} cheaper`,
    });
  }

  if (battA && battB) {
    const diff = Math.abs(battA - battB);
    highlights.push({
      label: 'Battery',
      valueA: `${battA.toLocaleString('en-US')} mAh`,
      valueB: `${battB.toLocaleString('en-US')} mAh`,
      winner: diff === 0 ? 'tie' : battA > battB ? 'a' : 'b',
      note: diff === 0 ? 'Equal capacity' : `+${diff.toLocaleString('en-US')} mAh larger`,
    });
  }

  if (camA && camB) {
    highlights.push({
      label: 'Main Camera',
      valueA: `${camA} MP`,
      valueB: `${camB} MP`,
      winner: camA === camB ? 'tie' : camA > camB ? 'a' : 'b',
      note: camA === camB ? 'Same main MP' : 'Higher main sensor MP',
    });
  }

  if (dispA && dispB) {
    highlights.push({
      label: 'Display Size',
      valueA: `${dispA}"`,
      valueB: `${dispB}"`,
      winner: Math.abs(dispA - dispB) < 0.05 ? 'tie' : dispA > dispB ? 'a' : 'b',
      note: Math.abs(dispA - dispB) < 0.05 ? 'Similar screen size' : 'Larger screen',
    });
  }

  if (ramA && ramB) {
    highlights.push({
      label: 'Max RAM',
      valueA: `${ramA} GB`,
      valueB: `${ramB} GB`,
      winner: ramA === ramB ? 'tie' : ramA > ramB ? 'a' : 'b',
      note: ramA === ramB ? 'Same max RAM' : 'More RAM headroom',
    });
  }

  // Fallback auto-generated summary and bullet points for non-curated comparisons
  let summary = curatedEntry?.verdictSummary || '';
  if (!summary) {
    const notes = [];
    if (priceA !== null && priceB !== null && priceA !== priceB) {
      const cheaper = priceA < priceB ? devA.name : devB.name;
      notes.push(`${cheaper} costs $${Math.abs(priceA - priceB).toLocaleString('en-US')} less`);
    }
    if (battA && battB && battA !== battB) {
      const biggerBatt = battA > battB ? devA.name : devB.name;
      notes.push(`${biggerBatt} packs a larger ${Math.max(battA, battB).toLocaleString('en-US')} mAh battery`);
    }
    if (camA && camB && camA !== camB) {
      const higherCam = camA > camB ? devA.name : devB.name;
      notes.push(`${higherCam} leads on main sensor resolution (${Math.max(camA, camB)}MP)`);
    }
    summary = notes.length > 0
      ? `Comparing ${devA.name} and ${devB.name} side by side: ${notes.join(', ')}. Review the full specification breakdown below to see how display, chipset, camera, and connectivity stack up.`
      : `Explore the side-by-side specification differences between ${devA.name} and ${devB.name} across display, chipset, camera hardware, battery capacity, and pricing below.`;
  }

  if (chooseForDevA.length === 0) {
    if (priceA !== null && priceB !== null && priceA < priceB) {
      chooseForDevA.push(`Lower estimated price (${formatPriceDisplay(devA.price)} vs ${formatPriceDisplay(devB.price)}).`);
    }
    if (battA && battB && battA > battB) {
      chooseForDevA.push(`Larger ${battA.toLocaleString('en-US')} mAh battery capacity.`);
    }
    if (camA && camB && camA > camB) {
      chooseForDevA.push(`Higher-resolution ${camA}MP primary camera sensor.`);
    }
    if (devA.chipset) {
      chooseForDevA.push(`Powered by ${devA.chipset}.`);
    }
  }

  if (chooseForDevB.length === 0) {
    if (priceA !== null && priceB !== null && priceB < priceA) {
      chooseForDevB.push(`Lower estimated price (${formatPriceDisplay(devB.price)} vs ${formatPriceDisplay(devA.price)}).`);
    }
    if (battA && battB && battB > battA) {
      chooseForDevB.push(`Larger ${battB.toLocaleString('en-US')} mAh battery capacity.`);
    }
    if (camA && camB && camB > camA) {
      chooseForDevB.push(`Higher-resolution ${camB}MP primary camera sensor.`);
    }
    if (devB.chipset) {
      chooseForDevB.push(`Powered by ${devB.chipset}.`);
    }
  }

  return {
    isCurated: Boolean(curatedEntry),
    tier: curatedEntry?.tier || null,
    tierInfo: curatedEntry?.tier ? COMPARISON_TIERS[curatedEntry.tier] : null,
    seoTitle: curatedEntry?.seoTitle || null,
    summary,
    highlights,
    deviceA: devA,
    deviceB: devB,
    chooseA: chooseForDevA,
    chooseB: chooseForDevB,
  };
}
