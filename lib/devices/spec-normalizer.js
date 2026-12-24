/**
 * Utility functions for normalizing, extracting, and rendering smartphone specifications.
 * Supports DUAL-FORMAT reading:
 * - Legacy format: specs[Group] = [ { slug, label, value } ]
 * - Modern format: specs[group] = { [slug]: value }
 */

const NON_SPEC_KEYS = new Set([
  'images',
  'imageAlts',
  'affiliates',
  'expertRatings',
  'seo',
  'quickSpecs',
  'description',
  'ratingBars',
  'gallery',
  'deviceGallery'
]);

// Poisoned wrapper keys that must NEVER be saved as spec groups or rendered as spec cards
const FORBIDDEN_SPEC_GROUP_KEYS = new Set([
  'specs',
  'detailedspecs',
  'detailed-specs',
]);

// Acronyms that should remain uppercase when humanizing slugs
const ACRONYMS = new Set([
  'ai', 'cpu', 'gpu', 'os', 'ram', 'rom', 'mp', 'nfc', 'fps', 'hdr',
  'ois', 'pdaf', 'led', 'lcd', 'oled', 'amoled', 'sim', 'esim', 'sar',
  'usb', 'ip', 'gsm', 'cdma', 'hspa', 'lte', '5g', '4g', '3g', '2g',
  'wi-fi', 'wifi', 'wlan', 'gps', 'glonass', 'bds', 'galileo', 'qzs',
  'bt', 'ir', 'ppi', 'rgb', 'dci-p3', 'mah', 'w', 'hz', 'khz', 'mhz'
]);

/**
 * Converts a kebab-case or snake-case slug into a clean, human-readable label.
 * e.g. "main-lens" -> "Main Lens", "rear-video-fps" -> "Rear Video FPS"
 * 
 * @param {string} slug
 * @returns {string}
 */
