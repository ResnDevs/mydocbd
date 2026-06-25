export function flattenJson(
  obj: Record<string, unknown>,
  prefix: string,
): Record<string, string> {
  const out: Record<string, string> = {};

  function walk(current: unknown, path: string) {
    if (current === null || current === undefined) return;
    if (typeof current === 'string' || typeof current === 'number' || typeof current === 'boolean') {
      out[path] = String(current);
      return;
    }
    if (Array.isArray(current)) {
      out[path] = JSON.stringify(current);
      return;
    }
    if (typeof current === 'object') {
      for (const [k, v] of Object.entries(current as Record<string, unknown>)) {
        walk(v, path ? `${path}.${k}` : k);
      }
    }
  }

  walk(obj, prefix);
  return out;
}
