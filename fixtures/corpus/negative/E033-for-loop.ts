// expect-reject: E033
export const f = (n: number): number => {
  for (let i = 0; i < n; i += 1) {
    n += 1
  }
  return n
}