export function slugToLabel(slug) {
  if (!slug || typeof slug !== 'string') return '';
  return slug
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map(word => {
      const lower = word.toLowerCase();
      if (ACRONYMS.has(lower)) {
        return lower === 'wi-fi' ? 'Wi-Fi' : lower.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Cleans specification values:
 * - Converts "?" or empty strings to null (no data)
 * - Trims strings
 * - Preserves booleans, numbers, and valid string values
 * 
 * @param {any} value
 * @returns {any|null}
 */
export function cleanSpecValue(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '?' || trimmed === '' || trimmed === 'N/A' || trimmed === 'n/a') {
      return null;
    }
    return trimmed;
  }
  return value;
}

/**
 * Finds group data in specs object case-insensitively.
 * Handles both "Camera" and "camera", "Display" and "display", etc.
 * 
 * @param {object} specs
 * @param {string} groupName
 * @returns {any} The group object or array, or undefined
 */
export function findGroupData(specs, groupName) {
  if (!specs || typeof specs !== 'object') return undefined;

  const isGroupObjectOrArray = (v) => v && typeof v === 'object';

  // 1. Direct match if it's an object or array
  if (isGroupObjectOrArray(specs[groupName])) {
    return specs[groupName];
  }

  // 2. Case-insensitive / slug match for an object or array
  const target = groupName.toLowerCase().replace(/[\s_-]+/g, '');
  for (const [key, val] of Object.entries(specs)) {
    if (isGroupObjectOrArray(val) && key.toLowerCase().replace(/[\s_-]+/g, '') === target) {
      return val;
    }
  }

  return undefined;
}

/**
 * Safely extracts an attribute value from a device's specs, supporting both
 * legacy array and modern object formats.
 * 
 * @param {object} specs - The device.specs object
 * @param {string} groupName - Category name (e.g. 'Battery', 'battery')
 * @param {string} slugOrLabel - Attribute slug (e.g. 'capacity') or label (e.g. 'Capacity')
 * @returns {string|null}
 */
export function getGroupAttributeValue(specs, groupName, slugOrLabel) {
  if (!specs || typeof specs !== 'object') return null;
  const targetSlug = String(slugOrLabel).toLowerCase().trim();

  const groupData = findGroupData(specs, groupName);

  // 1. Modern Object Format: specs.battery = { "capacity": "5000 mAh" }
  if (groupData && typeof groupData === 'object' && !Array.isArray(groupData)) {
    // Exact key
    if (groupData[slugOrLabel] !== undefined) {
      return cleanSpecValue(groupData[slugOrLabel]);
    }
    // Case-insensitive / slug-match search in keys
    for (const [key, val] of Object.entries(groupData)) {
      if (key.toLowerCase().trim() === targetSlug) {
        return cleanSpecValue(val);
      }
    }
  }

  // 2. Legacy Array Format: specs.Battery = [ { slug: "capacity", label: "Capacity", value: "5000 mAh" } ]
  if (Array.isArray(groupData)) {
    const item = groupData.find(x => {
      if (!x || typeof x !== 'object') return false;
      const s = String(x.slug || '').toLowerCase().trim();
      const l = String(x.label || '').toLowerCase().trim();
      return s === targetSlug || l === targetSlug;
    });

    if (item && item.value !== undefined) {
      return cleanSpecValue(item.value);
    }
  }

  // 3. Fallback: check top-level specs (e.g. specs.battery, specs.ram)
  if (specs[slugOrLabel] !== undefined) {
    const val = specs[slugOrLabel];
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      return cleanSpecValue(val);
    }
  }

  return null;
}

/**
 * Normalizes all spec groups of a device into a standardized structure for rendering.
 * Output: Array of {
 *   groupKey: string,
 *   title: string,
 *   specs: Array<{ slug: string, label: string, value: any }>
 * }
 * 
 * @param {object} specs - The device.specs object
 * @param {Array<object>} [allAttributes=[]] - Global DeviceAttribute definitions from DB
 * @returns {Array<object>}
 */
export function normalizeDeviceSpecsForDisplay(specs, allAttributes = []) {
  if (!specs || typeof specs !== 'object') return [];

  // Build slug -> attribute definition lookup map
  const attrMap = new Map();
  if (Array.isArray(allAttributes)) {
    allAttributes.forEach(attr => {
      if (attr && attr.slug) {
        attrMap.set(attr.slug.toLowerCase().trim(), attr);
      }
    });
  }

  const groups = [];

  for (const [key, groupData] of Object.entries(specs)) {
    if (NON_SPEC_KEYS.has(key)) continue;
    const normalizedGroupKey = key.toLowerCase().trim().replace(/[\s_]+/g, '-');
    if (FORBIDDEN_SPEC_GROUP_KEYS.has(normalizedGroupKey)) continue;
    if (!groupData) continue;

    const normalizedItems = [];

    // Format A: Array of { slug, label, value }
    if (Array.isArray(groupData)) {
      for (const item of groupData) {
        if (!item || typeof item !== 'object') continue;
        const val = cleanSpecValue(item.value);
        if (val === null || typeof val === 'object') continue; // Don't show "?" / empty / nested object values

        const slug = item.slug ? String(item.slug).trim() : '';
        const dbAttr = slug ? attrMap.get(slug.toLowerCase()) : null;
        const label = item.label || (dbAttr ? dbAttr.name : slugToLabel(slug));

        normalizedItems.push({
          slug: slug || label.toLowerCase().replace(/\s+/g, '-'),
          label,
          value: val
        });
      }
    } 
    // Format B: Object of { [slug]: value }
    else if (typeof groupData === 'object') {
      for (const [slugKey, rawVal] of Object.entries(groupData)) {
        const val = cleanSpecValue(rawVal);
        if (val === null || typeof val === 'object') continue;

        const cleanSlug = String(slugKey).trim();
        const dbAttr = attrMap.get(cleanSlug.toLowerCase());
        const label = dbAttr ? dbAttr.name : slugToLabel(cleanSlug);

        normalizedItems.push({
          slug: cleanSlug,
          label,
          value: val
        });
      }
    }

    if (normalizedItems.length > 0) {
      groups.push({
        groupKey: key,
        title: slugToLabel(key),
        specs: normalizedItems
      });
    }
  }

  return groups;
}

/**
 * Safely extracts high-level quick summary specs (chipset, display, camera, battery, ram, storage, os)
 * from a device's specs object, supporting BOTH legacy and modern formats.
 * Always guarantees string outputs (never throws or returns objects).
 * 
 * @param {object} rawSpecs - device.specs or device
 * @returns {object} { chipset, display, screen, camera, battery, ram, storage, os }
 */
export function getDeviceQuickSpecs(rawSpecs) {
  const specs = (rawSpecs && typeof rawSpecs === 'object') ? (rawSpecs.specs || rawSpecs) : {};
  const qs = (specs.quickSpecs && typeof specs.quickSpecs === 'object') ? specs.quickSpecs : {};
  const nonEmptyStr = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

  // 1. Chipset
  const chipset =
    nonEmptyStr(qs.chipset) ||
    nonEmptyStr(specs.chipset) ||
    nonEmptyStr(specs.cpu) ||
    getGroupAttributeValue(specs, 'Hardware', 'chipset') ||
    getGroupAttributeValue(specs, 'Hardware', 'cpu') ||
    '';

  // 2. Display / Screen
  const display =
    nonEmptyStr(qs.display) ||
    nonEmptyStr(qs.screen) ||
    nonEmptyStr(specs.display) ||
    nonEmptyStr(specs.screen) ||
    getGroupAttributeValue(specs, 'Display', 'screen-size') ||
    getGroupAttributeValue(specs, 'Display', 'display-size') ||
    getGroupAttributeValue(specs, 'Display', 'size') ||
    '';

  // 3. Camera
  const camera =
    nonEmptyStr(qs.camera) ||
    nonEmptyStr(specs.camera) ||
    getGroupAttributeValue(specs, 'Camera', 'main-lens') ||
    getGroupAttributeValue(specs, 'Camera', 'rear-camera') ||
    getGroupAttributeValue(specs, 'Camera', 'primary-camera') ||
    getGroupAttributeValue(specs, 'Camera', 'main-camera') ||
    '';

  // 4. Battery
  const battery =
    nonEmptyStr(qs.battery) ||
    nonEmptyStr(specs.battery) ||
    getGroupAttributeValue(specs, 'Battery', 'capacity') ||
    getGroupAttributeValue(specs, 'Battery', 'battery-capacity') ||
    getGroupAttributeValue(specs, 'Battery', 'battery') ||
    '';

  // 5. RAM
  const ram =
    nonEmptyStr(qs.ram) ||
    nonEmptyStr(specs.ram) ||
    getGroupAttributeValue(specs, 'Hardware', 'ram-memory') ||
    getGroupAttributeValue(specs, 'Hardware', 'ram') ||
    getGroupAttributeValue(specs, 'Memory', 'ram') ||
    '';

  // 6. Storage
  const storage =
    nonEmptyStr(qs.storage) ||
    nonEmptyStr(specs.storage) ||
    getGroupAttributeValue(specs, 'Hardware', 'internal-storage') ||
    getGroupAttributeValue(specs, 'Hardware', 'storage') ||
    getGroupAttributeValue(specs, 'Memory', 'internal-storage') ||
    getGroupAttributeValue(specs, 'Storage', 'internal-storage') ||
    '';

  // 7. OS
  const os =
    nonEmptyStr(qs.os) ||
    nonEmptyStr(specs.os) ||
    getGroupAttributeValue(specs, 'General', 'released-os-version') ||
    getGroupAttributeValue(specs, 'General', 'os') ||
    getGroupAttributeValue(specs, 'Software', 'os') ||
    '';

  const clean = (val) => (typeof val === 'string' ? val.trim() : (val ? String(val) : ''));

  const cleanChipset = clean(chipset);
  const cleanDisplay = clean(display);
  const cleanCamera = clean(camera);
  const cleanBattery = clean(battery);
  const cleanRam = clean(ram);
  const cleanStorage = clean(storage);
  const cleanOs = clean(os);

  return {
    chipset: cleanChipset,
    display: cleanDisplay,
    screen: cleanDisplay,
    camera: cleanCamera,
    battery: cleanBattery,
    ram: cleanRam,
    storage: cleanStorage,
    os: cleanOs
  };
}

/**
 * Prepares and canonicalizes a device specs object for saving to the database.
 * - Strips '?' and empty placeholder values from all spec groups.
 * - Auto-derives Tier 4 quick summaries (quickSpecs & top-level strings) from detailed specs.
 * - Guarantees data consistency between detailed specs, quick specs, and filter values.
 * 
 * @param {object} rawSpecs - The specs object to prepare.
 * @returns {object} Canonical specs object ready for database storage.
 */
export function prepareDeviceSpecsForSave(rawSpecs) {
  if (!rawSpecs || typeof rawSpecs !== 'object' || Array.isArray(rawSpecs)) {
    return {};
  }

  const cleanedSpecs = {};

  // 1. Non-spec metadata preservation (seo, expertRatings, affiliates, description, imageAlts, etc.)
  // Skip quickSpecs here so we derive cleanly from detailed groups first and then layer explicit quickSpecs on top.
  for (const [key, val] of Object.entries(rawSpecs)) {
    if (NON_SPEC_KEYS.has(key) && key !== 'quickSpecs') {
      cleanedSpecs[key] = val;
    }
  }

  // Capture any top-level quick-spec string primitives (without colliding with detailed group objects/arrays)
  const QUICK_SPEC_KEYS = ['os', 'ram', 'screen', 'display', 'chipset', 'cpu', 'camera', 'battery', 'storage'];
  const topLevelQuickPrimitives = {};
  for (const key of QUICK_SPEC_KEYS) {
    if (typeof rawSpecs[key] === 'string') {
      const cleaned = cleanSpecValue(rawSpecs[key]);
      if (cleaned !== null) {
        topLevelQuickPrimitives[key] = cleaned;
      }
    }
  }

  // 2. Process all detailed spec groups (objects/arrays) into lowercase object maps: { [slug]: value }
  for (const [key, val] of Object.entries(rawSpecs)) {
    if (NON_SPEC_KEYS.has(key)) continue;
    if (!val || typeof val !== 'object') continue;

    const groupKey = key.toLowerCase().trim().replace(/[\s_]+/g, '-');
    if (FORBIDDEN_SPEC_GROUP_KEYS.has(groupKey) || NON_SPEC_KEYS.has(groupKey)) continue;

    // A. Array format: [ { slug, label, value } ] -> convert to { [slug]: value }
    if (Array.isArray(val)) {
      const groupMap = (cleanedSpecs[groupKey] && typeof cleanedSpecs[groupKey] === 'object' && !Array.isArray(cleanedSpecs[groupKey]))
        ? cleanedSpecs[groupKey]
        : {};

      for (const item of val) {
        if (!item || typeof item !== 'object') continue;
        const slug = item.slug ? String(item.slug).trim() : (item.label ? String(item.label).toLowerCase().trim().replace(/[\s_]+/g, '-') : '');
        const cleanedVal = cleanSpecValue(item.value);
        if (cleanedVal !== null && slug && typeof cleanedVal !== 'object') {
          groupMap[slug] = cleanedVal;
        }
      }

      if (Object.keys(groupMap).length > 0) {
        cleanedSpecs[groupKey] = groupMap;
      }
    }
    // B. Object format: { [slug]: value }
    else if (typeof val === 'object') {
      const groupMap = (cleanedSpecs[groupKey] && typeof cleanedSpecs[groupKey] === 'object' && !Array.isArray(cleanedSpecs[groupKey]))
        ? cleanedSpecs[groupKey]
        : {};

      for (const [subKey, subVal] of Object.entries(val)) {
        const slug = String(subKey).trim();
        const cleanedVal = cleanSpecValue(subVal);
        if (cleanedVal !== null && slug && typeof cleanedVal !== 'object') {
          groupMap[slug] = cleanedVal;
        }
      }

      if (Object.keys(groupMap).length > 0) {
        cleanedSpecs[groupKey] = groupMap;
      }
    }
  }

  // 3. Auto-derive Tier 4 Quick Summaries from detailed groups
  const quick = getDeviceQuickSpecs(cleanedSpecs);
  const derivedQuickSpecs = {
    chipset: quick.chipset,
    display: quick.display,
    screen: quick.screen,
    camera: quick.camera,
    battery: quick.battery,
    ram: quick.ram,
    storage: quick.storage,
    os: quick.os
  };

  // Explicit editor values win over derived values:
  // Layer top-level string primitives first (legacy / direct callers), then explicit rawSpecs.quickSpecs entries.
  const explicitQuickSpecs = {};
  for (const key of ['chipset', 'display', 'screen', 'camera', 'battery', 'ram', 'storage', 'os']) {
    if (topLevelQuickPrimitives[key]) {
      explicitQuickSpecs[key] = topLevelQuickPrimitives[key];
    }
  }
  if (!explicitQuickSpecs.chipset && topLevelQuickPrimitives.cpu) {
    explicitQuickSpecs.chipset = topLevelQuickPrimitives.cpu;
  }

  if (rawSpecs.quickSpecs && typeof rawSpecs.quickSpecs === 'object' && !Array.isArray(rawSpecs.quickSpecs)) {
    for (const [key, val] of Object.entries(rawSpecs.quickSpecs)) {
      const cleaned = cleanSpecValue(val);
      if (cleaned !== null) {
        explicitQuickSpecs[key] = typeof cleaned === 'string' ? cleaned : String(cleaned);
      }
    }
  }

  if (explicitQuickSpecs.display && !explicitQuickSpecs.screen) {
    explicitQuickSpecs.screen = explicitQuickSpecs.display;
  }
  if (explicitQuickSpecs.screen && !explicitQuickSpecs.display) {
    explicitQuickSpecs.display = explicitQuickSpecs.screen;
  }

  cleanedSpecs.quickSpecs = { ...derivedQuickSpecs, ...explicitQuickSpecs };

  // Keep top-level os and ram populated for legacy/filter compatibility (never collide with detailed groups)
  if (cleanedSpecs.quickSpecs.os) cleanedSpecs.os = cleanedSpecs.quickSpecs.os;
  if (cleanedSpecs.quickSpecs.ram) cleanedSpecs.ram = cleanedSpecs.quickSpecs.ram;

  return cleanedSpecs;
}


