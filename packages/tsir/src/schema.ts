import { Schema } from "effect"

import { ACCEPTED_SCHEMA_VERSIONS, STRICT_PARSE_OPTIONS, assertAcceptedSchemaVersion, isAcceptedSchemaVersion, unsupportedVersionMessage } from "./version.ts"
import type { AcceptedSchemaVersion } from "./version.ts"
import { SCHEMA_VERSION, TSIR_0_3, TSIR_0_4, TSIR_0_5, TSIR_0_6, TSIR_0_7, TSIR_0_8, TSIR_0_9, TSIR_0_10, TSIR_0_11, TSIR_0_12, TSIR_0_13, TSIR_0_14, TSIR_0_16, TSIR_0_17, TSIR_0_18, TSIR_0_19, TSIR_0_20, TSIR_0_21, versionAtLeast } from "./version.ts"
import { builtinRef, builtinRow } from "./builtins/index.ts"
import { FORM_IDS, declResolver, deriveLibCallForm, formById } from "./builtins/forms.ts"
import type { FormId } from "./builtins/forms.ts"
import { openSharedTypes } from "./shared-types.ts"
import { walkExpr, walkStmts } from "./walk.ts"

export { SCHEMA_VERSION } from "./version.ts"

export type RelPath = string
export type TypeId = `t:${string}#${string}`
export type DeclId = `v:${string}#${string}`
export type LocalId = `l:${string}`
export type ExternalId = `x:${string}`
export type AssumptionId = `a:${string}`
export type LibModelId = `lib:${string}` | `pkg:${string}`

const declaredString = <A extends string>(is: (value: string) => boolean, title: string): Schema.Codec<A> =>
  Schema.declare<A>((value): value is A => typeof value === "string" && is(value), { title })

const isRelPath = (value: string): boolean =>
  value.length > 0 &&
  !value.startsWith("/") &&
  !value.includes("\\") &&
  !/^[A-Za-z]:/.test(value) &&
  !value.split("/").includes("..")

export const RelPath: Schema.Codec<RelPath> = declaredString(
  isRelPath,
  "repository-relative path",
)
const isPathId = (value: string, prefix: "t:" | "v:"): boolean => {
  if (!value.startsWith(prefix)) return false
  const separator = value.indexOf("#", prefix.length)
  if (separator < 0 || value.indexOf("#", separator + 1) >= 0) return false
  return isRelPath(value.slice(prefix.length, separator)) && value.slice(separator + 1).length > 0
}
export const TypeId: Schema.Codec<TypeId> = declaredString((value) => isPathId(value, "t:"), "TSIR type id")
export const DeclId: Schema.Codec<DeclId> = declaredString((value) => isPathId(value, "v:"), "TSIR value declaration id")
export const LocalId: Schema.Codec<LocalId> = declaredString((value) => /^l:.+$/.test(value), "TSIR local id")
export const ExternalId: Schema.Codec<ExternalId> = declaredString((value) => /^x:.+$/.test(value), "TSIR external id")
export const AssumptionId: Schema.Codec<AssumptionId> = declaredString((value) => /^a:.+$/.test(value), "TSIR assumption id")
export const LibModelId: Schema.Codec<LibModelId> = declaredString(
  (value) => /^(?:lib|pkg):[^/]+\/.+#[^#]+$/.test(value),
  "TSIR library model id",
)

const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
const JsonLiteral = Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, Schema.Null])
const Nullable = <S extends Schema.Constraint>(schema: S) => Schema.NullOr(schema)

export interface SourceSpan {
  readonly file: RelPath
  readonly start: number
  readonly end: number
  readonly line: number
  readonly column: number
}
export const SourceSpan: Schema.Codec<SourceSpan> = Schema.Struct({ file: RelPath, start: NonNegativeInt, end: NonNegativeInt, line: PositiveInt, column: PositiveInt })

export type Origin =
  | { readonly k: "local"; readonly module: RelPath; readonly name: string }
  | { readonly k: "package"; readonly pkg: string; readonly module: string; readonly export: string }
  | { readonly k: "lib"; readonly name: string }
export const Origin: Schema.Codec<Origin> = Schema.Union([
  Schema.Struct({ k: Schema.Literal("local"), module: RelPath, name: Schema.String }),
  Schema.Struct({ k: Schema.Literal("package"), pkg: Schema.String, module: Schema.String, export: Schema.String }),
  Schema.Struct({ k: Schema.Literal("lib"), name: Schema.String }),
])

export type TsirType =
  | { readonly k: "num" | "bigint" | "str" | "bool" | "undef" | "null" | "void" }
  | { readonly k: "lit"; readonly value: string | number | boolean }
  | { readonly k: "ref"; readonly decl: TypeId }
  | { readonly k: "array"; readonly elem: TsirType; readonly readonly: boolean }
  | { readonly k: "tuple"; readonly elems: ReadonlyArray<TsirType>; readonly readonly: boolean }
  | { readonly k: "option"; readonly some: TsirType; readonly none: "undef" | "null" | "both" }
  /** `plain: true` (tsir/0.14, T-P2-158): the value is a string-keyed plain object (`Record<string, V>`, an index signature
   * `{ [k: string]: V }`), not an ES `Map`; its entries are its own enumerable string keys. Absent: an ES `Map`. */
  | { readonly k: "map"; readonly key: TsirType; readonly value: TsirType; readonly plain?: true }
  | { readonly k: "set"; readonly elem: TsirType }
  | { readonly k: "fn"; readonly params: ReadonlyArray<TsirType>; readonly result: TsirType; readonly throws: TsirType | null; readonly rest?: true }
  | { readonly k: "lib"; readonly model: LibModelId; readonly args: ReadonlyArray<TsirType> }
  | { readonly k: "opaque"; readonly origin: Origin }
export const TsirType: Schema.Codec<TsirType> = Schema.suspend((): Schema.Codec<TsirType> => TsirTypeUnion)
const TsirTypeUnion: Schema.Codec<TsirType> = Schema.Union([
  ...(["num", "bigint", "str", "bool", "undef", "null", "void"] as const).map((k) => Schema.Struct({ k: Schema.Literal(k) })),
  Schema.Struct({ k: Schema.Literal("lit"), value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]) }),
  Schema.Struct({ k: Schema.Literal("ref"), decl: TypeId }),
  Schema.Struct({ k: Schema.Literal("array"), elem: TsirType, readonly: Schema.Boolean }),
  Schema.Struct({ k: Schema.Literal("tuple"), elems: Schema.Array(TsirType), readonly: Schema.Boolean }),
  Schema.Struct({ k: Schema.Literal("option"), some: TsirType, none: Schema.Literals(["undef", "null", "both"]) }),
  Schema.Struct({ k: Schema.Literal("map"), key: TsirType, value: TsirType, plain: Schema.optionalKey(Schema.Literal(true)) }),
  Schema.Struct({ k: Schema.Literal("set"), elem: TsirType }),
  Schema.Struct({ k: Schema.Literal("fn"), params: Schema.Array(TsirType), result: TsirType, throws: Nullable(TsirType), rest: Schema.optionalKey(Schema.Literal(true)) }),
  Schema.Struct({ k: Schema.Literal("lib"), model: LibModelId, args: Schema.Array(TsirType) }),
  Schema.Struct({ k: Schema.Literal("opaque"), origin: Origin }),
])

export interface EffectSummary { readonly throws: boolean; readonly mutatesParams: ReadonlyArray<LocalId>; readonly mutatesCaptures: boolean; readonly async: boolean; readonly libEffects: ReadonlyArray<LibModelId> }
export const EffectSummary: Schema.Codec<EffectSummary> = Schema.Struct({ throws: Schema.Boolean, mutatesParams: Schema.Array(LocalId), mutatesCaptures: Schema.Boolean, async: Schema.Boolean, libEffects: Schema.Array(LibModelId) })
export interface Assumption { readonly id: AssumptionId; readonly k: "cast" | "nonNull" | "any" | "tsIgnore" | "external" | "numberInput" | "realm" | "compilerOption" | "exact"; readonly span: SourceSpan; readonly note: string }
export const Assumption: Schema.Codec<Assumption> = Schema.Struct({ id: AssumptionId, k: Schema.Literals(["cast", "nonNull", "any", "tsIgnore", "external", "numberInput", "realm", "compilerOption", "exact"]), span: SourceSpan, note: Schema.String })
export interface Diagnostic { readonly code: `TSL-E${string}`; readonly category: "error" | "advisory"; readonly message: string; readonly span: SourceSpan; readonly hint?: string }
const DiagnosticCode = declaredString<`TSL-E${string}`>((value) => /^TSL-E\d{3}$/.test(value), "TSIR diagnostic code")
export const Diagnostic: Schema.Codec<Diagnostic> = Schema.Struct({ code: DiagnosticCode, category: Schema.Literals(["error", "advisory"]), message: Schema.String, span: SourceSpan, hint: Schema.optionalKey(Schema.String) })
export interface OwnershipFacts { readonly ownedLocals: ReadonlyArray<LocalId>; readonly borrowedLocals: ReadonlyArray<LocalId>; readonly escapingLocals: ReadonlyArray<LocalId> }
export const OwnershipFacts: Schema.Codec<OwnershipFacts> = Schema.Struct({ ownedLocals: Schema.Array(LocalId), borrowedLocals: Schema.Array(LocalId), escapingLocals: Schema.Array(LocalId) })
export interface TsirParam { readonly id: LocalId; readonly name: string; readonly type: TsirType; readonly rest?: true }
export const TsirParam: Schema.Codec<TsirParam> = Schema.Struct({ id: LocalId, name: Schema.String, type: TsirType, rest: Schema.optionalKey(Schema.Literal(true)) })

