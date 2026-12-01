import { describe, expect, it } from 'vitest';
import { signInErrorMessage } from './sign-in-errors';

describe('signInErrorMessage', () => {
  it('maps statuses to plain language and never shows the status text', () => {
    expect(signInErrorMessage(401)).toBe("That email and password don't match. Try again.");
    expect(signInErrorMessage(400, 'INVALID_EMAIL_OR_PASSWORD')).toMatch(/don't match/);
    expect(signInErrorMessage(429)).toMatch(/Too many tries/);
    for (const s of [0, 500, 502, 504])
      expect(signInErrorMessage(s)).toBe("The Engine isn't answering. Start it, then try again.");
    expect(signInErrorMessage(403)).not.toMatch(/Request failed|\d{3}/);
  });
});
