// T-P6-809: the same, where reading a field runs code of the program, or Effect refuses what is left.
import { Struct } from "effect"
import * as S from "effect/Schema"
const shown = { get a(): S.String { throw new Error("a") }, b: S.String }
const hidden: { readonly a: S.String; readonly b: S.String } = { get a(): S.String { throw new Error("a") }, b: S.String }
const without = (fields: { readonly a: S.String; readonly b: S.String }) => S.Struct(Struct.omit(fields, ["b"]))
const Held = S.Struct({ a: S.suspend(() => S.String), b: S.String })
const boom = (): number => { throw new Error("boom") }
const by = { a: (s: S.String) => { const c = boom(); return s } }
const keys = { some(): boolean { throw new Error("keys") } } as never
export const keysOfTheProgram = S.Struct(Struct.pick({ a: S.String, b: S.String }, keys))
export const ofAGetter = S.Struct(Struct.omit(shown, ["b"]))
export const ofAHiddenGetter = S.Struct({ ...Struct.omit(hidden, ["b"]), c: S.String })
export const pickedHidden = S.Struct(Struct.pick(hidden, ["a"]))
export const handedOn = without(hidden)
export const handedOnInPlace = without({ get a(): S.String { throw new Error("a") }, b: S.String })
export const checked = Struct.omit(Held.fields, ["b"]).a.check(S.makeFilter(() => true))
export const keysInPlace = S.Struct(Struct.omit({ a: S.String, b: S.String }, { some(): boolean { throw new Error("keys") } } as never))
export const omittedGetter = S.Struct(Struct.omit({ get a(): S.String { throw new Error("a") }, b: S.String }, ["a"]))
export const omittedHidden = S.Struct(Struct.omit(hidden, ["a"]))
export const evolvedByAPart = S.Struct(Struct.evolve({ a: S.String }, Struct.pick(by, ["a"])))
