/** R-Exact, safe variant: reflection over a fresh literal of the declared type. */

export interface Config {
  readonly timeout: number
}

export const keyCount = (): number => {
  const c: Config = { timeout: 1 }
  return Object.keys(c).length
}
