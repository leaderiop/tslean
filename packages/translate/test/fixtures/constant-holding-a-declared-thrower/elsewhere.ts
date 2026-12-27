export interface Bad { readonly code: number }

export const strict = (n: number): number => {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n
}
export const heldElsewhere: (n: number) => number = strict
