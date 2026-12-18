'use server';

import { PutObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { r2Client, R2_BUCKET_NAME, R2_PUBLIC_DOMAIN } from '@/lib/r2-client';
import { requireRole, ROLE_GROUPS } from '@/lib/auth-guards';
import { safeFetchExternalMedia } from '@/lib/security/media-url-validator';

/**
 * Utility to convert arbitrary string into a URL-friendly slug
 */
function slugify(text) {
  if (!text) return '';
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with -
    .replace(/[^\w\-]+/g, '') // Remove non-word chars
    .replace(/\-\-+/g, '-'); // Replace multiple - with single -
}

/**
 * Server Action to fetch media from external URL and upload to Cloudflare R2
 * Bucket Structure: brandSlug/deviceSlug/folderType/timestamp-filename
 * Example: honor/magic-v6/gallery/178813500-honor-magic-v6-front.jpg
 *
 * Security:
 * - Enforces editorial RBAC (Admin, Moderator, ContentWriter)
 * - HTTPS-only URLs with DNS private/loopback/link-local/metadata IP blocking (initial + redirects)
 * - 15s request timeout + streaming byte size cap
 * - Strict image/video MIME allow-list (blocks SVG/HTML) + magic-byte validation
 */
export async function uploadMediaFromUrl({ mediaUrl, brandName, deviceName, folderType = 'gallery' }) {
  try {
    await requireRole(ROLE_GROUPS.EDITORIAL);

    if (!mediaUrl || typeof mediaUrl !== 'string') {
      throw new Error('Valid media URL is required');
    }

    if (!process.env.CLOUDFLARE_R2_ACCOUNT_ID || !process.env.CLOUDFLARE_R2_ACCESS_KEY_ID) {
      throw new Error('Cloudflare R2 storage credentials are not configured');
    }

    // Safely validate and stream-download media with SSRF, size, and magic-byte checks
    const { buffer, contentType, ext, finalUrl } = await safeFetchExternalMedia(mediaUrl);

    // Slugify directory components
    const brandSlug = slugify(brandName) || 'general';
    const deviceSlug = slugify(deviceName) || 'unnamed-device';
    const subFolder = slugify(folderType) || 'gallery';

    // Extract filename or create clean timestamped name
    let origFilename = 'media';
    try {
      const pathname = new URL(finalUrl).pathname;
      const base = pathname.split('/').pop()?.split('.')[0];
      if (base) origFilename = slugify(base) || 'media';
    } catch {
      // ignore
    }

    const timestamp = Date.now();
    const filename = `${timestamp}-${origFilename}.${ext}`;

    // Target Key path e.g.: honor/magic-v6/gallery/178813500-honor-magic-v6-front.jpg
    const keyPath = `${brandSlug}/${deviceSlug}/${subFolder}/${filename}`;

    // Upload to Cloudflare R2 bucket using verified magic-byte ContentType
    const command = new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: keyPath,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable'
    });

    await r2Client.send(command);

    // Build public CDN URL
    let publicUrl = '';
    if (R2_PUBLIC_DOMAIN) {
      let domainClean = R2_PUBLIC_DOMAIN.trim().replace(/\/$/, '');
      if (!domainClean.startsWith('http://') && !domainClean.startsWith('https://')) {
        domainClean = `https://${domainClean}`;
      }
      publicUrl = `${domainClean}/${keyPath}`;
    } else {
      const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
      publicUrl = `https://${accountId}.r2.cloudflarestorage.com/${R2_BUCKET_NAME}/${keyPath}`;
    }

    return {
      success: true,
      url: publicUrl,
      key: keyPath,
      filename,
      contentType,
      size: buffer.length
    };
  } catch (error) {
    if (error?.name !== 'AuthorizationError') {
      console.error('Error uploading media to Cloudflare R2:', error);
    }
    return {
      success: false,
      error: error.message || 'Failed to upload media to Cloudflare R2'
    };
  }
}

/**
 * Server Action to list existing media objects stored in Cloudflare R2 for a brand/device
 */
export async function listR2MediaObjects({ brandName, deviceName, folderType } = {}) {
  try {
    await requireRole(ROLE_GROUPS.EDITORIAL);

    if (!process.env.CLOUDFLARE_R2_ACCOUNT_ID || !process.env.CLOUDFLARE_R2_ACCESS_KEY_ID) {
      throw new Error('Cloudflare R2 storage credentials are not configured');
    }

    const brandSlug = slugify(brandName);
    const deviceSlug = slugify(deviceName);
    const subFolder = slugify(folderType);

    let prefix = '';
    if (brandSlug && deviceSlug && subFolder) {
      prefix = `${brandSlug}/${deviceSlug}/${subFolder}/`;
    } else if (brandSlug && deviceSlug) {
      prefix = `${brandSlug}/${deviceSlug}/`;
    } else if (brandSlug) {
      prefix = `${brandSlug}/`;
    }

    const command = new ListObjectsV2Command({
      Bucket: R2_BUCKET_NAME,
      Prefix: prefix,
      MaxKeys: 100
    });

    const response = await r2Client.send(command);
    const contents = response.Contents || [];

    let domainClean = (R2_PUBLIC_DOMAIN || '').trim().replace(/\/$/, '');
    if (domainClean && !domainClean.startsWith('http://') && !domainClean.startsWith('https://')) {
      domainClean = `https://${domainClean}`;
    }

    const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;

    const files = contents
      .filter((item) => item.Key && !item.Key.endsWith('/'))
      .map((item) => {
        const key = item.Key;
        const filename = key.split('/').pop() || key;

        let publicUrl = '';
        if (domainClean) {
          publicUrl = `${domainClean}/${key}`;
        } else {
          publicUrl = `https://${accountId}.r2.cloudflarestorage.com/${R2_BUCKET_NAME}/${key}`;
        }

        return {
          key,
          url: publicUrl,
          filename,
          size: item.Size || 0,
          lastModified: item.LastModified ? item.LastModified.toISOString() : new Date().toISOString()
        };
      });

    return {
      success: true,
      files
    };
  } catch (error) {
    if (error?.name !== 'AuthorizationError') {
      console.error('Error listing R2 objects:', error);
    }
    return {
      success: false,
      files: [],
      error: error.message || 'Failed to list objects from Cloudflare R2'
    };
  }
}
