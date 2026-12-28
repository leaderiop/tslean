/** T-P6-413: what stays refused. */
import type { A } from "./cycle-a.ts"
import type { Bad, BadU, HoldsBad, MapTree, Plain } from "./declines.ts"
import { total } from "./matcher.ts"
import type { Trace } from "./same.ts"
import type { Role } from "./tree.ts"
/** The same recursive type under another name: translated since T-P6-458. */
export const cross = (n: number): number => { const t: Trace = { n, children: [] }; return total(t) }
export const mt = (t: MapTree): number => t.n
export const badU = (t: BadU | undefined): number => t === undefined ? 0 : 1
export const bad = (t: Bad): number => t.b === null ? 0 : 1
export const hb = (t: HoldsBad): number => t.b.b === null ? 0 : 1
export const plain = (t: Plain): number => 1
export const cyc = (t: A): number => t.n
export const roleOfNumber = (r: Role<number>): number => r.id
