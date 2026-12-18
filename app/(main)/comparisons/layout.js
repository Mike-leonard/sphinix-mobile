import { getSettings } from '@/actions/settings';
import { isSameJson } from '@/components/StructuredData';
import { serializeJsonLd } from '@/lib/security/sanitize';

export default async function ComparisonsLayout({ children }) {
  const settings = await getSettings();
  const rawData = settings?.seo?.comparisons?.structuredData;
  const globalData = settings?.seo?.advanced?.globalStructuredData;

  const structuredData = rawData?.trim();
  const safeJsonLd = structuredData && !isSameJson(globalData, structuredData)
    ? serializeJsonLd(structuredData)
    : '';

  return (
    <>
      {safeJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd }}
        />
      )}
      {children}
    </>
  );
}
