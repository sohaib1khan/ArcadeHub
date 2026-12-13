/**
 * Strip connection strings, tokens, and passwords out of a message before it is logged.
 * The replacement is a fixed label, so the original value never reaches the log.
 */
export function redactSecrets(message: string): string {
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "postgresql://[redacted]")
    .replace(
      /(password|passwd|token|api[_-]?key|secret|authorization)(['"]?\s*[:=]\s*['"]?)[^\s'",}]+/gi,
      "$1$2[redacted]",
    );
}
