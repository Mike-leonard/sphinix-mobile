import React from 'react';
import { sanitizeCssSize, sanitizeCssColor } from '@/lib/security/sanitize';

export function DynamicStyles({ settings }) {
  if (!settings?.typography) return null;

  const t = settings.typography;
  const s = sanitizeCssSize;
  const primaryColor = sanitizeCssColor(settings.appearance?.primaryColor, '#a855f7');

  return (
    <style dangerouslySetInnerHTML={{
      __html: `
        :root {
          --font-size-h1-default: ${s(t.h1Size?.['Global Default'], '2.25rem')};
          --font-size-h1-hero: ${s(t.h1Size?.['Hero Section'], '3rem')};
          --font-size-h1-dashboard: ${s(t.h1Size?.['Dashboard Headers'], '1.875rem')};
          --font-size-h1-auth: ${s(t.h1Size?.['Auth Pages'], '1.5rem')};
          --font-size-h1-device: ${s(t.h1Size?.['Device Details'], '1.875rem')};
          --font-size-h1-blogs: ${s(t.h1Size?.['Blogs Header'], '1.875rem')};
          --font-size-h1-comparisons: ${s(t.h1Size?.['Comparisons Header'], '1.125rem')};
          
          --font-size-h2-default: ${s(t.h2Size?.['Global Default'], '1.875rem')};
          --font-size-h2-section: ${s(t.h2Size?.['Section Headers'], '1.875rem')};
          --font-size-h2-card: ${s(t.h2Size?.['Card Titles'], '1.25rem')};
          --font-size-h2-settings: ${s(t.h2Size?.['Settings & Forms'], '1.5rem')};
          --font-size-h2-modal: ${s(t.h2Size?.['Modal & Drawer Titles'], '1.5rem')};
          
          --font-size-h3-default: ${s(t.h3Size?.['Global Default'], '1.5rem')};
          --font-size-h3-section: ${s(t.h3Size?.['Section Headers'], '1.5rem')};
          --font-size-h3-card: ${s(t.h3Size?.['Card Titles'], '1.125rem')};
          --font-size-h3-settings: ${s(t.h3Size?.['Settings & Forms'], '1.25rem')};
          --font-size-h3-modal: ${s(t.h3Size?.['Modal & Drawer Titles'], '1.25rem')};
          
          --font-size-p-default: ${s(t.pSize?.['Global Default'], '1rem')};
          --font-size-p-subtitle: ${s(t.pSize?.['Section Subtitles'], '0.875rem')};
          --font-size-p-card: ${s(t.pSize?.['Card Descriptions'], '0.875rem')};
          --font-size-p-form: ${s(t.pSize?.['Form Text'], '0.875rem')};
          --font-size-p-footer: ${s(t.pSize?.['Footer Text'], '0.875rem')};
          
          --font-size-nav: ${s(t.navSize, '0.875rem')};
          
          --font-size-button-default: ${s(t.buttonSize?.['Global Default'], '0.875rem')};
          --font-size-button-primary: ${s(t.buttonSize?.['Primary Actions'], '1rem')};
          --font-size-button-secondary: ${s(t.buttonSize?.['Secondary Actions'], '0.875rem')};
          --font-size-button-sidebar: ${s(t.buttonSize?.['Sidebar & Nav Items'], '0.875rem')};
          
          --font-size-link-default: ${s(t.linkSize?.['Global Default'], '1rem')};
          --font-size-link-nav: ${s(t.linkSize?.['Navigation Links'], '0.875rem')};
          --font-size-link-footer: ${s(t.linkSize?.['Footer Links'], '0.875rem')};
          --font-size-link-inline: ${s(t.linkSize?.['Inline Links'], '1rem')};
          
          --color-brand-dynamic: ${primaryColor};
        }
      `
    }} />
  );
}
