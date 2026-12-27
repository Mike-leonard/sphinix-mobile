import { NextResponse } from 'next/server';
import { getPublicSearchIndexQuery } from '@/queries/search';

export const revalidate = 3600;

/**
 * Lightweight, CDN-cacheable search snapshot of published devices & blogs (~5-8 KB).
 * Automatically invalidated via `devices`, `blogs`, and `search-index` cache tags on publish/edit/delete.
 */
export async function GET() {
  try {
    const snapshot = await getPublicSearchIndexQuery();
    return NextResponse.json(snapshot, {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Error serving public search index:', error);
    return NextResponse.json(
      { devices: [], blogs: [] },
      {
        status: 500,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}
