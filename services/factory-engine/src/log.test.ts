import { describe, expect, it } from 'vitest';
import { createRedactingLogger } from './log.js';

// Fixture values are assembled at runtime so no scanner sees a literal secret.
const GITHUB_TOKEN = ['gh', 'p_', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('');
const AUTH_SECRET = ['auth', 'secret', 'value', '0123456789abcdef0123456789'].join('-');
const KIRO_KEY = ['kiro', 'key', 'value', '9876543210fedcba'].join('-');
const DB_PASSWORD = ['pw', 'S3cr3t', 'Xyz'].join('');
const DB_URL = `postgres://lathe_app:${DB_PASSWORD}@db.internal:5432/lathe`;

describe('Engine log redaction', () => {
  it('logs a pipeline event with none of the secrets it carries', () => {
    const lines: string[] = [];
    const log = createRedactingLogger([AUTH_SECRET, KIRO_KEY], (l) => lines.push(l));
    log({
      level: 'error',
      msg: `drive failed: token ${GITHUB_TOKEN} at ${DB_URL} with ${AUTH_SECRET} and ${KIRO_KEY}`,
      runId: '00000000-0000-4000-8000-000000000001',
      code: 'Error',
      detail: { BETTER_AUTH_SECRET: AUTH_SECRET, nested: [KIRO_KEY, DB_URL] },
    });
    expect(lines).toHaveLength(1);
    const line = lines[0] ?? '';
    for (const secret of [GITHUB_TOKEN, AUTH_SECRET, KIRO_KEY, DB_PASSWORD]) {
      expect(line).not.toContain(secret);
    }
    expect(line).toContain('[REDACTED]');
    expect(line).toContain('db.internal');
    expect(JSON.parse(line)).toMatchObject({ level: 'error', code: 'Error' });
  });

  it('keeps an event without secrets unchanged', () => {
    const lines: string[] = [];
    const log = createRedactingLogger([AUTH_SECRET], (l) => lines.push(l));
    log({ level: 'info', msg: 'drive finished', runId: 'r1' });
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      level: 'info',
      msg: 'drive finished',
      runId: 'r1',
    });
  });
});
