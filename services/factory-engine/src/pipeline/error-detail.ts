/**
 * Short, non-secret description of an error thrown by an agent session, for
 * evidence. Keeps the error name, a stable `code` when present (KiroAdapterError,
 * SandboxError), the message and the message of its cause (for example git's stderr).
 * Callers still redact and truncate before storing.
 */
export function describeAgentError(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  const code = (error as { code?: unknown }).code;
  const head = typeof code === 'string' ? `${error.name}(${code})` : error.name;
  let text = error.message ? `${head}: ${error.message}` : head;
  const cause: unknown = error.cause;
  if (cause instanceof Error && cause.message) text += ` (cause: ${cause.message})`;
  return text;
}
