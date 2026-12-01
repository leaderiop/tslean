// T-P0-69: a member of a package namespace import (here effect's `Record`
// module) is a callee user code cannot substitute (EL-COMP-007 §9): PTABLE,
// read only through it, keeps its value; PSINK is written.
import * as R from "effect/Record"
export const PSINK: { n: number } = { n: 0 }
const PTABLE: { readonly a: number; readonly b: number } = { a: 1, b: 2 }
{ PSINK.n = R.size(PTABLE) + R.keys(PTABLE).length }
export const ptableVal = (n: number): number => PTABLE.b + n
export const psinkVal = (n: number): number => PSINK.n + n
