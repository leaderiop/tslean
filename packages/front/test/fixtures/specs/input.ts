//@ requires n > 0
//@ ensures __result > 0
export function pos(n: number): number {
  return n
}

export const impure = (name: string): number => {
  return 1
}

//@ requires impure(1) > 0
export const specWithCall = (n: number): number => {
  return n
}
