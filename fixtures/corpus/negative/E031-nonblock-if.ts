// expect-reject: E031
// A bare-return `if (cond) return expr;` (no braces) is now accepted
// (SUB-R-134 — qadi's own compareLabels idiom); any OTHER non-block form
// stays rejected — this exercises a bare non-return statement.
export const f = (n: number): string => {
  if (n > 0) n.toString()
  return "n"
}
