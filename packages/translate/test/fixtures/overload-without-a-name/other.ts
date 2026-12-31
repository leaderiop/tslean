/** The signatures of a default function without its name, the implementation with it (T-P6-669). */
export default function(a: string): number
export default function(a: number): number
export default function measure(a: string | number): number {
  if (typeof a === "number") return a > 10 ? measure(a - 10) : a
  return a === "" ? -1 : measure(a.length + 7)
}
export const here = (s: string): number => measure(s) * 100 + measure(23)
