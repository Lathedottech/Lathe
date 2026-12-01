import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * WCAG AA contrast of the pairs the Team Operations UI uses (task P7-04). The app
 * changed the accent to teal, so its pairs are re-checked here from tokens.css.
 */
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'tokens.css'), 'utf8');

function tokenValue(name: string, depth = 0): string {
  if (depth > 5) throw new Error(`token ${name} refers to itself`);
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(css);
  const value = m?.[1]?.trim();
  if (value === undefined) throw new Error(`token ${name} is not defined`);
  const ref = /^var\(--([a-z0-9-]+)\)$/.exec(value);
  return ref?.[1] === undefined ? value : tokenValue(ref[1], depth + 1);
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  const digits = m?.[1];
  if (digits === undefined) throw new Error(`expected a 6-digit hex color, got ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(digits.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(fg: string, bg: string): number {
  const [a, b] = [luminance(tokenValue(fg)), luminance(tokenValue(bg))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('Team Operations token contrast (WCAG AA)', () => {
  it('computes the known ratio of black on white', () => {
    expect(contrast('color-white', 'color-black')).toBeGreaterThan(17);
  });

  const text: [string, string][] = [
    ['text-accent', 'surface-page'],
    ['text-accent', 'surface-raised'],
    ['text-accent', 'surface-accent'],
    ['text-primary', 'surface-accent'],
    ['text-on-accent', 'action-primary'],
    ['text-on-accent', 'action-primary-hover'],
    ['text-secondary', 'surface-raised'],
    ['text-muted', 'surface-raised'],
  ];
  it.each(text)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('the focus ring is at least 3:1 against the page and raised surfaces', () => {
    expect(contrast('focus-ring', 'surface-page')).toBeGreaterThanOrEqual(3);
    expect(contrast('focus-ring', 'surface-raised')).toBeGreaterThanOrEqual(3);
  });
});
