enum E {
  A = "a",
  B = "b",
}
;(E as unknown as { A: string }).A = "z"
export const enumVal = (n: number): string => (n === 0 ? E.A : E.B)
export const enumParam = (e: E, n: number): number => (e.length > 0 ? n : 0)
namespace NS {
  export const inner = 3
}
// A namespace body is module-level code too.
const NM: { n: number } = { n: 1 }
namespace NW {
  NM.n = 3
}
export const nmVal = (n: number): number => NM.n + n
export const nsVal = (n: number): number => n + 1
