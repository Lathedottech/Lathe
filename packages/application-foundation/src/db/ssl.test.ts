import { describe, expect, it } from 'vitest';
import { pgSslOption } from './ssl.js';

describe('pgSslOption', () => {
  it('adds nothing when POSTGRES_SSL is disable', () => {
    expect(pgSslOption('disable')).toEqual({});
  });

  it('turns TLS on with certificate verification when POSTGRES_SSL is require', () => {
    expect(pgSslOption('require')).toEqual({ ssl: { rejectUnauthorized: true } });
  });
});
