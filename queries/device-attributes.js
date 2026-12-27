import prisma from '@/lib/prisma';
import { CACHE_TAGS, createCachedQuery, PUBLIC_CACHE_REVALIDATE } from '@/lib/db/cache-tags';
import { logQueryEgress } from '@/lib/db/query-logger';

function getPrisma() {
  if (prisma && prisma.deviceAttribute) {
    return prisma;
  }
  if (typeof globalThis !== 'undefined' && globalThis.prisma && !globalThis.prisma.deviceAttribute) {
    delete globalThis.prisma;
  }
  return require('@/lib/prisma').default;
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getDeviceAttributesQuery
 * -----------------------------------------------------------------------------
 * @description Fetches all smartphone spec attributes ordered by display position index.
 * @table `deviceAttribute`
 * @where Called by: `actions/device-attributes.js` -> `getDeviceAttributes()`
 * @returns {Promise<Array>} Array of attribute objects ({ id, name, slug, terms, group, groupIds, order }).
 */
const getCachedDeviceAttributes = createCachedQuery(
  async () => {
    const start = Date.now();
    const client = getPrisma();
    if (!client || !client.deviceAttribute) return [];
    const attributes = await client.deviceAttribute.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        terms: true,
        group: true,
        groupId: true,
        placeholder: true,
        order: true,
        deviceGroup: { select: { name: true } },
      },
      orderBy: { order: 'asc' }
    });

    const mapped = attributes.map(attr => ({
      ...attr,
      groupIds: attr.group ? [attr.group] : (attr.deviceGroup ? [attr.deviceGroup.name] : [])
    }));
    logQueryEgress('attributes:all', mapped, start);
    return mapped;
  },
  ['attributes:all'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.ATTRIBUTES] }
);

export async function getDeviceAttributesQuery() {
  return await getCachedDeviceAttributes();
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: createDeviceAttributeQuery
 * -----------------------------------------------------------------------------
 * @description Inserts a new spec attribute record into PostgreSQL.
 * @table `deviceAttribute`
 * @where Called by: `actions/device-attributes.js` -> `createDeviceAttribute()`
 * @param {object} data - { id, name, slug, terms, groupIds, group, placeholder }
 * @returns {Promise<object>} Created attribute record.
 */
export async function createDeviceAttributeQuery(data) {
  const client = getPrisma();
  const count = await client.deviceAttribute.count();
  const groupName = (data.groupIds && data.groupIds[0]) || data.group || 'General';

  let groupId = data.groupId;
  if (!groupId && groupName) {
    const found = await client.deviceGroup.findUnique({ where: { name: groupName } });
    if (found) groupId = found.id;
  }

  const created = await client.deviceAttribute.create({
    data: {
      id: data.id,
      name: data.name,
      slug: data.slug,
      terms: data.terms || [],
      group: groupName,
      groupId: groupId || null,
      placeholder: data.placeholder || null,
      order: count
    },
    include: { deviceGroup: true }
  });

  return {
    ...created,
    groupIds: created.group ? [created.group] : []
  };
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: updateDeviceAttributeQuery
 * -----------------------------------------------------------------------------
 * @description Updates an existing spec attribute record by ID in PostgreSQL.
 * @table `deviceAttribute`
 * @where Called by: `actions/device-attributes.js` -> `updateDeviceAttribute()`, `addAttributeTerm()`, `deleteAttributeTerm()`, `reorderDeviceAttributes()`
 * @param {string} id - Target attribute ID.
 * @param {object} data - Updated attribute fields payload.
 * @returns {Promise<object>} Updated attribute record.
 */
export async function updateDeviceAttributeQuery(id, data) {
  const client = getPrisma();
  const groupName = (data.groupIds && data.groupIds.length > 0 ? data.groupIds[data.groupIds.length - 1] : null) || data.group;
  let groupId = data.groupId;

  if (groupName) {
    const found = await client.deviceGroup.findUnique({ where: { name: groupName } });
    if (found) {
      groupId = found.id;
    }
  }

  const updatePayload = {
    ...(data.name && { name: data.name }),
    ...(data.slug && { slug: data.slug }),
    ...(data.terms && { terms: data.terms }),
    ...(groupName && { group: groupName }),
    ...(groupId !== undefined && { groupId }),
    ...(data.placeholder !== undefined && { placeholder: data.placeholder }),
    ...(data.order !== undefined && { order: data.order })
  };

  const updated = await client.deviceAttribute.update({
    where: { id },
    data: updatePayload,
    include: { deviceGroup: true }
  });

  return {
    ...updated,
    groupIds: updated.group ? [updated.group] : []
  };
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: deleteDeviceAttributeQuery
 * -----------------------------------------------------------------------------
 * @description Deletes a spec attribute record by ID from PostgreSQL.
 * @table `deviceAttribute`
 * @where Called by: `actions/device-attributes.js` -> `deleteDeviceAttribute()`
 * @param {string} id - Target attribute ID.
 * @returns {Promise<object>} Deleted Prisma record.
 */
export async function deleteDeviceAttributeQuery(id) {
  const client = getPrisma();
  return await client.deviceAttribute.delete({
    where: { id }
  });
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: reassignAttributeGroupQuery
 * -----------------------------------------------------------------------------
 * @description Reassigns spec attributes under an old group name to a new group name in PostgreSQL.
 * @table `deviceAttribute`
 * @where Called by: `actions/device-attributes.js` -> `reassignAttributeGroup()`
 * @param {string} oldGroup - Original group name.
 * @param {string} newGroup - Replacement group name (default 'General').
 * @returns {Promise<Array>} Array of updated attribute objects.
 */
export async function reassignAttributeGroupQuery(oldGroup, newGroup = 'General') {
  const client = getPrisma();
  let targetGroup = await client.deviceGroup.findUnique({ where: { name: newGroup } });

  const attributes = await client.deviceAttribute.findMany({
    where: { group: oldGroup }
  });

  const results = [];
  for (const attr of attributes) {
    const updated = await client.deviceAttribute.update({
      where: { id: attr.id },
      data: {
        group: newGroup,
        groupId: targetGroup ? targetGroup.id : null
      },
      include: { deviceGroup: true }
    });
    results.push({
      ...updated,
      groupIds: [newGroup]
    });
  }
  return results;
}
