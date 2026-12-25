// T-CHK-04: constant keys (a shorthand member, an auto-numbered enum member) and an aliased library receiver.
import { Auto } from "./lib.ts"
import M = globalThis.Math
import { dk } from "./ambient.js"

export const mx = (a: number): number => M.max(a, 1)

const m = "mm"
const OBJ = { m, other: "o" } as const
export interface AO { readonly mm: number; readonly o: number }
export const shorthandKey = (n: number): AO => ({ [OBJ.m]: n, o: 1 })
export const enumAuto = (n: number): { readonly [k: number]: number } => ({ [Auto.B]: n })
export interface DK { readonly dk: number }
export const ambientKeyed = (n: number): DK => ({ [dk]: n })

// T-P6-214: the declaration of a field spelled by a key, looked up in the receiver's type for the read of its record.
export const keyedField = (o: { readonly r: { readonly n: number } }): number => o["r"].n
