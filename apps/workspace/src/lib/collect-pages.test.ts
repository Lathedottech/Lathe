import { describe, expect, it } from 'vitest';
import { collectPages, type PageOf } from './collect-pages';

/** FIXTURE: a list of numbers served in pages, with a call counter. */
function source(total: number, size: number) {
  const calls: (string | undefined)[] = [];
  const getPage = async (cursor: string | undefined) => {
    calls.push(cursor);
    const start = cursor === undefined ? 0 : Number(cursor);
    const items = Array.from({ length: Math.min(size, total - start) }, (_, i) => start + i);
    const next = start + size < total ? String(start + size) : null;
    return { ok: true as const, data: { items, nextCursor: next } satisfies PageOf<number> };
  };
  return { getPage, calls };
}

describe('collectPages', () => {
  it('reads every page of a list, in order', async () => {
    const { getPage, calls } = source(25, 10);
    const r = await collectPages(getPage);
    expect(r).toEqual({
      ok: true,
      items: Array.from({ length: 25 }, (_, i) => i),
      truncated: false,
    });
    expect(calls).toEqual([undefined, '10', '20']);
  });

  it('returns an empty list as an empty, complete list', async () => {
    const r = await collectPages(source(0, 10).getPage);
    expect(r).toEqual({ ok: true, items: [], truncated: false });
  });

  it('stops at the page limit and says the list was cut', async () => {
    const { getPage, calls } = source(100, 10);
    const r = await collectPages(getPage, 3);
    expect(r.ok && r.items).toHaveLength(30);
    expect(r.ok && r.truncated).toBe(true);
    expect(calls).toHaveLength(3);
  });

  it('does not loop forever on a cursor that repeats', async () => {
    let calls = 0;
    const r = await collectPages(async () => {
      calls += 1;
      return { ok: true as const, data: { items: [calls], nextCursor: 'same' } };
    });
    expect(r.ok && r.truncated).toBe(true);
    expect(calls).toBeLessThanOrEqual(3);
  });

  it('returns the failure of any page, not a partial list', async () => {
    let calls = 0;
    const r = await collectPages<number>(async () => {
      calls += 1;
      return calls === 1
        ? { ok: true as const, data: { items: [1], nextCursor: 'b' } }
        : { ok: false as const, kind: 'forbidden' as const, message: 'no' };
    });
    expect(r).toEqual({ ok: false, kind: 'forbidden', message: 'no' });
  });
});
