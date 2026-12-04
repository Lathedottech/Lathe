import { REDACTED, redactValue } from './evidence/index.js';

const MIN_SECRET_LENGTH = 8;

/**
 * Builds the Engine's log sink. Every value goes through the evidence redactor
 * (patterns and secret-looking keys), then every exact secret value the process
 * holds is removed, so a bare secret in free text is hidden too.
 */
export function createRedactingLogger(
  secrets: readonly (string | undefined)[],
  write: (line: string) => void,
): (event: unknown) => void {
  const known = secrets
    .filter((s): s is string => s !== undefined && s.length >= MIN_SECRET_LENGTH)
    .sort((a, b) => b.length - a.length);
  return (event) => {
    let line = JSON.stringify(redactValue(event));
    for (const secret of known) {
      line = line.split(secret).join(REDACTED);
      // The same value as it appears inside a JSON string.
      const escaped = JSON.stringify(secret).slice(1, -1);
      if (escaped !== secret) line = line.split(escaped).join(REDACTED);
    }
    write(line);
  };
}
