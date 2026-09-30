// A computed key reads its constant at compile time: no reference is left in
// the IR, so the reader is found in the source.
interface PQ {
  readonly p: number
  readonly q: number
}
enum KE {
  A = "p",
  B = "q",
}
const KO = { first: "p", second: "q" } as const
;(KE as unknown as { A: string }).A = "q"
;(KE as unknown as { B: string }).B = "p"
;(KO as unknown as { first: string }).first = "q"
;(KO as unknown as { second: string }).second = "p"
export const enumKeyVal = (n: number): number => {
  const o: PQ = { [KE.A]: n, [KE.B]: n + 1 }
  return o.p
}
export const constKeyVal = (n: number): number => {
  const o: PQ = { [KO.first]: n, [KO.second]: n + 1 }
  return o.p
}
