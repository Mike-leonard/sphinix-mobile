import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  sanitizeRichHtml,
  serializeJsonLd,
  sanitizeCssSize,
  sanitizeCssColor,
} from '@/lib/security/sanitize';
import DeviceDescription from '@/app/(main)/phones/[brandSlug]/[deviceSlug]/_components/tabs/DeviceDescription';
import { DynamicStyles } from '@/components/DynamicStyles';
import { StructuredData } from '@/components/StructuredData';

describe('Issue 6: XSS Sanitization (Descriptions, JSON-LD, DynamicStyles)', () => {
  describe('sanitizeRichHtml', () => {
    it('strips script tags, event handlers, iframes, svgs, and javascript: URIs', () => {
      const payload = `
        <h3>Overview</h3>
        <p>Safe <strong>bold</strong> text</p>
        <script>alert('xss')</script>
        <img src="x" onerror="alert(1)" />
        <a href="javascript:alert(2)">Click</a>
        <iframe src="https://evil.example"></iframe>
        <svg onload="alert(3)"></svg>
      `;
      const clean = sanitizeRichHtml(payload);
      expect(clean).toContain('<h3>Overview</h3>');
      expect(clean).toContain('<strong>bold</strong>');
      expect(clean).not.toContain('<script');
      expect(clean).not.toContain('onerror');
      expect(clean).not.toContain('javascript:');
      expect(clean).not.toContain('<iframe');
      expect(clean).not.toContain('<svg');
    });

    it('renders sanitized HTML in DeviceDescription component without executing scripts', () => {
      const device = {
        id: 'test-phone',
        name: 'Test Phone',
        brand: 'Acme',
        price: '$999',
        description: '<p>Hello</p><img src=x onerror=alert(1)><script>window.__xss=1</script>',
        specs: {},
      };
      const { container } = render(<DeviceDescription device={device} ratingBars={[]} />);
      expect(container.innerHTML).toContain('<p>Hello</p>');
      expect(container.innerHTML).not.toContain('<script');
      expect(container.innerHTML).not.toContain('onerror');
    });
  });

  describe('serializeJsonLd & StructuredData', () => {
    it('escapes <, >, & in JSON-LD to prevent </script> breakout', () => {
      const malicious = {
        '@context': 'https://schema.org',
        name: '</script><script>alert(1)</script>',
      };
      const output = serializeJsonLd(malicious);
      expect(output).not.toContain('</script>');
      expect(output).toContain('\\u003c/script\\u003e');
      expect(JSON.parse(output).name).toBe('</script><script>alert(1)</script>');
    });

    it('rejects non-JSON HTML injected into settings structuredData', () => {
      expect(serializeJsonLd('</script><script>alert(1)</script>')).toBe('');

      const { container } = render(
        <StructuredData
          settings={{
            seo: {
              advanced: {
                globalStructuredData: '</script><script>alert(1)</script>',
              },
              home: {
                structuredData: JSON.stringify({ '@type': 'WebPage', name: '</script><img src=x>' }),
              },
            },
          }}
        />
      );
      const scripts = container.querySelectorAll('script[type="application/ld+json"]');
      expect(scripts.length).toBe(1);
      expect(scripts[0].innerHTML).not.toContain('</script>');
      expect(scripts[0].innerHTML).toContain('\\u003c/script\\u003e');
    });
  });

  describe('sanitizeCssSize, sanitizeCssColor & DynamicStyles', () => {
    it('rejects CSS breakout payloads and falls back safely', () => {
      expect(sanitizeCssSize('1.5rem', '1rem')).toBe('1.5rem');
      expect(sanitizeCssSize('16px', '1rem')).toBe('16px');
      expect(sanitizeCssSize('1rem;}</style><script>alert(1)</script>', '1rem')).toBe('1rem');
      expect(sanitizeCssSize('expression(alert(1))', '1rem')).toBe('1rem');

      expect(sanitizeCssColor('#8b5cf6', '#a855f7')).toBe('#8b5cf6');
      expect(sanitizeCssColor('rgb(139, 92, 246)', '#a855f7')).toBe('rgb(139, 92, 246)');
      expect(sanitizeCssColor('red; }</style><script>alert(1)</script>', '#a855f7')).toBe('#a855f7');
      expect(sanitizeCssColor('url(https://evil.example/leak)', '#a855f7')).toBe('#a855f7');
    });

    it('sanitizes DynamicStyles interpolated CSS variables', () => {
      const { container } = render(
        <DynamicStyles
          settings={{
            typography: {
              h1Size: { 'Global Default': '2rem;}</style><script>alert(1)</script>' },
              navSize: '0.875rem',
            },
            appearance: {
              primaryColor: '#112233; }</style><img src=x onerror=alert(1)>',
            },
          }}
        />
      );
      const styleEl = container.querySelector('style');
      expect(styleEl).not.toBeNull();
      expect(styleEl.innerHTML).not.toContain('<script>');
      expect(styleEl.innerHTML).not.toContain('</style>');
      expect(styleEl.innerHTML).toContain('--font-size-h1-default: 2.25rem;');
      expect(styleEl.innerHTML).toContain('--color-brand-dynamic: #a855f7;');
    });
  });
});
