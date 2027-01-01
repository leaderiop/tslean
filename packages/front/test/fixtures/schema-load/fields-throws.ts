// T-P6-809: the same, where reading a field runs code of the program, or Effect refuses what is left.
import { Struct } from "effect"
import * as S from "effect/Schema"
const shown = { get a(): S.String { throw new Error("a") }, b: S.String }
const hidden: { readonly a: S.String; readonly b: S.String } = { get a(): S.String { throw new Error("a") }, b: S.String }
const without = (fields: { readonly a: S.String; readonly b: S.String }) => S.Struct(Struct.omit(fields, ["b"]))
const Held = S.Struct({ a: S.suspend(() => S.String), b: S.String })
export const ofAGetter = S.Struct(Struct.omit(shown, ["b"]))
export const ofAHiddenGetter = S.Struct({ ...Struct.omit(hidden, ["b"]), c: S.String })
export const pickedHidden = S.Struct(Struct.pick(hidden, ["a"]))
export const handedOn = without(hidden)
export const handedOnInPlace = without({ get a(): S.String { throw new Error("a") }, b: S.String })
export const checked = Struct.omit(Held.fields, ["b"]).a.check(S.makeFilter(() => true))