export type Place =
  | { readonly k: "local"; readonly local: LocalId }
  | { readonly k: "field"; readonly base: Place; readonly name: string }
  | { readonly k: "index"; readonly base: Place; readonly index: TsirExpr }
export const Place: Schema.Codec<Place> = Schema.suspend((): Schema.Codec<Place> => Schema.Union([
  Schema.Struct({ k: Schema.Literal("local"), local: LocalId }),
  Schema.Struct({ k: Schema.Literal("field"), base: Place, name: Schema.String }),
  Schema.Struct({ k: Schema.Literal("index"), base: Place, index: TsirExprNode }),
]))

interface ExprMeta { readonly type: TsirType; readonly span: SourceSpan }
/** The operators of a `rel` node (`tsir/0.13`, T-P6-20): `<`, `<=`, `>`, `>=`. */
export type RelOp = "lt" | "le" | "gt" | "ge"
export type NumOp = "add" | "sub" | "mul" | "div" | "mod" | "neg" | "lt" | "le" | "gt" | "ge" | "eq" | "ne" | "floorDiv"
export interface ExprField { readonly name: string; readonly value: TsirExpr }
/** One source of a `spreadMerge`, in JS evaluation order (CCR-EL-142): a group of explicit properties, a spread of a record value, or the spread of a conditional whose branches are themselves source lists (`...(c ? {} : { k })`). */
export type ObjectSource =
  | { readonly k: "props"; readonly fields: ReadonlyArray<ExprField> }
  | { readonly k: "spread"; readonly value: TsirExpr }
  | { readonly k: "when"; readonly test: TsirExpr; readonly then: ReadonlyArray<ObjectSource>; readonly else: ReadonlyArray<ObjectSource> }
export type ArrayItem = { readonly k: "item" | "spread"; readonly value: TsirExpr }
export type TsirExpr =
  | ({ readonly k: "lit"; readonly value: string | number | boolean | null | { readonly bigint: string } } & ExprMeta)
  | ({ readonly k: "libConst"; readonly model: LibModelId } & ExprMeta)
  | ({ readonly k: "var"; readonly ref: LocalId | DeclId } & ExprMeta)
  | ({ readonly k: "field"; readonly obj: TsirExpr; readonly name: string; readonly optionalChain: boolean } & ExprMeta)
  | ({ readonly k: "index"; readonly arr: TsirExpr; readonly index: TsirExpr } & ExprMeta)
  | ({ readonly k: "call"; readonly callee: DeclId | LocalId; readonly args: ReadonlyArray<TsirExpr> } & ExprMeta)
  | ({ readonly k: "libCall"; readonly model: LibModelId; readonly form: FormId | null; readonly receiver: TsirExpr | null; readonly args: ReadonlyArray<TsirExpr> } & ExprMeta)
  | ({ readonly k: "extCall"; readonly ext: ExternalId; readonly receiver?: TsirExpr; readonly args: ReadonlyArray<TsirExpr> } & ExprMeta)
  | ({ readonly k: "num"; readonly op: NumOp; readonly args: ReadonlyArray<TsirExpr> } & ExprMeta)
  | ({ readonly k: "strConcat"; readonly parts: ReadonlyArray<TsirExpr> } & ExprMeta)
  | ({ readonly k: "eq"; readonly strict: true; readonly negate: boolean; readonly l: TsirExpr; readonly r: TsirExpr } & ExprMeta)
  | ({ readonly k: "rel"; readonly op: RelOp; readonly l: TsirExpr; readonly r: TsirExpr } & ExprMeta)
  | ({ readonly k: "logic"; readonly op: "and" | "or" | "nullish"; readonly l: TsirExpr; readonly r: TsirExpr } & ExprMeta)
  | ({ readonly k: "not"; readonly arg: TsirExpr } & ExprMeta)
  | ({ readonly k: "cond"; readonly test: TsirExpr; readonly then: TsirExpr; readonly else: TsirExpr } & ExprMeta)
  | ({ readonly k: "object"; readonly decl: TypeId; readonly fields: ReadonlyArray<ExprField> } & ExprMeta)
  | ({ readonly k: "spreadUpdate"; readonly base: TsirExpr; readonly fields: ReadonlyArray<ExprField> } & ExprMeta)
  | ({ readonly k: "spreadMerge"; readonly sources: ReadonlyArray<ObjectSource> } & ExprMeta)
  | ({ readonly k: "array"; readonly items: ReadonlyArray<ArrayItem> } & ExprMeta)
  | ({ readonly k: "lambda"; readonly params: ReadonlyArray<TsirParam>; readonly body: ReadonlyArray<TsirStmt> | TsirExpr; readonly captures: ReadonlyArray<LocalId> } & ExprMeta)
  /** `instanceof` (`tsir/0.17`, T-P6-57): `x instanceof Date`, `value` the constructor's name, `"Date"` (the ES-lib one, by
   * origin): it holds exactly for a `Date` value, by realm assumption 7 (EL-COMP-007 §10). */
  | ({ readonly k: "typeTest"; readonly op: "typeof" | "isArray" | "tagEq" | "isUndef" | "isNull" | "instanceof"; readonly arg: TsirExpr; readonly value: string | null } & ExprMeta)
  | ({ readonly k: "assumeCast"; readonly arg: TsirExpr; readonly to: TsirType; readonly assumption: AssumptionId } & ExprMeta)
  | ({ readonly k: "yieldStar"; readonly arg: TsirExpr } & ExprMeta)

const FormIdSchema: Schema.Codec<FormId> = Schema.Literals(FORM_IDS)
const ExprMetaFields = { type: TsirType, span: SourceSpan } as const
const ExprField: Schema.Codec<ExprField> = Schema.Struct({ name: Schema.String, value: Schema.suspend(() => TsirExprNode) })
const ArrayItem: Schema.Codec<ArrayItem> = Schema.Union([
  Schema.Struct({ k: Schema.Literal("item"), value: Schema.suspend(() => TsirExprNode) }),
  Schema.Struct({ k: Schema.Literal("spread"), value: Schema.suspend(() => TsirExprNode) }),
])
const ObjectSource: Schema.Codec<ObjectSource> = Schema.suspend((): Schema.Codec<ObjectSource> => Schema.Union([
  Schema.Struct({ k: Schema.Literal("props"), fields: Schema.Array(ExprField) }),
  Schema.Struct({ k: Schema.Literal("spread"), value: TsirExprNode }),
  Schema.Struct({ k: Schema.Literal("when"), test: TsirExprNode, then: Schema.Array(ObjectSource), else: Schema.Array(ObjectSource) }),
]))
/** The structural expression codec, version-free: every container (statements, functions, modules, programs) embeds it,
 * and the document decoders apply the form rules of their version after the decode (`validateForms`). It is not exported;
 * the exported standalone codec is `TsirExpr` below, which applies the current version's form rules (T-BLT-26). */
