/**
 * Bulk array helpers that do not put the whole array on the call stack (T-CHK-16, C09.14).
 *
 * `target.push(...items)`, `Math.max(...items)` and `String.fromCharCode(...items)` pass EVERY element as an
 * argument, so the engine's argument limit (about 120,000 on Node's default stack) turns an input-sized array into a
 * `RangeError: Maximum call stack size exceeded`: a crash where the contract is a result or a located refusal. Any
 * array whose length follows the size of the user's program (declarations, statements, assumptions, emitted lines)
 * goes through these helpers; `packages/tsir/test/spread-calls.test.ts` fails on a call spread that is not listed as
 * bounded.
 */

/** Push every element of `items` onto `target`, in order. The bounded-stack form of `target.push(...items)`. */
export function pushAll<T>(target: T[], items: Iterable<T>): void {
  for (const item of items) target.push(item)
}

/** The greatest of `items`; `-Infinity` when empty, `NaN` when any item is `NaN`, `+0` over `-0`: exactly `Math.max()` /
 *  `Math.max(...items)` (each step is `Math.max`, so the semantics are the engine's, not a reimplementation). */
export function maxOf(items: Iterable<number>): number {
  let best = -Infinity
  for (const item of items) best = Math.max(best, item)
  return best
}

/** The least of `items`; `Infinity` when empty, `NaN` when any item is `NaN`, `-0` under `+0`: exactly `Math.min(...items)`. */
export function minOf(items: Iterable<number>): number {
  let best = Infinity
  for (const item of items) best = Math.min(best, item)
  return best
}

/** The string of UTF-16 code `units`. The bounded-stack `String.fromCharCode(...units)`: the units go through in
 *  chunks, so a megabyte string is as safe as a short one. */
export function fromCharCodes(units: readonly number[]): string {
  const CHUNK = 4096
  let out = ""
  for (let i = 0; i < units.length; i += CHUNK) out += String.fromCharCode(...units.slice(i, i + CHUNK))
  return out
}
