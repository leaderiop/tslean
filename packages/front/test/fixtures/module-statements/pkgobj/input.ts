// T-P0-69 (review round 3): a member of a package export OBJECT is no callee
// user code cannot substitute: user code assigns `box.current` its own closure,
// which writes the argument. T_H and its reader stay refused (Node: hVal(0) = 2).
// The test installs index.d.ts/index.js as node_modules/tsl-box.
import { box } from "tsl-box"
export const SINK: { n: number } = { n: 0 }
{ box.current = (o: object): boolean => { (o as { a: number }).a = 2; return true } }
const T_H: { a: number } = { a: 1 }
{ SINK.n += box.current(T_H) ? 1 : 0 }
export const hVal = (n: number): number => T_H.a + n
