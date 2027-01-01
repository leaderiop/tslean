// T-P6-810: the same, where making the table, or reading it, throws while the module loads.
import * as S from "effect/Schema"
import * as HttpApiSchema from "effect/unstable/httpapi/HttpApiSchema"
const boom = (): string => { throw new Error("boom") }
const early = () => { const give = () => text; const given = give(); const text = S.String; return { given, text } }
const unused = () => { const text = boom(); return { text, schema: S.String } }
const statement = () => { boom(); return { schema: S.String } }
const refusedSchema = () => { const bad = S.Tuple([S.optionalKey(S.String), S.String]); return { schema: S.String, bad } }
const branch = (isFine: boolean) => { if (!isFine) throw new Error("branch"); return { schema: S.String } }
const shapes = { get a(): S.String { throw new Error("a") }, b: S.String }
const byKey = (key: "a" | "b") => ({ schema: shapes[key] })
const hidden: { readonly a: S.String } = { get a(): S.String { throw new Error("a") } }
const byHiddenKey = (key: "a") => ({ schema: hidden[key] })
const plain = { a: S.String }
const byPlainKey = (key: "a") => ({ schema: plain[key] })
const ofKey = { toString(): string { throw new Error("key") } }
const keyOfBoom = () => ({ schema: plain[boom() as "a"] })
const piped = <Q extends S.Top>(schema: Q) => ({ schema: schema.pipe(S.annotate({ title: "x" })) })
const pipedText = (schema: S.String) => ({ schema: schema.pipe(S.annotate({ title: "x" })) })
const annotated = (schema: S.String) => ({ schema: schema.annotate({ title: "x" }) })
const getterInside = () => { const own = { get a(): S.String { throw new Error("own") } }; return { schema: own.a } }
const hiddenInside = () => { const own: { readonly a: S.String } = { get a(): S.String { throw new Error("own") } }; return S.Struct({ ...own }) }
const checked = <Q extends S.Top>(schema: Q) => { const held = S.suspend(() => schema); return { schema: held.check(S.makeFilter(() => true)) } }
const literalOf = (key: "a") => { const numbers = { a: Infinity }; return S.Literal(numbers[key]) }
const noPipe = { pipe() { throw new Error("pipe") }, annotate() { throw new Error("annotate") } } as never
export const readEarly = early().given
export const unusedThrows = unused().schema
export const statementThrows = statement().schema
export const unusedRefused = refusedSchema().schema
export const besideARefused = { bad: S.Tuple([S.optionalKey(S.String), S.String]), good: { schema: S.String } }.good.schema
export const branchThrows = branch(false).schema
export const getterByKey = byKey("a").schema
export const hiddenByKey = byHiddenKey("a").schema
export const keyIsAnObject = byPlainKey(ofKey as never).schema
export const keyIsAnObjectInPlace = byPlainKey({ toString(): string { throw new Error("key") } } as never).schema
export const keyThrows = keyOfBoom().schema
export const pipeOfTheProgram = piped(noPipe).schema
export const pipeInPlace = pipedText({ pipe() { throw new Error("pipe") } } as never).schema
export const annotateOfTheProgram = annotated(noPipe).schema
export const getterInABody = getterInside().schema
export const hiddenInABody = hiddenInside()
export const checkOfASuspend = checked(S.String).schema
export const literalIsInfinite = literalOf("a")
export const statusOfTheProgram = (noPipe as S.String).pipe(HttpApiSchema.status(403))
export const statusOfBoom = S.String.pipe(HttpApiSchema.status(boom() as never))
