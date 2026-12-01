/** Friendly, accurate sign-in errors from the HTTP status (0 = the request never arrived). */
export function signInErrorMessage(status: number, code?: string): string {
  if (status === 429) return 'Too many tries. The ghost is guarding the door; wait a minute.';
  if (status === 0 || status >= 500) return "The Engine isn't answering. Start it, then try again.";
  if (status === 401 || code?.toLowerCase().includes('invalid') === true)
    return "That email and password don't match. Try again.";
  return "That didn't work. Check your email and password, then try again.";
}
