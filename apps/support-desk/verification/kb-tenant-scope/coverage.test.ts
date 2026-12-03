import { describe, expect, it } from 'vitest';
import * as kb from '../../src/kb';
import { KB_ACTIONS } from './manifest';

/** Exports of `src/kb` that are actions: defineAction attaches the permission to them. */
const exportedActions = Object.entries(kb).filter(
  ([, value]) =>
    typeof value === 'function' &&
    typeof (value as { permission?: unknown }).permission === 'string',
) as [string, { permission: string }][];

describe('KB Tenant-Scope Regression: coverage', () => {
  it('every action exported by src/kb is in the manifest with the same permission', () => {
    const problems = exportedActions
      .filter(([name, action]) => {
        const entry = (KB_ACTIONS as Record<string, { permission: string } | undefined>)[name];
        return entry?.permission !== action.permission;
      })
      .map(([name, action]) => `${name} (${action.permission})`);
    expect(problems, 'actions without a matching manifest entry').toEqual([]);
  });

  it('every action of the manifest is exported by src/kb', () => {
    const names = new Set(exportedActions.map(([name]) => name));
    expect(Object.keys(KB_ACTIONS).filter((n) => !names.has(n))).toEqual([]);
  });

  it('the tests never receive the owner credentials', () => {
    expect(process.env['LATHE_DB_OWNER_PASSWORD']).toBeUndefined();
    expect(process.env['LATHE_DB_OWNER_ROLE']).toBeUndefined();
  });
});