const TsirExprNode: Schema.Codec<TsirExpr> = Schema.suspend((): Schema.Codec<TsirExpr> => TsirExprUnion)
const TsirExprUnion: Schema.Codec<TsirExpr> = Schema.Union([
  Schema.Struct({ k: Schema.Literal("lit"), value: Schema.Union([JsonLiteral, Schema.Struct({ bigint: Schema.String })]), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("libConst"), model: LibModelId, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("var"), ref: Schema.Union([LocalId, DeclId]), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("field"), obj: TsirExprNode, name: Schema.String, optionalChain: Schema.Boolean, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("index"), arr: TsirExprNode, index: TsirExprNode, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("call"), callee: Schema.Union([DeclId, LocalId]), args: Schema.Array(TsirExprNode), ...ExprMetaFields }),
  // The TS member `form` is required; the Schema key stays optional (hence the cast closing this union) because a `tsir/0.2`-or-older document has no `form` key:
  // `validateForms` (run by every decode) sets it, so a decoded tree always carries it (EL-COMP-005 §8.2).
  Schema.Struct({ k: Schema.Literal("libCall"), model: LibModelId, form: Schema.optionalKey(Schema.NullOr(FormIdSchema)), receiver: Nullable(TsirExprNode), args: Schema.Array(TsirExprNode), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("extCall"), ext: ExternalId, receiver: Schema.optionalKey(TsirExprNode), args: Schema.Array(TsirExprNode), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("num"), op: Schema.Literals(["add", "sub", "mul", "div", "mod", "neg", "lt", "le", "gt", "ge", "eq", "ne", "floorDiv"]), args: Schema.Array(TsirExprNode), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("strConcat"), parts: Schema.Array(TsirExprNode), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("eq"), strict: Schema.Literal(true), negate: Schema.Boolean, l: TsirExprNode, r: TsirExprNode, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("rel"), op: Schema.Literals(["lt", "le", "gt", "ge"]), l: TsirExprNode, r: TsirExprNode, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("logic"), op: Schema.Literals(["and", "or", "nullish"]), l: TsirExprNode, r: TsirExprNode, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("not"), arg: TsirExprNode, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("cond"), test: TsirExprNode, then: TsirExprNode, else: TsirExprNode, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("object"), decl: TypeId, fields: Schema.Array(ExprField), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("spreadUpdate"), base: TsirExprNode, fields: Schema.Array(ExprField), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("spreadMerge"), sources: Schema.Array(ObjectSource), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("array"), items: Schema.Array(ArrayItem), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("lambda"), params: Schema.Array(TsirParam), body: Schema.Union([Schema.Array(Schema.suspend((): Schema.Codec<TsirStmt> => TsirStmt)), TsirExprNode]), captures: Schema.Array(LocalId), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("typeTest"), op: Schema.Literals(["typeof", "isArray", "tagEq", "isUndef", "isNull", "instanceof"]), arg: TsirExprNode, value: Nullable(Schema.String), ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("assumeCast"), arg: TsirExprNode, to: TsirType, assumption: AssumptionId, ...ExprMetaFields }),
  Schema.Struct({ k: Schema.Literal("yieldStar"), arg: TsirExprNode, ...ExprMetaFields }),
]) as unknown as Schema.Codec<TsirExpr>

export type CaseMatch = { readonly k: "literal"; readonly values: ReadonlyArray<string | number | boolean | null> }
const CaseMatch: Schema.Codec<CaseMatch> = Schema.Struct({ k: Schema.Literal("literal"), values: Schema.Array(JsonLiteral) })
export interface SwitchCase { readonly match: CaseMatch; readonly body: ReadonlyArray<TsirStmt>; readonly fallsThrough: false }
const SwitchCase: Schema.Codec<SwitchCase> = Schema.Struct({ match: CaseMatch, body: Schema.Array(Schema.suspend(() => TsirStmt)), fallsThrough: Schema.Literal(false) })
export type TsirStmt =
  | { readonly k: "let"; readonly id: LocalId; readonly name: string; readonly type: TsirType; readonly mutable: boolean; readonly init: TsirExpr | null }
  | { readonly k: "assign"; readonly target: Place; readonly value: TsirExpr }
  | { readonly k: "expr"; readonly expr: TsirExpr }
  | { readonly k: "if"; readonly cond: TsirExpr; readonly then: ReadonlyArray<TsirStmt>; readonly else: ReadonlyArray<TsirStmt> }
  | { readonly k: "switch"; readonly scrutinee: TsirExpr; readonly cases: ReadonlyArray<SwitchCase>; readonly default: ReadonlyArray<TsirStmt> | null }
  | { readonly k: "forOf"; readonly binding: LocalId; readonly iterable: TsirExpr; readonly body: ReadonlyArray<TsirStmt>; readonly label: string | null }
  | { readonly k: "loop"; readonly kind: "while" | "doWhile" | "for"; readonly init: ReadonlyArray<TsirStmt>; readonly cond: TsirExpr | null; readonly update: ReadonlyArray<TsirStmt>; readonly body: ReadonlyArray<TsirStmt>; readonly label: string | null }
  | { readonly k: "break" | "continue"; readonly label: string | null }
  | { readonly k: "return"; readonly value: TsirExpr | null }
  | { readonly k: "throw"; readonly value: TsirExpr }
  | { readonly k: "try"; readonly body: ReadonlyArray<TsirStmt>; readonly catchBinding: LocalId | null; readonly handler: ReadonlyArray<TsirStmt> | null; readonly finalizer: ReadonlyArray<TsirStmt> | null }
  | { readonly k: "genBlock"; readonly lib: LibModelId; readonly body: ReadonlyArray<TsirStmt> }
export const TsirStmt: Schema.Codec<TsirStmt> = Schema.suspend((): Schema.Codec<TsirStmt> => Schema.Union([
  Schema.Struct({ k: Schema.Literal("let"), id: LocalId, name: Schema.String, type: TsirType, mutable: Schema.Boolean, init: Nullable(TsirExprNode) }),
  Schema.Struct({ k: Schema.Literal("assign"), target: Place, value: TsirExprNode }),
  Schema.Struct({ k: Schema.Literal("expr"), expr: TsirExprNode }),
  Schema.Struct({ k: Schema.Literal("if"), cond: TsirExprNode, then: Schema.Array(TsirStmt), else: Schema.Array(TsirStmt) }),
  Schema.Struct({ k: Schema.Literal("switch"), scrutinee: TsirExprNode, cases: Schema.Array(SwitchCase), default: Nullable(Schema.Array(TsirStmt)) }),
  Schema.Struct({ k: Schema.Literal("forOf"), binding: LocalId, iterable: TsirExprNode, body: Schema.Array(TsirStmt), label: Nullable(Schema.String) }),
  Schema.Struct({ k: Schema.Literal("loop"), kind: Schema.Literals(["while", "doWhile", "for"]), init: Schema.Array(TsirStmt), cond: Nullable(TsirExprNode), update: Schema.Array(TsirStmt), body: Schema.Array(TsirStmt), label: Nullable(Schema.String) }),
  Schema.Struct({ k: Schema.Literal("break"), label: Nullable(Schema.String) }), Schema.Struct({ k: Schema.Literal("continue"), label: Nullable(Schema.String) }),
  Schema.Struct({ k: Schema.Literal("return"), value: Nullable(TsirExprNode) }), Schema.Struct({ k: Schema.Literal("throw"), value: TsirExprNode }),
  Schema.Struct({ k: Schema.Literal("try"), body: Schema.Array(TsirStmt), catchBinding: Nullable(LocalId), handler: Nullable(Schema.Array(TsirStmt)), finalizer: Nullable(Schema.Array(TsirStmt)) }),
  Schema.Struct({ k: Schema.Literal("genBlock"), lib: LibModelId, body: Schema.Array(TsirStmt) }),
]))

/** A record field. `admitsUndefined: true` (`tsir/0.19`, T-P6-277), on an optional field only: the key may be there with the
 * value `undefined` (`k?: T | undefined`, and `k?: T` with `exactOptionalPropertyTypes` off). Absent: a key that is there
 * holds a `T`. `type` is `T` either way, and the model has one absent value for both: the marker says which values
 * TypeScript lets a caller pass, so it is no part of a type's identity in Lean. */
export interface TsirField { readonly name: string; readonly type: TsirType; readonly optional: boolean; readonly admitsUndefined?: true }
const TsirField: Schema.Codec<TsirField> = Schema.Struct({ name: Schema.String, type: TsirType, optional: Schema.Boolean, admitsUndefined: Schema.optionalKey(Schema.Literal(true)) })
/** A variant's tag: the literal every value of the variant holds in the union's `tagField` (T-P6-14). A string, or
 * (`tsir/0.8`) a boolean; the tags of one union are pairwise distinct and all of one kind ({@link validateUnionTags}). */
export type TsirTag = string | boolean
export interface TsirVariant { readonly tag: TsirTag; readonly record: TypeId }
/** A variant's NAME: its tag as a string (`"true"` for the boolean tag `true`). It names the variant's tsl-value/0
 * `{variant}` (EL-COMP-009 §1) and its Lean constructor; one union's tags are of one kind, so its names are distinct. */
export const variantName = (tag: TsirTag): string => String(tag)
const TsirVariant: Schema.Codec<TsirVariant> = Schema.Struct({ tag: Schema.Union([Schema.String, Schema.Boolean]), record: TypeId })
/** `tsir/0.20` (T-P6-279): a property that every value of an object type has with this one string or boolean, and that the record of the type
 * leaves out. A consumer that builds, reads, compares or writes a value of the record takes each from here. */
export interface TsirConstantField { readonly name: string; readonly value: TsirTag }
const TsirConstantField: Schema.Codec<TsirConstantField> = Schema.Struct({ name: Schema.String, value: Schema.Union([Schema.String, Schema.Boolean]) })
/** `tsir/0.10` (T-P0-27): where a type declaration comes from in its module's source, UTF-16 offsets as for every TSIR
 * span: the top-level statement of a named type (an interface, alias, enum or class), and for a type the type mapper
 * synthesizes (an inline object type, a string-literal union, a variant record, a generic instantiation) the earliest
 * node in source order at which the mapper maps a type to it, registering it or re-using it. Its file is the declaring
 * module's. Optional in
 * the codec, so a document of an older spelling and a hand-built declaration still read; the front end writes it on
 * every declaration it emits (EL-COMP-005 §2). A source location only: two declarations that differ in their spans
 * alone mean the same type. */
