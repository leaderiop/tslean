// A refused function that writes module state: whoever calls it (a client of
// the module) changes what every reader of that state returns.
const RS: { n: number } = { n: 1 }
export function reset(): void {
  RS.n = 0
}
export const rsVal = (k: number): number => RS.n + k
