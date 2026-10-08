# Role-Based Access Control (RBAC) Architecture

*This document outlines the user roles, permission matrix, server-side enforcement guards, and UI navigation restrictions across Sphinix Mobile.*

---

## 1. User Roles & Account Types

The system defines four discrete user roles using the PostgreSQL `UserRole` enum:

1. **`Admin`**: Full, unrestricted access across all administrative modules, global site settings, user role elevation, and database backup downloads.
2. **`Moderator`**: Elevated privileges focused on content management, review moderation, and device specification catalog updates. Cannot alter system settings or user roles.
3. **`ContentWriter`**: Restricted editorial role designed for staff authors and spec technicians:
   - **Permitted**: Drafting and updating blog articles, managing categories, creating new phone models, adding specification attributes, and defining brand listings.
   - **Restricted**: Cannot delete existing models or articles permanently, cannot edit brand SEO metadata (`h1`, `intro`), cannot modify global system settings, cannot reorder or delete attributes/groups/filters, and cannot manage user roles.
4. **`Normal`**: Standard authenticated visitor account. Capable of viewing public specs, creating comparison sets, managing personal profile settings, and submitting user ratings and discussion comments.

---

## 2. Comprehensive Permission Matrix

| Route / Module | Action | `Admin` | `Moderator` | `ContentWriter` | Server Enforcement File |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Brands** (`/dashboard/phones/brands`) | Create Brand | ✅ | ✅ | ✅ | `actions/device-brands.js` -> `createDeviceBrand` |
| | Edit Brand Name & SEO (`h1`, `intro`) | ✅ | ✅ | ❌ | `actions/device-brands.js` -> `updateDeviceBrand` |
| | Delete Brand | ✅ | ✅ | ❌ | `actions/device-brands.js` -> `deleteDeviceBrand` |
| **Groups** (`/dashboard/phones/groups`) | Create Group | ✅ | ✅ | ✅ | `actions/device-groups.js` -> `createDeviceGroup` |
| | Rename Group | ✅ | ✅ | ❌ | `actions/device-groups.js` -> `updateDeviceGroup` |
| | Delete Group | ✅ | ✅ | ❌ | `actions/device-groups.js` -> `deleteDeviceGroup` |
| | Reorder Groups (DnD) | ✅ | ✅ | ❌ | `actions/device-groups.js` -> `reorderDeviceGroups` |
| | Assign/Manage Group Attributes | ✅ | ✅ | ❌ | `GroupList.jsx` / `actions/device-attributes.js` |
| **Attributes** (`/dashboard/phones/attributes`) | Create Attribute | ✅ | ✅ | ✅ | `actions/device-attributes.js` -> `createDeviceAttribute` |
| | Add Term Option | ✅ | ✅ | ✅ | `actions/device-attributes.js` -> `addAttributeTerm` |
| | Edit Attribute / Slug / Group | ✅ | ✅ | ❌ | `actions/device-attributes.js` -> `updateDeviceAttribute` |
| | Delete Attribute | ✅ | ✅ | ❌ | `actions/device-attributes.js` -> `deleteDeviceAttribute` |
| | Delete Term Option | ✅ | ✅ | ❌ | `actions/device-attributes.js` -> `deleteAttributeTerm` |
| | Reorder Attributes / Groups (DnD) | ✅ | ✅ | ❌ | `actions/device-attributes.js` -> `reorderDeviceAttributes` |
| **Filters** (`/dashboard/phones/filters`) | Create / Enable Filter | ✅ | ✅ | ❌ | `actions/device-filters.js` -> `saveDeviceFilters` |
| | Delete / Reorder Filters | ✅ | ✅ | ❌ | `actions/device-filters.js` -> `saveDeviceFilters` |
| **Rating Bars** (`/dashboard/phones/rating-bars`) | Create Rating Bar | ✅ | ✅ | ❌ | `actions/rating-bars.js` -> `createRatingBar` |
| | Edit / Delete / Reorder Rating Bars | ✅ | ✅ | ❌ | `actions/rating-bars.js` -> `updateRatingBar` |
| **Phones** (`/dashboard/phones`) | Create / Edit / Duplicate Device | ✅ | ✅ | ✅ | `actions/devices.js` |
| | Export / Import Device JSON | ✅ | ✅ | ✅ | `DeviceEditor.jsx` |
| | R2 Gallery & Poster Upload | ✅ | ✅ | ✅ | `actions/media-actions.js` |
| | Permanent Delete Device | ✅ | ✅ | ❌ | `actions/devices.js` -> `deleteDevice` |
| **Blogs** (`/dashboard/blogs`) | Create / Edit / Duplicate Blog | ✅ | ✅ | ✅ | `actions/blogs.js` |
| | Permanent Delete Blog | ✅ | ✅ | ❌ | `actions/blogs.js` -> `permanentlyDeleteBlog` |
| **Settings** (`/dashboard/settings/*`) | View & Update Settings | ✅ | ❌ | ❌ | `actions/settings.js` & `SettingsNavList.jsx` |
| **Users** (`/dashboard/users`) | View & Change User Roles | ✅ | ❌ | ❌ | `actions/users.js` & `UserRow.jsx` |
| **Backups** (`/dashboard/settings/backup`) | Download Database Backup | ✅ | ❌ | ❌ | `actions/backup.js` |

---

## 3. Enforcement Mechanisms

### 1. Server-Side Action Verification (`verifySession()`)
Every mutating server action validates session authorization via Supabase SSR Auth cookies (`verifySession()`). If the caller is unauthenticated or lacks the required role, execution is blocked immediately:
```javascript
const user = await verifySession();
if (!user || (user.role !== 'Admin' && user.role !== 'Moderator')) {
  return { success: false, error: 'Unauthorized: Administrative privileges required.' };
}
```

### 2. Client-Side Route & Navigation Guards
- `app/dashboard/_components/SidebarNav.jsx`: Conditionally renders dashboard sidebar links based on the authenticated user's role. Non-admin users do not see Settings or User Management links.
- `app/dashboard/settings/_components/SettingsNavList.jsx`: Verifies admin role before rendering settings sub-navigation.
- UI Action buttons (e.g. Delete, Edit attribute, Reorder drag handles) are hidden or rendered disabled for `ContentWriter` sessions.

### 3. Status Protection Rule
Published devices and articles cannot be directly moved to trash or deleted. They must first be transitioned to `Draft` status, preventing accidental content destruction in high-velocity publishing environments.