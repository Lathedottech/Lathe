import { describe, expect, it } from 'vitest';
import { readAppEnv } from './env';

const base = {
  POSTGRES_DB: 'lathe',
  LATHE_DB_APP_ROLE: 'lathe_app',
  LATHE_DB_APP_PASSWORD: 'unused-in-this-test',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
};

describe('POSTGRES_SSL', () => {
  it('is disable when unset', () => {
    expect(readAppEnv(base).POSTGRES_SSL).toBe('disable');
  });

  it('is require when set to require', () => {
    expect(readAppEnv({ ...base, POSTGRES_SSL: 'require' }).POSTGRES_SSL).toBe('require');
  });

  it('rejects any other value', () => {
    expect(() => readAppEnv({ ...base, POSTGRES_SSL: 'prefer' })).toThrow();
    expect(() => readAppEnv({ ...base, POSTGRES_SSL: 'true' })).toThrow();
    expect(() => readAppEnv({ ...base, POSTGRES_SSL: 'verify-full' })).toThrow();
  });
});
