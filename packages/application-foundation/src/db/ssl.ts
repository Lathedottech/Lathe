import type { PoolConfig } from 'pg';

/** The POSTGRES_SSL setting: `disable` (the default) or `require`. */
export type PostgresSsl = 'disable' | 'require';

/**
 * pg connection options for POSTGRES_SSL. `disable` adds nothing, so local development, CI and
 * the verifier connect exactly as before. `require` turns TLS on and keeps certificate
 * verification (no `rejectUnauthorized: false`).
 */
export function pgSslOption(mode: PostgresSsl): Pick<PoolConfig, 'ssl'> {
  return mode === 'require' ? { ssl: { rejectUnauthorized: true } } : {};
}
