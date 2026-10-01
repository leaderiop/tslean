const P: { n: number } = { n: 1 }
function bump(o: { n: number }): number {
  o.n = 7
  return 0
}
const z = bump(P)
export const zVal = (k: number): number => z + k
export const paramInitVal = (k: number): number => P.n + k
const Q: { xs: number[] } = { xs: [1] }
function grow(o: { xs: number[] }): number {
  o.xs.push(2)
  return 0
}
const g = grow(Q)
export const growVal = (k: number): number => (Q.xs[1] ?? 0) + k + g
const R2: { n: number } = { n: 1 }
function setIt(): number {
  R2.n = 4
  return 0
}
const s = setIt()
export const setItVal = (k: number): number => R2.n + k + s
