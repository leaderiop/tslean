/** The functions of `input.ts` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so beside a call out of data the claims about the module state of the program rest on that read (T-P6-585), and the
 * functions have a program of their own. */
const OPS: Readonly<Record<string, (a: number, b: number) => number>> = { add: (a, b) => a + b, neg: (a) => -a }
export const op = (k: string): number => {
  const f = OPS[k]
  return f === undefined ? 0 : f(3, 1)
}
