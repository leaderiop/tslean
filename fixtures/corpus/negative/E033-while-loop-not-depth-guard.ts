// expect-reject: E033
// CCR-EL-082's `iterativeJsonDepthWalk` recognizer must refuse ANY `while`
// loop that isn't the EXACT `exceedsJsonDepth` idiom (SUB-R-193) — a
// superficially similar array-backed-stack walk (no `{value, depth}` frame
// shape at all here) still falls through to the plain E033 "statement kind
// WhileStatement" refusal, never silently miscompiled as depth-checking.
export const exceedsBound = (root: number, bound: number): boolean => {
  const stack: Array<number> = [root]
  while (stack.length > 0) {
    const n = stack.pop()
    if (n === undefined) break
    if (n > bound) return true
  }
  return false
}
