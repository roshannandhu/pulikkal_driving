import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// D-140: the public privacy page Google needs before the OAuth app can be published (Gmail sending, D-132).
const html = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/privacy.html'),
  'utf8',
);

describe('public privacy page (D-140)', () => {
  it('names the school, the contact address and the send-only use of Gmail', () => {
    expect(html).toContain('<title>Privacy policy · Pulikkal Motor Driving School</title>');
    expect(html).toContain('mailto:pulikkalmotors@gmail.com');
    expect(html).toContain('permission to send email only');
  });

  it('loads nothing from another site', () => {
    expect(html).not.toMatch(/(src|href)="(https?:)?\/\//);
  });
});
