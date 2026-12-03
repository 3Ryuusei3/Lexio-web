/** Room sync helpers with no dependencies (also used by the dev lab and the tests) */

/**
 * `next`, keeping every part of `prev` that didn't change (same object): a
 * message brings the whole party anew, and with new objects everywhere every
 * screen redrew everything several times a second
 */
export function shareUnchanged<T>(prev: T, next: T): T {
  if (Object.is(prev, next)) return prev;
  if (typeof prev !== "object" || typeof next !== "object" || prev === null || next === null) return next;
  if (Array.isArray(prev) !== Array.isArray(next)) return next;
  if (Array.isArray(prev) && Array.isArray(next)) {
    let same = prev.length === next.length;
    const out = next.map((v, i) => {
      const k = shareUnchanged(prev[i], v);
      if (k !== prev[i]) same = false;
      return k;
    });
    return (same ? prev : out) as T;
  }
  const a = prev as Record<string, unknown>;
  const b = next as Record<string, unknown>;
  const keys = Object.keys(b);
  let same = keys.length === Object.keys(a).length;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    out[k] = shareUnchanged(a[k], b[k]);
    if (out[k] !== a[k]) same = false;
  }
  return (same ? prev : out) as T;
}