interface TypeDeclSpan { readonly span?: SourceSpan }
export type TsirTypeDecl = TypeDeclSpan & (
  /** `noConstruction` (`tsir/0.21`, T-P6-659), on the record of a class: `new C` runs no code that gives a field a value, since neither the class nor
   * a class that it extends has a constructor or an initialiser. Absent: not known. See {@link validateNoConstruction}. */
  | { readonly k: "record"; readonly id: TypeId; readonly name: string; readonly fields: ReadonlyArray<TsirField>; readonly exact: boolean; readonly constants?: ReadonlyArray<TsirConstantField>; readonly noConstruction?: true }
  | { readonly k: "union"; readonly id: TypeId; readonly name: string; readonly tagField: string; readonly variants: ReadonlyArray<TsirVariant> }
  | { readonly k: "enum"; readonly id: TypeId; readonly name: string; readonly members: ReadonlyArray<string> }
  /** `tsir/0.7` (T-P6-08): a union of primitive members discriminated by `typeof` (`string | number`). Each member is a
   * type with one fixed `typeof` tag among `string`, `number`, `bigint`, `boolean` (`str`, `num`, `bigint`, `bool`, a
   * literal of one of them, or a `ref` to a string `enum`); the tags are pairwise distinct, there are at least two, and
   * the members are in tag order (`string`, `number`, `bigint`, `boolean`): see {@link typeofTagOfMember}.
   * `tsir/0.16` (T-P6-22): a member may also be an array of strings, of tag `object` (`string | string[]`), last in
   * tag order; at most one, since the tags are distinct.
   * `tsir/0.17` (T-P6-57): the member of tag `object` may instead be the ES-lib `Date` (`string | Date`).
   * `tsir/0.18` (T-P6-108): one member may be a record (`string | Options`, `string | Date | Options`, `Date | Options`),
   * last: see {@link memberKindOf}. */
  | { readonly k: "typeofUnion"; readonly id: TypeId; readonly name: string; readonly members: ReadonlyArray<TsirType> }
  | { readonly k: "alias"; readonly id: TypeId; readonly name: string; readonly target: TsirType }
)
const declSpan = { span: Schema.optionalKey(SourceSpan) } as const
export const TsirTypeDecl: Schema.Codec<TsirTypeDecl> = Schema.Union([
  Schema.Struct({ k: Schema.Literal("record"), id: TypeId, name: Schema.String, fields: Schema.Array(TsirField), exact: Schema.Boolean, constants: Schema.optionalKey(Schema.Array(TsirConstantField)), noConstruction: Schema.optionalKey(Schema.Literal(true)), ...declSpan }),
  Schema.Struct({ k: Schema.Literal("union"), id: TypeId, name: Schema.String, tagField: Schema.String, variants: Schema.Array(TsirVariant), ...declSpan }),
  Schema.Struct({ k: Schema.Literal("enum"), id: TypeId, name: Schema.String, members: Schema.Array(Schema.String), ...declSpan }),
  Schema.Struct({ k: Schema.Literal("typeofUnion"), id: TypeId, name: Schema.String, members: Schema.Array(TsirType), ...declSpan }),
  Schema.Struct({ k: Schema.Literal("alias"), id: TypeId, name: Schema.String, target: TsirType, ...declSpan }),
])
export interface TsirSpecs { readonly requires: ReadonlyArray<TsirExpr>; readonly ensures: ReadonlyArray<TsirExpr> }
const TsirSpecs: Schema.Codec<TsirSpecs> = Schema.Struct({ requires: Schema.Array(TsirExprNode), ensures: Schema.Array(TsirExprNode) })
/** `tsir/0.11` (T-P4-17): the generic declaration a monomorphized instance (`<name>__<key>`, EL-COMP-005 §2) comes from.
 * `name` is the generic's own source name, never derived from the instance's (a plain function may be called `a__b`);
 * `default: true` when the module exports the generic as its default export (`export default function f<T>`), so the
 * module's export of it is `default`, not `name` (absent otherwise, never `false`). Present only on an instance. The
 * instance's `exported` is its generic statement's (ownership reads `exported` as "unknown callers", EL-COMP-007). */
export interface TsirInstanceOf { readonly name: string; readonly default?: true }
const TsirInstanceOf: Schema.Codec<TsirInstanceOf> = Schema.Struct({ name: Schema.String, default: Schema.optionalKey(Schema.Literal(true)) })
/* `tsir/0.12` (T-P4-18, CCR-EL-300): `TsirFunction.defaultExport: true` on a plain (non-instance) function the module
 * exports as its default export (`export default function f(..)`): the module's export of it is `default`, not `name`
 * (absent otherwise, never `false`). An instance carries the same fact as `instanceOf.default` (its generic is the
 * declaration), never `defaultExport`. `exported` is unchanged (`true`): ownership reads it as "unknown callers". */
export interface TsirFunction { readonly id: DeclId; readonly name: string; readonly exported: boolean; readonly typeParams: readonly []; readonly params: ReadonlyArray<TsirParam>; readonly result: TsirType; readonly throws: TsirType | null; readonly effects: EffectSummary; readonly ownership: OwnershipFacts | null; readonly body: ReadonlyArray<TsirStmt>; readonly span: SourceSpan; readonly specs: TsirSpecs | null; readonly hoisted?: true; readonly instanceOf?: TsirInstanceOf; readonly defaultExport?: true }
export const TsirFunction: Schema.Codec<TsirFunction> = Schema.Struct({ id: DeclId, name: Schema.String, exported: Schema.Boolean, typeParams: Schema.Tuple([]), params: Schema.Array(TsirParam), result: TsirType, throws: Nullable(TsirType), effects: EffectSummary, ownership: Nullable(OwnershipFacts), body: Schema.Array(TsirStmt), span: SourceSpan, specs: Nullable(TsirSpecs), hoisted: Schema.optionalKey(Schema.Literal(true)), instanceOf: Schema.optionalKey(TsirInstanceOf), defaultExport: Schema.optionalKey(Schema.Literal(true)) })

/** The name of the module export a caller outside the module calls a function by (Node, in DRT and the oracle tests,
 * EL-COMP-009 §8): an instance's generic's export (`default` for a default-exported generic, else the generic's name;
 * type arguments are erased at run time, so the generic called with the instance's arguments IS the instance), else
 * `default` for a plain function the module exports as its default export (`defaultExport`, `tsir/0.12`, T-P4-18), else
 * the function's own name. A member `C.m` of a class that is the default export is `default.m` (T-P6-643): the module may export another class as
 * `C`. Meaningful only for an `exported` function. */
export function exportNameOf(fn: Pick<TsirFunction, "name" | "instanceOf" | "defaultExport">): string {
  if (fn.instanceOf !== undefined) return fn.instanceOf.default === true ? "default" : fn.instanceOf.name
  return fn.defaultExport === true ? `default${fn.name.includes(".") ? fn.name.slice(fn.name.indexOf(".")) : ""}` : fn.name
}
export interface TsirConst { readonly id: DeclId; readonly name: string; readonly exported: boolean; readonly type: TsirType; readonly value: TsirExpr; readonly span: SourceSpan }
export const TsirConst: Schema.Codec<TsirConst> = Schema.Struct({ id: DeclId, name: Schema.String, exported: Schema.Boolean, type: TsirType, value: TsirExprNode, span: SourceSpan })
/** An argument place an external's contract names (`tsir/0.9`, T-P3-17, EL-COMP-007 §9): `"receiver"`, the value a member
 * call is called on (`extCall.receiver`), or the zero-based index of a positional argument (`extCall.args[i]`; a rest list
 * is one argument, §2). */
export type ExternalPlace = "receiver" | number
const ExternalPlace: Schema.Codec<ExternalPlace> = Schema.Union([Schema.Literal("receiver"), NonNegativeInt])
/** What an external may do with the values a call hands it (`tsir/0.9`, T-P3-17, EL-COMP-007 §9 R-External): `modifies`,
 * the places whose value it may write during the call; `captures`, the places whose value it may retain beyond the call.
 * A place in neither list is only read. Each list is in place order (`"receiver"` first, then ascending indices), without
 * repeats ({@link externalContractProblem}), so a contract has one spelling. Absent on an external means UNCONTRACTED: every
 * place may be written and retained. */
