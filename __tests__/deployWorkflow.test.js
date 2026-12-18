// @vitest-environment node
import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';

describe('Issue 10: Deploy Workflow Security & Reliability', () => {
  const workflowPath = path.resolve(process.cwd(), '.github/workflows/deploy.yml');
  const workflow = fs.readFileSync(workflowPath, 'utf8');

  it('runs lint and unit tests as quality gates before build/deploy', () => {
    expect(workflow).toContain('npm run lint');
    expect(workflow).toContain('npm run test:run');
    expect(workflow).toContain('npm audit --omit=dev');
    expect(workflow.indexOf('npm run lint')).toBeLessThan(workflow.indexOf('npm run build'));
    expect(workflow.indexOf('npm run test:run')).toBeLessThan(workflow.indexOf('npm run build'));
  });

  it('pins SSH host keys and never disables StrictHostKeyChecking', () => {
    expect(workflow).not.toContain('StrictHostKeyChecking=no');
    expect(workflow).not.toContain('UserKnownHostsFile=/dev/null');
    expect(workflow).toContain('StrictHostKeyChecking=yes');
    expect(workflow).toContain('CPANEL_SSH_KNOWN_HOSTS');
  });

  it('uses staging extraction and atomic directory swap preserving previous release for rollback', () => {
    expect(workflow).not.toContain("find '${APP_PATH}' -mindepth 1 -maxdepth 1 -exec rm -rf");
    expect(workflow).toContain('.new');
    expect(workflow).toContain('.prev');
    expect(workflow).toContain('server.js');
  });

  it('writes server-only TURNSTILE_SECRET_KEY (not NEXT_PUBLIC_) and includes R2/Jina/Ollama env vars', () => {
    expect(workflow).toContain('TURNSTILE_SECRET_KEY=');
    expect(workflow).not.toMatch(/^\s*NEXT_PUBLIC_TURNSTILE_SITE_SECRECT=/m);
    expect(workflow).toContain('CLOUDFLARE_R2_ACCOUNT_ID=');
    expect(workflow).toContain('CLOUDFLARE_R2_ACCESS_KEY_ID=');
    expect(workflow).toContain('CLOUDFLARE_R2_SECRET_ACCESS_KEY=');
    expect(workflow).toContain('CLOUDFLARE_R2_BUCKET_NAME=');
    expect(workflow).toContain('NEXT_PUBLIC_R2_PUBLIC_DOMAIN=');
    expect(workflow).toContain('JINA_API_KEY=');
    expect(workflow).toContain('OLLAMA_API_KEY=');
  });
});
