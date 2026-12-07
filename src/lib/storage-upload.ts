/**
 * Headers for a direct upload to storage, as JobLens signed them. The phone sets
 * Host and Content-Length itself, and a header given as a list is sent as one value.
 */
export function normalizeHeaders(
  headers: Record<string, string | string[]>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([name]) => !['host', 'content-length'].includes(name.toLowerCase()))
      .map(([name, value]) => [name, Array.isArray(value) ? value.join(', ') : value]),
  );
}
