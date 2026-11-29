// T-BLT-32: `c && p` with a `boolean` `c` and a `boolean | undefined` `p` yields `c` itself when it is `false`, so the
// left operand lands at the optional result; it has no flow site (`@ts-lean/tsir` flows decline `logic.l` under `&&`)
// and the conversion point converts only at flow sites (D-02 Decision 8c). Until T-FLOW-32 gives it one, each of these
// is refused TSL-E500 by kind (`packages/translate/test/truthiness.test.ts`), never emitted ill-typed.
export function andIf(c: boolean, p: boolean | undefined): number {
  if (c && p) return 1
  return 0
}
export const andVal = (c: boolean, p: boolean | undefined): boolean | undefined => c && p
export const andCoal = (c: boolean, p: boolean | undefined): boolean => (c && p) ?? false
export const shortAnd = (c: boolean, x: number): boolean | undefined => c && (x + 0.5 > 1 ? true : undefined)
