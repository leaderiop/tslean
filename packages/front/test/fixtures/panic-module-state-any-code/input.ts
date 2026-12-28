/** The functions of `../panic-module-state` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so they refuse the module state of every program that holds them (T-P6-461), and have a program of their own. */
const M = { x: 1 }
export const readM = (): number => M.x
// A member by a key that can be any string, of a value of two types.
export function byKey(o: Record<string, number> | Record<string, string>, k: string): number | string | undefined {
  const q: any = 1
  void q
  return o[k]
}