export interface ExternalContract { readonly modifies: ReadonlyArray<ExternalPlace>; readonly captures: ReadonlyArray<ExternalPlace> }
export const ExternalContract: Schema.Codec<ExternalContract> = Schema.Struct({ modifies: Schema.Array(ExternalPlace), captures: Schema.Array(ExternalPlace) })
export interface TsirExternal { readonly id: ExternalId; readonly origin: Origin; readonly params: ReadonlyArray<TsirType>; readonly result: TsirType; readonly throws: TsirType | null; readonly contract?: ExternalContract }
export const TsirExternal: Schema.Codec<TsirExternal> = Schema.Struct({ id: ExternalId, origin: Origin, params: Schema.Array(TsirType), result: TsirType, throws: Nullable(TsirType), contract: Schema.optionalKey(ExternalContract) })
export interface TsirModule { readonly path: RelPath; readonly types: ReadonlyArray<TsirTypeDecl>; readonly functions: ReadonlyArray<TsirFunction>; readonly constants: ReadonlyArray<TsirConst>; readonly externals: ReadonlyArray<TsirExternal>; readonly assumptions: ReadonlyArray<Assumption> }
export const TsirModule: Schema.Codec<TsirModule> = Schema.Struct({ path: RelPath, types: Schema.Array(TsirTypeDecl), functions: Schema.Array(TsirFunction), constants: Schema.Array(TsirConst), externals: Schema.Array(TsirExternal), assumptions: Schema.Array(Assumption) })
export type CompilerOptionValue = string | number | boolean | null
export interface ProjectInfo { readonly tsconfig: RelPath; readonly compilerOptions: Readonly<Record<string, CompilerOptionValue>>; readonly typescriptVersion: string }
const CompilerOptionValue = Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, Schema.Null])
export const ProjectInfo: Schema.Codec<ProjectInfo> = Schema.Struct({ tsconfig: RelPath, compilerOptions: Schema.Record(Schema.String, CompilerOptionValue), typescriptVersion: Schema.String })
export interface TsirProgram { readonly schemaVersion: AcceptedSchemaVersion; readonly project: ProjectInfo; readonly dependencies: Readonly<Record<string, string>>; readonly modules: ReadonlyArray<TsirModule>; readonly diagnostics: ReadonlyArray<Diagnostic>; readonly contentHash: string }
const Sha256 = declaredString((value) => /^[0-9a-f]{64}$/.test(value), "lowercase SHA-256 digest")
export const TsirProgram: Schema.Codec<TsirProgram> = Schema.Struct({ schemaVersion: Schema.Literals(ACCEPTED_SCHEMA_VERSIONS), project: ProjectInfo, dependencies: Schema.Record(Schema.String, Schema.String), modules: Schema.Array(TsirModule), diagnostics: Schema.Array(Diagnostic), contentHash: Sha256 })
const decodeProgramStrict = Schema.decodeUnknownSync(TsirProgram, STRICT_PARSE_OPTIONS)
const decodeModuleStrict = Schema.decodeUnknownSync(TsirModule, STRICT_PARSE_OPTIONS)

type LibCallNode = Extract<TsirExpr, { readonly k: "libCall" }>

const libCallError = (call: LibCallNode, why: string): Error =>
  new Error(`ts-lean/tsir: libCall ${call.model} at ${call.span.file}:${call.span.line}: ${why}`)

/** The form rules of EL-COMP-005 §6/§8.2 (D-03 §6, T-BLT-06), applied to one `libCall` of a document of `version`.
 * `tsir/0.3`: `form` is required, an ES model's form belongs to its catalogue row with the argument count inside
 * the form's bounds, every other model's is `null`. Older versions never carry the key; each ES call's form is
 * derived by `selectForm` over its TSIR types (no checker facts) and SET on the node, so a decoded document of
 * any accepted version satisfies the 0.3 contract; a call no form accepts fails the decode. */
function validateLibCall(call: LibCallNode, version: AcceptedSchemaVersion, types: () => ReturnType<typeof declResolver>): void {
  const ref = builtinRef(call.model)
  const mutable = call as { form?: FormId | null }
  if (versionAtLeast(version, TSIR_0_3)) {
    if (call.form === undefined) throw libCallError(call, `${version} requires \`form\` on every libCall (a FormId for an ES model, null otherwise)`)
    if (ref === undefined) {
      if (call.form !== null) throw libCallError(call, `a non-ES model has no call form, got ${JSON.stringify(call.form)}`)
      return
    }
    if (call.form === null) throw libCallError(call, "an ES model needs a call form of its catalogue row, got null")
    const forms = builtinRow(ref).forms.map((f) => f.id)
    if (!forms.includes(call.form)) throw libCallError(call, `form ${JSON.stringify(call.form)} does not belong to the row (forms: ${forms.length === 0 ? "none" : forms.join(", ")})`)
    const { min, max } = formById(call.form).args
    if (call.args.length < min || call.args.length > max) {
      throw libCallError(call, `form ${call.form} takes ${min === max ? min : `${min}-${max === Infinity ? "any number of" : max}`} argument(s), got ${call.args.length}`)
    }
    return
  }
  if (call.form !== undefined) throw libCallError(call, `a ${version} document does not carry libCall.form`)
  if (ref === undefined) {
    mutable.form = null
    return
  }
  const derived = deriveLibCallForm(call, types())
  if (derived === undefined || derived.k !== "form") {
    throw libCallError(call, `no call form accepts this call (${derived === undefined ? "no row" : derived.reason}); a ${version} document read under tsir/0.3 derives each ES form with selectForm`)
  }
  mutable.form = derived.form.id
}

/** Every expression node of a module (functions, constants, specs), nested ones included, in document order. */
function forEachExprNode(module: TsirModule, visit: (node: TsirExpr) => void): void {
  for (const fn of module.functions) {
    walkStmts(fn.body, { expr: visit })
    for (const e of [...(fn.specs?.requires ?? []), ...(fn.specs?.ensures ?? [])]) walkExpr(e, { expr: visit })
  }
  for (const constant of module.constants) walkExpr(constant.value, { expr: visit })
}

/** Every `libCall` of a module (functions, constants, specs), in document order. */
function forEachLibCall(module: TsirModule, visit: (call: LibCallNode) => void): void {
  forEachExprNode(module, (node) => { if (node.k === "libCall") visit(node) })
}

/** `tsir/0.4` adds the assumption kind `exact` (T-P3-13): an older document never carries it (its producer
 * recorded a declared exact boundary as a `cast`), so a document declaring `tsir/0.3` or older that has one is
 * refused rather than read with a kind its spelling does not have. */
function validateAssumptions(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  if (versionAtLeast(version, TSIR_0_4)) return
  for (const module of modules) {
    const bad = module.assumptions.find((a) => a.k === "exact")
    if (bad !== undefined) {
      throw new Error(`ts-lean/tsir: assumption ${bad.id} in ${module.path}: a ${version} document does not carry the assumption kind \`exact\` (tsir/0.4)`)
    }
  }
}

/** `tsir/0.5` adds `TsirFunction.hoisted` (T-OUT-16): an older document never carries it (its producer did not tell a
 * `function` declaration from an arrow `const`), so a document declaring `tsir/0.4` or older that has one is refused
 * rather than read with a fact its spelling does not have. The schema admits only `true` (absent = not hoisted), so
 * `hoisted: false` fails the decode in every version. */
function validateHoisted(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  if (versionAtLeast(version, TSIR_0_5)) return
  for (const module of modules) {
    const bad = module.functions.find((fn) => fn.hoisted !== undefined)
    if (bad !== undefined) {
      throw new Error(`ts-lean/tsir: function ${bad.id} in ${module.path}: a ${version} document does not carry \`hoisted\` (tsir/0.5)`)
    }
  }
}

/** `tsir/0.11` adds the instance link (T-P4-17, CCR-EL-297): a document declaring `tsir/0.10` or older that carries one is
 * refused, and in every version the link is well formed: the generic's name is an identifier, and the instance's own
 * name is that name, `__`, and a non-empty key (the front's instance naming, `mono.ts`; checked, never used to derive
 * the generic's name). */
function validateInstanceOf(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    for (const fn of module.functions) {
      if (fn.instanceOf === undefined) continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: function ${fn.id} in ${module.path}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_11)) fail(`a ${version} document does not carry \`instanceOf\` (tsir/0.11)`)
      const generic = fn.instanceOf.name
      if (!/^[A-Za-z_$][\w$]*$/.test(generic)) fail(`its generic's name ${JSON.stringify(generic)} is not an identifier`)
      if (!(fn.name.startsWith(`${generic}__`) && fn.name.length > generic.length + 2)) fail(`it is not named as an instance of \`${generic}\` (\`${generic}__<key>\`)`)
    }
  }
}

/** `tsir/0.12` adds the default-export mark of a plain function (T-P4-18, CCR-EL-300): a document declaring `tsir/0.11` or
 * older that carries one is refused, and in every version the mark sits only on an `exported` function (a default export
 * is an export) that is not an instance (an instance's mark is `instanceOf.default`). */
