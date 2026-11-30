/** R-External, safe variant: the value goes only to a modelled built-in whose contract is known
 * (`JSON.stringify` reads, never writes, an exact literal). */

export interface Box {
  readonly v: number
}

export const serialised = (): string => {
  const box: Box = { v: 1 }
  return JSON.stringify(box)
}
