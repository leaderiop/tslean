// T-P6-228: the elements of a text of a literal type where `noUncheckedIndexedAccess` is off: the read has the type `string`.

export const text = "xyz"

export function param(s: "xyz"): string | undefined {
  return s[1]
}
export function isUndefined(s: "xyz", i: number): boolean {
  return s[i] === undefined
}
export function orUndefined(s: "xyz" | undefined): string | undefined {
  return s?.[1]
}
