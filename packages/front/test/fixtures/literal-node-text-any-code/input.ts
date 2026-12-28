/** The functions of `../literal-node-text` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so they refuse the module state of every program that holds them (T-P6-461), and have a program of their own. */
export interface PQ { readonly p: number; readonly q: number }
declare const kd: "q"
export const elemUnion = (o: PQ, k: "p" | "q"): number => o[k]
export const ambientElem = (o: PQ): number => o[kd]
