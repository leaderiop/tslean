// T-P2-55 review: a module whose Lean namespace component is `Int` (see option.ts).
export const I = "!"
export function repr(n: bigint): string {
  return typeof n === "bigint" ? "repr" : "other"
}
