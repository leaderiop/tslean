// T-P6-274: a record in a branch of a conditional spread is claimed to have a field that it lacks where it is stored.

export interface Named {
  readonly a: number
  readonly c: string
}
export interface Bare {
  readonly a: number
}
const isNamed = (x: Bare): x is Named => x.a !== 0

//@ exact x
export function claimed(x: Bare, p: boolean, q: boolean): Named {
  if (!isNamed(x)) return { a: 0, c: "none" }
  return {
    a: 0,
    c: "",
    ...(p ? x : {}),
    ...(q ? { a: 1 } : {}),
    ...(p ? { a: 2 } : {}),
    ...(q ? { a: 3 } : {}),
  }
}