function validateDefaultExport(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    for (const fn of module.functions) {
      if (fn.defaultExport === undefined) continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: function ${fn.id} in ${module.path}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_12)) fail(`a ${version} document does not carry \`defaultExport\` (tsir/0.12)`)
      if (!fn.exported) fail("`defaultExport` on a function that is not `exported`")
      if (fn.instanceOf !== undefined) fail("`defaultExport` on an instance (its generic's default export is `instanceOf.default`)")
    }
  }
}

/** Whether a TSIR type is a number (`num` or a numeric literal): the operand type of the `num` comparisons. */
const isNumericOperand = (type: TsirType): boolean => type.k === "num" || (type.k === "lit" && typeof type.value === "number")

/** `tsir/0.13` adds the relational comparison node `rel` (T-P6-20, CCR-EL-306): a document declaring `tsir/0.12` or older
 * that carries one is refused, and in every version a `rel` whose operands are both numbers is malformed (two numbers
 * compare with the `num` operations `lt`, `le`, `gt`, `ge`, one spelling per comparison). */
function validateRel(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    forEachExprNode(module, (node) => {
      if (node.k !== "rel") return
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: the \`rel\` comparison at ${node.span.file}:${node.span.line}:${node.span.column}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_13)) fail(`a ${version} document does not carry the \`rel\` node (tsir/0.13)`)
      if (isNumericOperand(node.l.type) && isNumericOperand(node.r.type)) fail("both operands are numbers (two numbers compare with the `num` operation of the same name)")
    })
  }
}

/** `tsir/0.14` adds the plain-object marker of a `map` type (T-P2-158, CCR-EL-328): `plain: true` on a `map` whose value is
 * a string-keyed plain object (`Record<string, V>`, `{ [k: string]: V }`), absent on an ES `Map`. A document declaring
 * `tsir/0.13` or older that carries the key is refused, and in every version a plain object's key is a string (`str` or a
 * string literal): its own keys are property names. A generic JSON scan of the decoded value, like {@link forEachRestSite}:
 * types sit in declarations, signatures, expression types and statement types alike. */
function validatePlainMaps(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  const current = versionAtLeast(version, TSIR_0_14)
  for (const module of modules) {
    const visit = (json: unknown): void => {
      if (Array.isArray(json)) {
        for (const item of json) visit(item)
        return
      }
      if (json === null || typeof json !== "object") return
      const record = json as Record<string, unknown>
      if (record["k"] === "map" && record["plain"] !== undefined) {
        const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: ${why}`) }
        if (!current) fail(`a ${version} document does not carry the plain-object marker on a \`map\` type (tsir/0.14)`)
        const key = record["key"] as { readonly k?: unknown; readonly value?: unknown }
        if (key.k !== "str" && !(key.k === "lit" && typeof key.value === "string")) fail("a plain-object `map` type (`plain: true`) has a string key (`str` or a string literal)")
      }
      for (const child of Object.values(record)) visit(child)
    }
    visit(module)
  }
}

/** `tsir/0.19` adds the marker of an optional field whose present value may be `undefined` (T-P6-277, CCR-EL-406). A document
 * declaring `tsir/0.18` or older that carries the key is refused, and in every version a required field does not carry it:
 * its own type says whether it admits `undefined`. */
function validateAdmitsUndefined(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  const current = versionAtLeast(version, TSIR_0_19)
  for (const module of modules) {
    for (const decl of module.types) {
      if (decl.k !== "record") continue
      for (const field of decl.fields) {
        if (field.admitsUndefined === undefined) continue
        const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: field ${field.name} of ${decl.id}: ${why}`) }
        if (!current) fail(`a ${version} document does not carry the marker \`admitsUndefined\` (tsir/0.19)`)
        if (!field.optional) fail("the marker `admitsUndefined` is of an optional field only")
      }
    }
  }
}

/** `tsir/0.20` adds the constants of a record (T-P6-279, CCR-EL-425). A document declaring `tsir/0.19` or older that carries the key is
 * refused. In every version the list says one thing in one way: it is not empty, its names ascend (so none is there twice), none is a field
 * of the record too, and the union that has the record as a variant gives its `tagField` the same value. */
function validateConstants(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  const current = versionAtLeast(version, TSIR_0_20)
  for (const module of modules) {
    const constants = new Map<string, ReadonlyArray<TsirConstantField>>()
    for (const decl of module.types) {
      if (decl.k !== "record" || decl.constants === undefined) continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: the constants of ${decl.id}: ${why}`) }
      if (!current) fail(`a ${version} document does not carry \`constants\` (tsir/0.20)`)
      if (decl.constants.length === 0) fail("a record without one has no `constants`")
      const fields = new Set(decl.fields.map((field) => field.name))
      for (const [index, { name }] of decl.constants.entries()) {
        if (index > 0 && decl.constants[index - 1]!.name >= name) fail(`${JSON.stringify(name)} is there twice, or is not in the order of the names`)
        if (fields.has(name)) fail(`${JSON.stringify(name)} is a field of the record`)
      }
      constants.set(decl.id, decl.constants)
    }
    for (const decl of module.types) {
      if (decl.k !== "union") continue
      for (const { record, tag } of decl.variants) {
        const own = constants.get(record)?.find((constant) => constant.name === decl.tagField)
        if (own !== undefined && own.value !== tag) throw new Error(`ts-lean/tsir: ${module.path}: ${decl.id}: the variant ${JSON.stringify(tag)} is the record ${record}, whose constant ${JSON.stringify(own.name)} is ${JSON.stringify(own.value)}`)
      }
    }
  }
}

/** `tsir/0.21` adds the mark of a class that `new` gives no values (T-P6-659, CCR-EL-648). A document declaring `tsir/0.20` or older that carries the
 * key is refused. In every version it contradicts nothing: the record has a field, and its module has no function `C.constructor` of it. */
function validateNoConstruction(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  const current = versionAtLeast(version, TSIR_0_21)
  for (const module of modules) {
    const marked = module.types.filter((decl) => decl.k === "record" && decl.noConstruction === true) as readonly Extract<TsirTypeDecl, { readonly k: "record" }>[]
    if (marked.length === 0) continue
    const functions = new Set<string>(module.functions.map((fn) => fn.id))
    for (const { id, fields, constants } of marked) {
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: \`noConstruction\` of ${id}: ${why}`) }
      if (!current) fail(`a ${version} document does not carry it (tsir/0.21)`)
      if (fields.length === 0) fail("the record has no field that could get a value")
      if (constants !== undefined) fail("the record has constants, which are not among the fields that a reader fills")
      const maker = `${id.replace(/^t:/, "v:")}.constructor`
      if (functions.has(maker)) fail(`the module has the constructor ${maker}`)
    }
  }
}

/** Every object of a decoded tree that can carry a rest flag: a `fn` type, and a function's or lambda's parameter list
 * (the nodes with `params`). It is a generic JSON scan of the decoded value, not a structural TSIR walk: it visits every value,
 * and types sit in declarations, signatures, expression types, lambda parameters and statement types alike. No other TSIR
 * node has a `rest` key. */
function forEachRestSite(json: unknown, visit: (site: { readonly kind: "fn" | "params"; readonly node: Record<string, unknown> }) => void): void {
  if (Array.isArray(json)) {
    for (const item of json) forEachRestSite(item, visit)
    return
  }
  if (json === null || typeof json !== "object") return
  const record = json as Record<string, unknown>
  if (record["k"] === "fn") visit({ kind: "fn", node: record })
  else if (Array.isArray(record["params"]) && typeof record["id"] === "string" && record["id"].startsWith("v:")) visit({ kind: "params", node: record })
  else if (record["k"] === "lambda") visit({ kind: "params", node: record })
  for (const child of Object.values(json)) forEachRestSite(child, visit)
}

/** `tsir/0.6` adds the rest flag (T-CHK-25, CCR-EL-239): `rest: true` on the LAST parameter of a function or lambda, and on a
 * `fn` type whose last parameter type is the rest list. The list is one `array` (a rest parameter is an ordinary list
 * parameter; a call packs its trailing arguments into one list), the flag on any other parameter or on a type with no
 * parameter is a malformed document in every version, and a `tsir/0.5` or older document that carries the key at all is
 * refused rather than read with a fact its spelling does not have (an absent key means `false`). */
