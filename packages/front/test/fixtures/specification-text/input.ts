// T-P6-357: texts and block comments with lines that look like a specification or like `@ts-ignore`, and comments that are one.
export const doc = `
//@ requires x > 0
export function f() {}
// @ts-ignore
`
/*
//@ ensures __result > 0
*/
export const after = (x: number): number => x

/** An example.
 * @example
 * // @ts-ignore is what nobody should write
//@ requires n > 0
 */
export const documented = (n: number): number => n

export const spliced = (n: number): string => `a // @ts-ignore ${
  // @ts-ignore
  n + 1} b
//@ requires n > 0
${n}
//@ ensures true
`
export const url = "https://example.org//@ requires" + 'it\'s // @ts-ignore'
export const isTwo = (s: string): boolean => /[/]/.test(s) && s === "//@ requires x"

//@ requires n > 0
//@ ensures __result > 0
export function kept(n: number): number {
  return n
}
