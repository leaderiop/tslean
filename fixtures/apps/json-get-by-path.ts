/**
 * §93 pilot — INV-PILOT-013/014 continued (CCR-EL-065): real qadi's
 * `getByPath` (Matcher.ts, genuinely EXPORTED — a true differential test is
 * possible here, unlike `lengthOf`/`containsValue`/`isObject`/
 * `isPlainObject`) — the last item this JSON-domain round left open.
 *
 * Real qadi's own version walks with a mutable `let current`/`let start`
 * inside a `for(;;)` loop over `path`'s own dot-separated substrings
 * (`path.indexOf(".", start)`/`path.slice(start, end)`), the same unbuilt
 * mutable-loop capability `exceedsJsonDepth` needed (CCR-EL-064) — future
 * work, out of scope here too.
 *
 * `getByPathAt` below is instead a CURATED recursive reformulation — same
 * `evalTreeDirect`/`exceedsJsonDepthRec` pattern — that avoids the mutable
 * loop by pre-splitting `path` into `parts` (`String.split`, SUB-R-144,
 * already supported) and recursing over an explicit index `i` rather than
 * shrinking the list: `i` increments each call, bounded by `parts.length`
 * (SUB-R-167's termination measure), so NEITHER `parts` nor `current`
 * itself need to structurally shrink — `current` in particular CHANGES to
 * an unrelated `Json` value each call (the looked-up child), never a
 * smaller one, so the `arr`/`obj` fan-out termination CCR-EL-064 used
 * doesn't apply here at all; a bounded Nat counter is the right measure.
 *
 * New capability this round: SUB-R-167 (general `arr[i]` indexing, not just
 * `arr[arr.length-1]` — scoped to `List String`, matching `lastD`'s own
 * established String-only scope, SUB-R-145); SUB-R-168 (`Object.hasOwn(x,
 * k)` on an `obj`-narrowed `x`); SUB-R-169 (`x[k]` — general, non-`.length`
 * -relative — on an `obj`-narrowed `x`, a dynamic key lookup into its
 * `List (String × Json)` payload); SUB-R-170 (a bounded-index
 * self-recursion template: a Nat parameter incrementing by exactly 1 each
 * recursive call, guarded by `i >= otherParam.length`, terminates on
 * `otherParam.length - i` — genuinely simpler than CCR-EL-064's `Json`
 * fan-out template, since neither the `Json` payload nor the `List String`
 * itself needs to shrink, only the counter).
 */
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const getByPathAt = (current: unknown, parts: ReadonlyArray<string>, i: number): unknown | undefined => {
  if (i >= parts.length) return current
  if (isPlainObject(current)) {
    if (typeof current === "object" && current !== null && !Array.isArray(current)) {
      const part = parts[i]!
      if (!Object.hasOwn(current, part)) return undefined
      return getByPathAt(current[part], parts, i + 1)
    }
    return undefined
  }
  return undefined
}

export const getByPath = (input: unknown, path: string): unknown | undefined =>
  path === "" ? input : getByPathAt(input, path.split("."), 0)