function validateRest(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  const current = versionAtLeast(version, TSIR_0_6)
  for (const module of modules) {
    const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: ${why}`) }
    forEachRestSite(module, ({ kind, node }) => {
      if (kind === "fn") {
        if (node["rest"] === undefined) return
        if (!current) fail(`a ${version} document does not carry the rest flag on a function type (tsir/0.6)`)
        const params = node["params"] as ReadonlyArray<{ readonly k?: unknown }>
        if (params.length === 0 || params[params.length - 1]!.k !== "array") fail("a function type with the rest flag must end in an array parameter (the rest list)")
        return
      }
      const params = node["params"] as ReadonlyArray<Record<string, unknown>>
      params.forEach((param, index) => {
        if (param["rest"] === undefined) return
        if (!current) fail(`a ${version} document does not carry the rest flag on parameter ${String(param["id"])} (tsir/0.6)`)
        if (index !== params.length - 1) fail(`parameter ${String(param["id"])} carries the rest flag but is not the last parameter`)
        if ((param["type"] as { readonly k?: unknown }).k !== "array") fail(`rest parameter ${String(param["id"])} must be array-typed (the rest list)`)
      })
    })
  }
}

/** Why a contract is not in its one spelling, or `undefined` when it is: each list in place order (`"receiver"` first,
 * then ascending argument indices) without repeats. The one rule, shared by the decoder and the front end's library
 * registry (the entry a contract comes from). */
export function externalContractProblem(contract: ExternalContract): string | undefined {
  const rank = (place: ExternalPlace): number => (place === "receiver" ? -1 : place)
  for (const list of ["modifies", "captures"] as const) {
    const places = contract[list]
    for (let i = 1; i < places.length; i++) {
      if (rank(places[i - 1]!) >= rank(places[i]!)) return `the contract's \`${list}\` places must be distinct and in place order ("receiver" first, then ascending argument indices)`
    }
  }
  return undefined
}

/** `tsir/0.9` adds the external contract (T-P3-17, CCR-EL-285): a document declaring `tsir/0.8` or older that carries one
 * is refused, and in every version a contract is in its one spelling ({@link externalContractProblem}). */
function validateExternalContracts(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    for (const external of module.externals) {
      if (external.contract === undefined) continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: external ${external.id} in ${module.path}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_9)) fail(`a ${version} document does not carry an external contract (tsir/0.9)`)
      const problem = externalContractProblem(external.contract)
      if (problem !== undefined) fail(problem)
    }
  }
}

/** `tsir/0.10` adds the type declaration span (T-P0-27, CCR-EL-293): a document declaring `tsir/0.9` or older that has
 * one is refused, and in every version a declaration's span lies in its own module's file (a type is declared where its
 * module's source is: a span into another file would point a source map at the wrong text) and is not empty. */
function validateTypeDeclSpans(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    for (const decl of module.types) {
      if (decl.span === undefined) continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: type ${decl.id} in ${module.path}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_10)) fail(`a ${version} document does not carry a type declaration span (tsir/0.10)`)
      if (decl.span.file !== module.path) fail(`its span is in ${decl.span.file}, not in its module's file`)
      if (decl.span.end <= decl.span.start) fail(`its span [${decl.span.start}, ${decl.span.end}) is empty`)
    }
  }
}

/** The `typeof` tag of a member of a `typeofUnion` declaration (`tsir/0.7`), or `undefined` when the type cannot be one: a
 * member is `str`, `num`, `bigint`, `bool`, a literal of one of them, or a `ref` to a string `enum` (a literal subtype of
 * `string`; `enumIds` answers which ids are). The one reading of the member rule, shared by the decoder, the front end
 * and the translator.
 *
 * `tsir/0.16` (T-P6-22): an array whose element is a `string` member type, or the `undefined` option of one (the match
 * array `RegExpMatchArray`, `(string | undefined)[]`), is a member of tag `object`: `typeof` of an array is `"object"`,
 * and `Array.isArray` tells it from the primitive members. A tuple, an array of another element and any other object
 * type are not members ({@link isArrayMember}).
 *
 * `tsir/0.17` (T-P6-57): the ES-lib `Date` is a member of tag `object` too ({@link isDateMember}): `x instanceof Date`
 * tells it from the primitive members. */
export function typeofTagOfMember(member: TsirType, isEnum: (id: TypeId) => boolean): TypeofTag | undefined {
  switch (member.k) {
    case "str": return "string"
    case "num": return "number"
    case "bigint": return "bigint"
    case "bool": return "boolean"
    case "lit": return typeof member.value === "string" ? "string" : typeof member.value === "number" ? "number" : "boolean"
    case "ref": return isEnum(member.decl) ? "string" : undefined
    case "array": return isArrayMember(member, isEnum) ? "object" : undefined
    case "opaque": return isDateMember(member) ? "object" : undefined
    default: return undefined
  }
}

/** Whether `member` is the array member of a `typeofUnion` (`tsir/0.16`, T-P6-22): an array whose element is of tag
 * `string`, or the option of one whose absent value is `undefined` (an element of the match array). */
export function isArrayMember(member: TsirType, isEnum: (id: TypeId) => boolean): boolean {
  if (member.k !== "array") return false
  const elem = member.elem.k === "option" && member.elem.none === "undef" ? member.elem.some : member.elem
  return typeofTagOfMember(elem, isEnum) === "string"
}

/** Whether `member` is the `Date` member of a `typeofUnion` (`tsir/0.17`, T-P6-57): the ES-lib `Date`, by origin
 * (`DATE_VALUE_TYPE` of the built-in catalogue, whose modules import this one). */
export function isDateMember(member: TsirType): boolean {
  return member.k === "opaque" && member.origin.k === "lib" && member.origin.name === "es/Date"
}

/** The `typeof` tags a `typeofUnion` member can have, in member order (`object`: the array member, `tsir/0.16`, or the
 * `Date` member, `tsir/0.17`). */
export const TYPEOF_TAGS = ["string", "number", "bigint", "boolean", "object"] as const
export type TypeofTag = (typeof TYPEOF_TAGS)[number]

/** The kinds a `typeofUnion`'s members are told apart by, in member order: the `typeof` tag of a primitive, an array or a
 * `Date`, and `record`, the record member (`tsir/0.18`, T-P6-108), whose `typeof` is `"object"` too. */
export const MEMBER_KINDS = [...TYPEOF_TAGS, "record"] as const
export type MemberKind = (typeof MEMBER_KINDS)[number]

/** The kind of a member of a `typeofUnion` declaration, or `undefined` when the type cannot be one: a `ref` to a `record` is
 * the record member (`tsir/0.18`, T-P6-108), any other type the kind {@link typeofTagOfMember} gives it. `kindOf` answers the
 * kind of a declaration by its id. */
export function memberKindOf(member: TsirType, kindOf: (id: TypeId) => TsirTypeDecl["k"] | undefined): MemberKind | undefined {
  if (member.k === "ref" && kindOf(member.decl) === "record") return "record"
  return typeofTagOfMember(member, (id) => kindOf(id) === "enum")
}

/** What `typeof` answers for a value of a member of kind `kind`: an array, a `Date` and a record are all `"object"`. */
export const typeofOfKind = (kind: MemberKind): TypeofTag => (kind === "record" ? "object" : kind)

/** `tsir/0.7` adds the declaration kind `typeofUnion` (T-P6-08, CCR-EL-276). A document declaring `tsir/0.6` or older
 * that has one is refused, and in every version a `typeofUnion` must be well formed: at least two members, each with a
 * `typeof` tag ({@link typeofTagOfMember}; an enum member names a declared `enum`, or, in a module decoded without the
 * rest of its program, an id it does not declare), the tags pairwise distinct and in
 * {@link TYPEOF_TAGS} order. `tsir/0.16` adds the array member (tag `object`, T-P6-22, CCR-EL-347): an older document
 * that has one is refused. `tsir/0.17` adds the `Date` member (tag `object` too, T-P6-57, CCR-EL-360), refused likewise.
 * `tsir/0.18` adds the record member (T-P6-108, CCR-EL-376), of the kind of its own {@link memberKindOf} gives it: refused
 * likewise, and in every version beside an array, which no test of the language tells from a record typed with the array's
 * own members. */
function validateTypeofUnions(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion, context: { readonly types: Iterable<TsirTypeDecl>; readonly complete: boolean }): void {
  const known = new Map<string, TsirTypeDecl["k"]>([...modules.flatMap((m) => m.types), ...context.types].map((d) => [d.id, d.k] as const))
  // A module decoded alone may name an enum or a record of another module it was not given: only a KNOWN declaration of
  // another kind is refused there. An unknown one is read as the kind its position allows: the enum is the first member.
  const kindAt = (first: boolean) => (id: string): TsirTypeDecl["k"] | undefined => known.get(id) ?? (context.complete ? undefined : first ? "enum" : "record")
  for (const module of modules) {
    for (const decl of module.types) {
      if (decl.k !== "typeofUnion") continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: type ${decl.id} in ${module.path}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_7)) fail(`a ${version} document does not carry the declaration kind \`typeofUnion\` (tsir/0.7)`)
      if (decl.members.length < 2) fail("a typeofUnion has at least two members")
      let last = -1
      for (const member of decl.members) {
        const kind = memberKindOf(member, kindAt(last < 0))
        if (kind === undefined) fail(`member ${JSON.stringify(member)} has no fixed typeof tag among ${TYPEOF_TAGS.join(", ")}`)
        if (kind === "record" && !versionAtLeast(version, TSIR_0_18)) fail(`a ${version} document does not carry a record member of a typeofUnion (tsir/0.18)`)
        if (isDateMember(member) && !versionAtLeast(version, TSIR_0_17)) fail(`a ${version} document does not carry a \`Date\` member of a typeofUnion (tsir/0.17)`)
        if (kind === "object" && !versionAtLeast(version, TSIR_0_16)) fail(`a ${version} document does not carry an array member of a typeofUnion (tsir/0.16)`)
        const at = MEMBER_KINDS.indexOf(kind!)
        if (at <= last) fail(`the members' typeof tags must be distinct and in the order ${MEMBER_KINDS.join(", ")}`)
        last = at
      }
      if (last === MEMBER_KINDS.indexOf("record") && decl.members.some((m) => m.k === "array")) fail("a record member and an array member have one typeof tag and no test that tells them apart")
    }
  }
}

