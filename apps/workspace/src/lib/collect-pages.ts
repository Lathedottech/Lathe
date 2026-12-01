import type { EngineFailure } from './engine';

/** One page of a C4 cursor-paginated list. */
export interface PageOf<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

export type Collected<T> =
  | { readonly ok: true; readonly items: readonly T[]; readonly truncated: boolean }
  | ({ readonly ok: false } & EngineFailure);

type PageResult<T> =
  { readonly ok: true; readonly data: PageOf<T> } | ({ readonly ok: false } & EngineFailure);

/**
 * Reads a cursor-paginated list to the end, or to `maxPages`. `truncated` says the list was cut,
 * so the screen can say it shows only the first entries. A cursor that repeats would loop forever,
 * so it ends the read as truncated too. Any failure on a page is returned as is.
 */
export async function collectPages<T>(
  getPage: (cursor: string | undefined) => Promise<PageResult<T>>,
  maxPages = 10,
): Promise<Collected<T>> {
  const items: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const result = await getPage(cursor);
    if (!result.ok) return result;
    items.push(...result.data.items);
    const next = result.data.nextCursor;
    if (next === null) return { ok: true, items, truncated: false };
    if (seen.has(next)) return { ok: true, items, truncated: true };
    seen.add(next);
    cursor = next;
  }
  return { ok: true, items, truncated: true };
}
