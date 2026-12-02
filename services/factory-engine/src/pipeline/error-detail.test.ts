import { describe, expect, it } from 'vitest';
import { describeAgentError } from './error-detail.js';

class CodedError extends Error {
  readonly code = 'auth_required';
  constructor(message: string) {
    super(message);
    this.name = 'KiroAdapterError';
  }
}

describe('describeAgentError', () => {
  it('keeps name, code and message of an adapter error', () => {
    expect(describeAgentError(new CodedError('login expired'))).toBe(
      'KiroAdapterError(auth_required): login expired',
    );
  });
  it('keeps name and message of a plain error', () => {
    expect(describeAgentError(new TypeError('bad'))).toBe('TypeError: bad');
  });
  it('returns the name alone when there is no message', () => {
    expect(describeAgentError(new Error(''))).toBe('Error');
  });
  it('never stringifies a non-error value', () => {
    expect(describeAgentError({ token: 'x' })).toBe('unknown error');
  });
});
