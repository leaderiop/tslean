// T-P0-69 (review round 3): a member of a package export OBJECT is no callee
// user code cannot substitute: user code assigns `box.current` its own closure,
// which writes the argument. T_H and its reader stay refused (Node: hVal(0) = 2).
// The test installs index.d.ts/index.js as node_modules/tsl-box.
import { box, visit } from "tsl-box"
import * as P from "tsl-box"
export const SINK: { n: number } = { n: 0 }
{ box.current = (o: object): boolean => { (o as { a: number }).a = 2; return true } }
const T_H: { a: number } = { a: 1 }
{ SINK.n += box.current(T_H) ? 1 : 0 }
export const hVal = (n: number): number => T_H.a + n
// T-P0-69 (review round 4): a trusted package function handed an OBJECT holding a
// method next to the table calls that method with the table, so the call is no
// inert use (its other arguments are not all primitives). T_V, T_W and their
// readers stay refused (Node: vVal(0) = wVal(0) = 2), bare and namespace-member form.
const V: { run(o: object): void } = { run(o: object): void { (o as { a: number }).a = 2 } }
const T_V: { a: number } = { a: 1 }
{ SINK.n += visit(V, T_V) ? 1 : 0 }
export const vVal = (n: number): number => T_V.a + n
const T_W: { a: number } = { a: 1 }
{ SINK.n += P.visit(V, T_W) ? 1 : 0 }
export const wVal = (n: number): number => T_W.a + n
