import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { colors, duration, ease, fonts, layers, radius, shadow, shell, space } from './tokens';

const docsDir = resolve(import.meta.dirname, '../../../docs');

function parseColorMapFromDoc07(doc07: string): Record<string, string> {
  const section = doc07.match(/### 2\.1 Colour([\s\S]*?)### 2\.2 Type/)?.[1] ?? '';
  const map: Record<string, string> = {};
  for (const line of section.split(/\r?\n/)) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 4) continue;
    const keys = [...cells[1].matchAll(/`(?:colors\.)?([A-Za-z]+)`/g)].map((m) => m[1]);
    const vals = [...cells[3].matchAll(/`(#[0-9A-Fa-f]{6}|rgba\([^)]+\))`/g)].map((m) => m[1]);
    if (keys.length === vals.length && keys.length > 0) {
      keys.forEach((k, idx) => {
        map[k] = vals[idx];
      });
    }
  }
  return map;
}

describe('tokens.ts matches docs/07 §2 and docs/08 §2', () => {
  it('matches all colour, font, space, radius, shadow, and layer tokens in docs/07 §2', () => {
    const doc07 = readFileSync(resolve(docsDir, '07-design-system.md'), 'utf8');
    const docColors = parseColorMapFromDoc07(doc07);

    expect(Object.keys(docColors).length).toBe(48);
    expect(Object.keys(colors).length).toBe(48);
    for (const [name, value] of Object.entries(colors)) {
      expect(docColors[name], `colour ${name}`).toBe(value);
    }

    expect(fonts).toEqual({
      sans: '"Inter", ui-sans-serif, system-ui, sans-serif',
      display: '"Barlow Condensed", "Inter", sans-serif',
      ml: '"Noto Sans Malayalam", "Inter", sans-serif',
    });

    expect(space).toEqual({
      1: 4,
      2: 8,
      3: 12,
      4: 16,
      5: 20,
      6: 24,
      8: 32,
      10: 40,
      12: 48,
      16: 64,
    });
    expect(radius).toEqual({ sm: 8, md: 12, lg: 16, full: 9999 });

    for (const [name, value] of Object.entries(shadow)) {
      expect(doc07, `shadow ${name}`).toContain(value);
    }

    expect(layers).toEqual({
      topbar: 30,
      bottomnav: 35,
      sidebarBackdrop: 35,
      sidebar: 40,
      search: 50,
      dropdown: 60,
      drawerBackdrop: 70,
      drawer: 75,
      dialog: 80,
      confirm: 95,
      toast: 110,
    });
    expect(shell).toEqual({ sidebarWidth: 256, topbarHeight: 64, bottomnavHeight: 64 });
  });

  it('matches duration and ease tokens in docs/08 §2', () => {
    const doc08 = readFileSync(resolve(docsDir, '08-motion-and-react-bits.md'), 'utf8');
    expect(duration).toEqual({ instant: 80, fast: 150, base: 200, slow: 300, emphasis: 450 });
    expect(ease).toEqual({
      standard: [0.22, 1, 0.36, 1],
      exit: [0.4, 0, 1, 1],
      spring: { type: 'spring', stiffness: 420, damping: 32, mass: 1 },
    });

    for (const ms of Object.values(duration)) {
      expect(doc08).toContain(`${ms} ms`);
    }
    expect(doc08).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(doc08).toContain('cubic-bezier(0.4, 0, 1, 1)');
    expect(doc08).toContain('stiffness: 420, damping: 32, mass: 1');
  });
});
