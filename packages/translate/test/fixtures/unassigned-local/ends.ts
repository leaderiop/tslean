// T-P6-732: the end of a body gives `undefined`, which the type `null` does not have: the model fails there.

// @ts-ignore
const emptyBody = (n: number): null => {}

export function atEmptyBody(n: number): number {
  return emptyBody(n) === null ? 7 : 8
}

// @ts-ignore
const onePath = (n: number): null => {
  if (n > 0) return null
}

export function atOnePath(n: number): number {
  return onePath(n) === null ? 7 : 8
}