/** `tsir/0.17` adds the type test `instanceof` (T-P6-57, CCR-EL-360): a document declaring `tsir/0.16` or older that
 * carries one is refused, and in every version its constructor is the ES-lib `Date`, the only one the model decides. */
function validateInstanceofTests(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    forEachExprNode(module, (node) => {
      if (node.k !== "typeTest" || node.op !== "instanceof") return
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: ${module.path}: the \`instanceof\` test at ${node.span.file}:${node.span.line}:${node.span.column}: ${why}`) }
      if (!versionAtLeast(version, TSIR_0_17)) fail(`a ${version} document does not carry the \`instanceof\` type test (tsir/0.17)`)
      if (node.value !== "Date") fail(`its constructor is ${JSON.stringify(node.value)}, not "Date"`)
    })
  }
}

/** `tsir/0.8` adds boolean variant tags (T-P6-14, CCR-EL-277): a document declaring `tsir/0.7` or older that has one is
 * refused, and in every version the tags of a `union` are pairwise distinct and all strings or all booleans (a boolean
 * discriminant therefore has at most two variants). */
function validateUnionTags(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion): void {
  for (const module of modules) {
    for (const decl of module.types) {
      if (decl.k !== "union") continue
      const fail = (why: string): never => { throw new Error(`ts-lean/tsir: type ${decl.id} in ${module.path}: ${why}`) }
      const kinds = new Set(decl.variants.map((v) => typeof v.tag))
      if (kinds.has("boolean") && !versionAtLeast(version, TSIR_0_8)) fail(`a ${version} document does not carry a boolean variant tag (tsir/0.8)`)
      if (kinds.size > 1) fail("the variant tags of a union are all strings or all booleans")
      if (new Set(decl.variants.map((v) => v.tag)).size !== decl.variants.length) fail("the variant tags of a union are pairwise distinct")
    }
  }
}

/** What is wrong with a list of fields of this node that gives a name twice (T-P6-283). In every version an `object`, a
 * `spreadUpdate` and each `props` group of a `spreadMerge` give a field one value: a field given again is in a later group
 * (EL-COMP-005 §6). */
function repeatedField(node: TsirExpr): string | undefined {
  const groups = (sources: ReadonlyArray<ObjectSource>): ReadonlyArray<ReadonlyArray<ExprField>> =>
    sources.flatMap((source) => (source.k === "props" ? [source.fields] : source.k === "when" ? [...groups(source.then), ...groups(source.else)] : []))
  const lists = node.k === "object" || node.k === "spreadUpdate" ? [node.fields] : node.k === "spreadMerge" ? groups(node.sources) : []
  for (const fields of lists) {
    const names = new Set<string>()
    for (const { name } of fields) {
      if (names.has(name)) return `the ${node.k} at ${node.span.file}:${node.span.line}:${node.span.column} gives the field ${JSON.stringify(name)} twice in one list of fields`
      names.add(name)
    }
  }
  return undefined
}

function validateFields(modules: ReadonlyArray<TsirModule>): void {
  for (const module of modules) {
    forEachExprNode(module, (node) => {
      const problem = repeatedField(node)
      if (problem !== undefined) throw new Error(`ts-lean/tsir: ${module.path}: ${problem}`)
    })
  }
}

/** `validateForms(document, version)`: runs after the strict decode, over the decoded (fresh) tree. */
function validateForms(modules: ReadonlyArray<TsirModule>, version: AcceptedSchemaVersion, extraTypes: Iterable<TsirTypeDecl> = []): void {
  let resolver: ReturnType<typeof declResolver> | undefined
  const lazy = () => (resolver ??= declResolver(new Map([...modules.flatMap((m) => m.types), ...extraTypes].map((decl) => [decl.id, decl] as const))))
  for (const module of modules) forEachLibCall(module, (call) => validateLibCall(call, version, lazy))
}

/** The exported standalone expression codec (T-BLT-26, C03.27): the structural decode, then the form rules of
 * `validateForms` over every `libCall` of the expression, nested ones included. A standalone expression carries no
 * envelope, so it is read under the current spelling (`SCHEMA_VERSION`): `form` is required, an ES model's form belongs
 * to its row with the argument count inside the form's bounds, every other model's form is `null`. A refusal names the
 * call's model. A list of fields that gives a name twice is refused as in a document ({@link repeatedField}). */
export const TsirExpr: Schema.Codec<TsirExpr> = TsirExprUnion.check(Schema.makeFilter((expr: TsirExpr) => {
  const noTypes = (): ReturnType<typeof declResolver> => declResolver(new Map())
  let repeated: string | undefined
  try {
    walkExpr(expr, { expr: (node) => { if (node.k === "libCall") validateLibCall(node, SCHEMA_VERSION, noTypes); repeated ??= repeatedField(node) } })
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  return repeated
}, { title: "TSIR expression with valid libCall forms and field lists" }))

/** Decode a TSIR program (EL-COMP-005 §8): a version outside
 * `ACCEPTED_SCHEMA_VERSIONS` and a key the schema does not declare, at any
 * depth, are refused, never dropped or reinterpreted. A `tsir/0.3` document's
 * `libCall.form`s are validated; an older document's are derived (§8.2). */
export function decodeTsirProgram(data: unknown): TsirProgram {
  assertAcceptedSchemaVersion("ts-lean/tsir", data)
  const program = decodeProgramStrict(data)
  validateForms(program.modules, program.schemaVersion)
  validateAssumptions(program.modules, program.schemaVersion)
  validateHoisted(program.modules, program.schemaVersion)
  validateRest(program.modules, program.schemaVersion)
  validateTypeofUnions(program.modules, program.schemaVersion, { types: [], complete: true })
  validateUnionTags(program.modules, program.schemaVersion)
  validateExternalContracts(program.modules, program.schemaVersion)
  validateTypeDeclSpans(program.modules, program.schemaVersion)
  validateInstanceOf(program.modules, program.schemaVersion)
  validateDefaultExport(program.modules, program.schemaVersion)
  validateRel(program.modules, program.schemaVersion)
  validateInstanceofTests(program.modules, program.schemaVersion)
  validateFields(program.modules)
  validatePlainMaps(program.modules, program.schemaVersion)
  validateAdmitsUndefined(program.modules, program.schemaVersion)
  validateConstants(program.modules, program.schemaVersion)
  validateNoConstruction(program.modules, program.schemaVersion)
  const modules = program.modules.map(openSharedTypes)
  return modules.every((module, i) => module === program.modules[i]) ? program : { ...program, modules }
}

/** Decode one module document stored without its envelope (the per-module
 * goldens, `*.tsir.json` module files): a module carries no version, so the
 * caller states the version its container declares, and the same rules as
 * `decodeTsirProgram` apply. A `tsir/0.2`-or-older module's forms are derived
 * over its own type declarations, plus `context.types` (the rest of its
 * program's, when it refers to a type another module declares). */
export function decodeTsirModule(schemaVersion: unknown, data: unknown, context?: { readonly types?: Iterable<TsirTypeDecl> }): TsirModule {
  if (!isAcceptedSchemaVersion(schemaVersion)) throw new Error(unsupportedVersionMessage("ts-lean/tsir", schemaVersion))
  const module = decodeModuleStrict(data)
  validateForms([module], schemaVersion, context?.types)
  validateAssumptions([module], schemaVersion)
  validateHoisted([module], schemaVersion)
  validateRest([module], schemaVersion)
  validateTypeofUnions([module], schemaVersion, { types: context?.types ?? [], complete: false })
  validateUnionTags([module], schemaVersion)
  validateExternalContracts([module], schemaVersion)
  validateTypeDeclSpans([module], schemaVersion)
  validateInstanceOf([module], schemaVersion)
  validateDefaultExport([module], schemaVersion)
  validateRel([module], schemaVersion)
  validateInstanceofTests([module], schemaVersion)
  validateFields([module])
  validatePlainMaps([module], schemaVersion)
  validateAdmitsUndefined([module], schemaVersion)
  validateConstants([module], schemaVersion)
  validateNoConstruction([module], schemaVersion)
  return openSharedTypes(module)
}

export const encodeTsirProgram = Schema.encodeSync(TsirProgram, STRICT_PARSE_OPTIONS)
