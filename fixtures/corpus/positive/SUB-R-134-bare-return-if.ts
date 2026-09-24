// `if (cond) return expr;` without braces — qadi's own compareLabels idiom
// (SecurityLabel.ts): a bare single return, no else, chained.
export const classify = (n: number): string => {
  if (n === 0) return "Zero"
  if (n === 1) return "One"
  return "Many"
}
