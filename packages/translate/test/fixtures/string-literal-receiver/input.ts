// T-BLT-07: `String.prototype.split` on a receiver typed as a string LITERAL (`s: "a,b,c"`, a `const` of literal
// type) is the `String.split` form, exactly like a `string` receiver: one accepts rule in the catalogue.
export const literalParam = (s: "a,b,c", sep: string): string[] => s.split(sep)
export const literalConst = (): string[] => {
  const s = "x-y-z"
  return s.split("-")
}
export const literalLimit = (s: "a,b,c"): string[] => s.split(",", 2)
export const plainParam = (s: string): string[] => s.split(",")
export const literalNoSep = (s: "abc"): string[] => s.split()
