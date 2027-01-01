// T-P6-810: schemas that are read from a table, whose entries a function of the program makes, as qadi writes them (`ENFORCEMENT_ERROR_WIRE`).
import * as S from "effect/Schema"
import * as HttpApiSchema from "effect/unstable/httpapi/HttpApiSchema"
import { NAMES } from "./parts.ts"
import * as Parts from "./parts.ts"
type Tag = "Denied" | "Broken"
const CLASSES = { ...({ Denied: "denied" } as const), Broken: "outage" } as const
const STATUS = { denied: 403, outage: 502 } as const satisfies { readonly [name: string]: number }
const wire = <K extends Tag, Q extends S.Top & { readonly Type: { readonly _tag: K } }>(tag: K, schema: Q, project: (error: { readonly _tag: K }) => Q["Type"]) => { const name = CLASSES[tag]; const status = STATUS[name]; return { class: name, status, schema: schema.pipe(HttpApiSchema.status(status)), project } }
const table = { Denied: wire("Denied", S.TaggedStruct("Denied", {}), (error) => error), Broken: wire("Broken", S.TaggedStruct("Broken", { at: S.String }), (error) => ({ _tag: error._tag, at: "x" })) }
const piped = <Q extends S.Top>(schema: Q) => ({ schema: schema.pipe(S.annotate({ title: "x" })) })
const withConst = <Q extends S.Top>(schema: Q) => { const title = "x", named = schema.annotate({ title }); return { title, schema: named } }
const shapes = { a: S.String, b: S.Number }
const byKey = <K extends "a" | "b">(key: K) => ({ schema: shapes[key] })
const byKeys = (keys: readonly ["a", "b"]) => S.Union([shapes[keys[0]], shapes[keys[1]]])
const shadows = () => { const shapes = { a: S.Boolean }; return { schema: shapes.a } }
const callsItsOwn = () => { const text = S.String; const give = () => text; const given = give(); return { schema: given } }
const literalOfATable = (tag: Tag) => { const name = CLASSES[tag]; return S.Literal(name) }
const repeated = "a".repeat(2)
const nameOf = <K extends "a" | "b">(key: K) => S.Literal(NAMES[key])
export const nameOfAnotherFile = nameOf("a")
export const denied = table.Denied.schema
export const broken = table.Broken.schema
export const brokenByName = table["Broken"].schema
export const inAStruct = S.Struct({ denied: table.Denied.schema, at: S.optionalKey(table.Broken.schema) })
export const status = S.String.pipe(HttpApiSchema.status(403))
export const statusByName = S.String.pipe(HttpApiSchema.status("Forbidden"))
export const pipedInATable = piped(S.String).schema
export const constInATable = withConst(S.Number).schema
export const keyInATable = byKey("a").schema
export const keysInATable = byKeys(["a", "b"])
export const shadowed = shadows().schema
export const ownFunction = callsItsOwn().schema
export const literal = literalOfATable("Broken")
export const tupleOfBoth = S.Tuple([byKey("a").schema, withConst(S.Number).schema])
export const nameInANamespace = S.Literal(Parts.NAMES.a)
export const textByItsType = S.String.check(S.isStartsWith(repeated))
export const bigAway = S.BigInt.check(S.isLessThanBigInt(Parts.sizes.big))
export const startAway = S.String.check(S.isStartsWith(Parts.sizes.start))
const letters = S.Literal("ab")
export const textOfALiteral = S.String.check(S.isStartsWith(letters.literal))
export const madeBelow = below(S.String).schema
function below(schema: S.String) { const own = schema; return { schema: own } }
