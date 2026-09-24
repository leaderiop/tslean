/**
 * §93 pilot — INV-PILOT-013 continued (CCR-EL-064): real qadi's
 * `exceedsJsonDepth` (DecodeDepthGuard.ts) — the actual security-relevant
 * invariant this JSON-domain work has been building toward: an adversarial
 * payload nested past Lean's own... no, past `Schema`'s recursive-descent
 * call-stack limit raises a raw `RangeError` mid-decode rather than a typed
 * failure (real qadi's own module doc: confirmed empirically at 60,000
 * levels), so every recursive `Schema.suspend` decode boundary runs this
 * guard first.
 *
 * Real qadi's own `exceedsJsonDepth` walks with an EXPLICIT array-backed
 * stack, deliberately not recursion — "so the guard itself cannot be the
 * thing that overflows" (its own doc comment) — a `while` loop mutating a
 * `let`-bound stack via `.push`/`.pop`. That control-flow shape (mutable
 * locals reassigned inside a `while` loop) is a genuinely different, unbuilt
 * dialect capability from anything JSON-specific; converting it faithfully
 * is future work.
 *
 * `exceedsJsonDepthRec` below is instead a CURATED recursive reformulation
 * — the same pattern already established for `predicate-tree.ts`'s
 * `evalTreeDirect` (a curated recursive corpus function differentially
 * verified against a real qadi original written a genuinely different way)
 * — structurally recursing on the `Json` value itself (fan-out via `.some()`
 * over an `arr`'s elements or an `obj`'s field values, `depth` incremented
 * per level), rather than threading an explicit stack. `exceedsJsonDepth`
 * (the exported entry point, signature-identical to real qadi's) is
 * differentially verified against the REAL, unmodified, exported
 * `exceedsJsonDepth` over a fixed grid — same answer, different mechanism,
 * exactly the honest substitution `evalTreeDirect` already modeled.
 *
 * New capability this round: SUB-R-164, direct self-recursion over the
 * `Json` domain itself (not a user interface's own field, CCR-EL-055/059's
 * target) — dispatched via `Array.isArray`/inline `typeof`/`!== null`
 * narrowing exactly like `lengthOf`/`containsValue` (the guard is written
 * inline rather than as a call to a separate `isPlainObject` helper: guard
 * recognition is a same-module, direct-narrowing-only pre-pass, CCR-EL-062's
 * SUB-R-160, deliberately NOT propagated through helper-function calls —
 * inlining here is the honest match for what the dialect actually sees,
 * not a hidden divergence from real qadi's own `isPlainObject`-delegating
 * form), fanning out through `.some()` over the narrowed `arr`'s elements
 * (`jsonUnwrap`, CCR-EL-063) or an `obj`'s field VALUES (`Object.values(x)`
 * on an `obj`-narrowed `x` — SUB-R-165, `jsonObjValues` — keys are dropped
 * since depth-checking never needs them, real qadi's own
 * `Object.keys(frame.value)` re-keyed via `frame.value[key]` sidestepped
 * entirely by not needing the key at all).
 */
const exceedsJsonDepthRec = (value: unknown, maxDepth: number, depth: number): boolean => {
  if (depth > maxDepth) return true
  if (Array.isArray(value)) return value.some((c) => exceedsJsonDepthRec(c, maxDepth, depth + 1))
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.values(value).some((v) => exceedsJsonDepthRec(v, maxDepth, depth + 1))
  }
  return false
}

export const exceedsJsonDepth = (root: unknown, maxDepth: number): boolean => exceedsJsonDepthRec(root, maxDepth, 0)
