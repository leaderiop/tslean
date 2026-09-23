// expect-reject: E031
export const f = (n: number): string => {
  if (n > 0) return "p"
  return "n"
}
