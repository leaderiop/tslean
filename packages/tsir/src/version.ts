/* TSIR version handling (EL-COMP-005 §8, CCR-EL-161, T-P0-59).
 *
 * This is the ONLY module that spells a TSIR version: producers write
 * `SCHEMA_VERSION`, consumers check `ACCEPTED_SCHEMA_VERSIONS`. A consumer
 * never silently reinterprets a version it does not know, and the decoders
 * refuse unknown keys (`STRICT_PARSE_OPTIONS`), so a document from a newer
 * producer fails loudly in an older consumer instead of being read with the
 * new parts dropped. */

/** `tsir/0.21` = `tsir/0.20` with the mark of a class that `new` gives no values: an optional `noConstruction: true` on a `record` declaration.
 * `new C` runs no code that gives a field a value: neither the class nor a class that it extends has a constructor or an initialiser
 * (EL-COMP-005 §3, §8.1; T-P6-659, CCR-EL-648). Its absence means "not known" in every version, never that there is such code, nor that there
 * is none. A consumer of `tsir/0.20` refuses the new key (strict decode). A feature gate names this fixed spelling, never `SCHEMA_VERSION`. */
export const TSIR_0_21 = "tsir/0.21" as const

/** The spelling every producer writes. */
export const SCHEMA_VERSION = TSIR_0_21

/** `tsir/0.20` = `tsir/0.19` with the constants of a record: an optional `constants` on a `record` declaration, one `{ name, value }` for each
 * property of the object type that every value has with one string or boolean and that the record leaves out (EL-COMP-018,
 * EL-COMP-005 §3, §8.1; T-P6-279, CCR-EL-425). Sorted by name; absent when there is none. The `tag` of a variant stays on its union, too:
 * it tells the variant. A consumer of `tsir/0.19` refuses the new key (strict decode). A feature gate names this fixed spelling, never
 * `SCHEMA_VERSION`.
 * Still accepted: a 0.20 document reads losslessly under `tsir/0.21` (it does not say of any class whether `new` gives its fields values).
 * No producer writes it any more. */
export const TSIR_0_20 = "tsir/0.20" as const

/** `tsir/0.19` = `tsir/0.18` with the marker of an optional record field whose PRESENT value may be `undefined`: an optional
 * `admitsUndefined: true` on a field with `optional: true` (`k?: T | undefined`, and `k?: T` with
 * `exactOptionalPropertyTypes` off), absent on `k?: T` under that flag, whose value is a `T` when the key is there
 * (EL-COMP-005 §3, §8.1; T-P6-277, CCR-EL-406). The field's `type` is the same either way: the model has one absent value.
 * A consumer of `tsir/0.18` refuses the new key (strict decode). A feature gate names this fixed spelling, never
 * `SCHEMA_VERSION`.
 * Still accepted: a 0.19 document reads losslessly under `tsir/0.20` (the only constant of its records is the tag of a variant, which its
 * union says). No producer writes it any more. */
export const TSIR_0_19 = "tsir/0.19" as const

/** `tsir/0.18` = `tsir/0.17` whose `typeofUnion` may hold a record member (`string | Options`, `string | Date | Options`,
 * `Date | Options`): a `ref` to a `record`, last, after the `Date` when there is one and never beside an array
 * (EL-COMP-005 §3, §8.1; T-P6-108, CCR-EL-376). A consumer of `tsir/0.17` refuses it (the member rule); the decoder refuses
 * it in a document declaring `tsir/0.17` or older. A feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.18 document reads losslessly under `tsir/0.19` (it carries no marker: it does not say which of its
 * optional fields admit a present `undefined`). No producer writes it any more. */
export const TSIR_0_18 = "tsir/0.18" as const

/** `tsir/0.17` = `tsir/0.16` whose `typeofUnion` may hold a `Date` member (`string | Date`): a member of `typeof` tag
 * `object` that is the ES-lib `Date` (`opaque` of origin `es/Date`), and whose `typeTest` has the operation `instanceof`
 * (`value: "Date"`), the test `x instanceof Date` (EL-COMP-005 §3, §6, §8.1; T-P6-57, CCR-EL-360). A consumer of
 * `tsir/0.16` refuses the new operation (literal union) and the new member (the member rule); the decoder refuses both in
 * a document declaring `tsir/0.16` or older. A feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.17 document reads losslessly under `tsir/0.18` (it carries no record member of a `typeofUnion`). No
 * producer writes it any more. */
export const TSIR_0_17 = "tsir/0.17" as const

/** `tsir/0.16` = `tsir/0.15` whose `typeofUnion` may hold an array member: a member of `typeof` tag `object` that is an
 * array of strings (`string | string[]`, `string | string[] | RegExpMatchArray`), discriminated at run time by
 * `typeof x === "string"` / `Array.isArray(x)` (EL-COMP-005 §3, §8.1; T-P6-22, CCR-EL-347). No key, node or kind is added:
 * a member `{ k: "array", … }` was schema-valid, and the member rule refused it. A `tsir/0.15` consumer refuses a document
 * that may carry it by its version; the decoder refuses an array member in a document declaring `tsir/0.15` or older. A
 * feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.16 document reads losslessly under `tsir/0.17` (it carries no `Date` member and no `instanceof`
 * test). No producer writes it any more. */
export const TSIR_0_16 = "tsir/0.16" as const

/** `tsir/0.15` = `tsir/0.14` whose producers write the option of both nils: an `option` type whose `none` is `both`
 * (`T | null | undefined`, an optional parameter `x?: T | null`), which the front end refused before (`TSL-E123`) and
 * every consumer now reads with both nils kept apart (the translator's `TsLean.Nilable`, the value codec's `nilable` form)
 * (EL-COMP-005 §3, §8.1; T-P6-56, CCR-EL-346). No key, node or kind is added: the spelling `both` was schema-valid in
 * every version, so the decoder accepts it in every version. The bump makes a `tsir/0.14` consumer, which refused to emit
 * it (an internal error in its translator), refuse a document that may carry it by its version instead. A feature gate
 * names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.15 document reads losslessly under `tsir/0.16` (it carries no array member of a `typeofUnion`). No
 * producer writes it any more. */
export const TSIR_0_15 = "tsir/0.15" as const

/** `tsir/0.14` = `tsir/0.13` with the plain-object marker of a `map` type: an optional `plain: true` on a `map` whose value
 * is a string-keyed plain object (`Record<string, V>`, an index signature `{ [k: string]: V }`), absent on an ES `Map`
 * (EL-COMP-005 §3, §8.1; T-P2-158, CCR-EL-328). The value codec decodes a plain `map` to a plain object and encodes one
 * back; the translator models its own-property reads. A consumer of `tsir/0.13` refuses the new key (strict decode). A
 * feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.14 document reads losslessly under `tsir/0.15` (the same keys, nodes and kinds; an option whose
 * `none` is `both` in it, which only a hand-built document carries, reads as it does in `tsir/0.15`). No producer writes it
 * any more. */
export const TSIR_0_14 = "tsir/0.14" as const

/** `tsir/0.13` = `tsir/0.12` with the relational comparison node `rel` (`op`: `lt`, `le`, `gt`, `ge`; `l`, `r`): `<`,
 * `<=`, `>`, `>=` on operands that are not both numbers (two strings, compared by UTF-16 code units, or a string, a number
 * and a union of string and number members, compared by ECMA-262 IsLessThan), where the front refused (`TSL-E212`)
 * (EL-COMP-005 §6, §8.1; EL-COMP-012 §2; T-P6-20, CCR-EL-306). Two numbers keep the `num` comparison. A consumer of
 * `tsir/0.12` refuses the new kind (literal union). A feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.13 document reads losslessly under `tsir/0.14` (it carries no plain-object marker: every `map` it
 * holds is read as an ES `Map`, as 0.13 consumers read it). No producer writes it any more. */
export const TSIR_0_13 = "tsir/0.13" as const

/** `tsir/0.12` = `tsir/0.11` with the default-export mark of a plain function: an optional `defaultExport: true` on a
 * `TsirFunction` that is not an instance and that the module exports as its default export (`export default function
 * f(..)`), whose module export is then `default`, not its name (EL-COMP-005 §2, §8.1; EL-COMP-009 §8; T-P4-18,
 * CCR-EL-300). DRT and the oracle tests call it through `default`. A consumer of `tsir/0.11` refuses the new key (strict
 * decode). A feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.12 document reads losslessly under `tsir/0.13` (it carries no `rel` node: the kind is refused there,
 * and the front refused every relational comparison on operands that are not both numbers until 0.13). No producer writes
 * it any more. */
export const TSIR_0_12 = "tsir/0.12" as const

/** `tsir/0.11` = `tsir/0.10` with the instance link: an optional `instanceOf` on a `TsirFunction` that is a monomorphized
 * instance (`f__<key>`) of a generic declaration, `{ name }` the generic's own source name and `default: true` when the
 * module exports the generic as its default export (EL-COMP-005 §2, §8.1; EL-COMP-009 §8; T-P4-17, CCR-EL-297). DRT
 * calls the generic's Node export with an instance's arguments, and the source-map round trip reads the generic's name in
 * an instance's span. A consumer of `tsir/0.10` refuses the new key (strict decode). A feature gate names this fixed
 * spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.11 document reads losslessly under `tsir/0.12` (no function in it carries `defaultExport`: the key is
 * refused there, so a default-exported plain function in it reads as the function named `name` every 0.11 consumer took
 * it for). No producer writes it any more. */
export const TSIR_0_11 = "tsir/0.11" as const

/** `tsir/0.10` = `tsir/0.9` with type declaration spans: an optional `span` on every `TsirTypeDecl`, the source the
 * declaration comes from (the top-level statement of a named type, the first use site of a type the type mapper
 * synthesizes), in the declaring module's own file (EL-COMP-005 §2, §3, §8.1; EL-COMP-004; T-P0-27, CCR-EL-293). A
 * consumer of `tsir/0.9` refuses the new key (strict decode). A feature gate names this fixed spelling, never
 * `SCHEMA_VERSION`.
 * Still accepted: a 0.10 document reads losslessly under `tsir/0.11` (no function in it carries `instanceOf`: the key is
 * refused there, so an instance in it reads as the plain function every 0.10 consumer took it for). No producer writes it
 * any more. */
export const TSIR_0_10 = "tsir/0.10" as const

/** `tsir/0.9` = `tsir/0.8` with the external contract: an optional `contract` on `TsirExternal`, the argument places the
 * external may write (`modifies`) and retain (`captures`), read by R-External (EL-COMP-005 §2, §8.1; EL-COMP-007 §9;
 * T-P3-17, CCR-EL-285). A consumer of `tsir/0.8` refuses the new key (strict decode), so it never reads a contracted
 * external as an uncontracted one or the reverse. A feature gate names this fixed spelling, never `SCHEMA_VERSION`.
 * Still accepted: a 0.9 document reads losslessly under `tsir/0.10` (no type declaration in it carries a span: the key
 * is refused there, and a span is a source location, never part of a declaration's meaning). No producer writes it any
 * more. */
export const TSIR_0_9 = "tsir/0.9" as const

/** `tsir/0.8` = `tsir/0.7` with boolean variant tags: a `union` declaration's discriminant may be a property every member
 * declares with a boolean literal type (`success: true | false`), and its variants then carry the boolean itself as their
 * `tag` (EL-COMP-005 §3, §8.1, T-P6-14, CCR-EL-277). A consumer of `tsir/0.7` refuses a boolean where it reads a string
 * tag (strict decode), so it never reads `true` as the string `"true"`. A feature gate names this fixed spelling, never
 * `SCHEMA_VERSION`, so a later bump keeps accepting a 0.8 document that carries a boolean tag. Still accepted: a 0.8 document
 * reads losslessly under `tsir/0.9` (no external in it carries a contract: the key is refused there, and every external
 * of a 0.8 document was judged uncontracted). No producer writes it any more. */
export const TSIR_0_8 = "tsir/0.8" as const

/** `tsir/0.7` = `tsir/0.6` with the type declaration kind `typeofUnion`: a union of primitive members with pairwise
 * distinct `typeof` tags (`string | number`), discriminated by `typeof` at run time, not by a tag property (EL-COMP-005
 * §3, §8.1, T-P6-08, CCR-EL-276). A consumer of `tsir/0.6` refuses the new kind (literal union), so it never reads such a
 * declaration as something else. Still accepted: a 0.7 document reads losslessly under `tsir/0.8` (every variant tag in
 * it is a string: a boolean tag is refused there). No producer writes it any more. */
export const TSIR_0_7 = "tsir/0.7" as const

/** `tsir/0.6` = `tsir/0.5` with the rest flag: `rest: true` on the last parameter of a function or lambda and on a `fn`
 * type whose last parameter is the rest list; a call of a rest signature carries ONE list argument in the rest position
 * (EL-COMP-005 §3, §8.1, T-CHK-25, CCR-EL-239). A consumer of `tsir/0.5` refuses the new key (strict decode), so it never
 * reads a rest function as one taking a single list argument at every call. Still accepted: a 0.6 document reads
 * losslessly under `tsir/0.7` (it declares no `typeofUnion`: the kind is refused there, and the front refused every union
 * of primitive members until 0.7). No producer writes it any more. */
export const TSIR_0_6 = "tsir/0.6" as const

/** `tsir/0.5` = `tsir/0.4` with `TsirFunction.hoisted`: `true` on a function the
 * source declares with a `function` declaration (hoisted: usable before its place in the module), absent on an arrow
 * or function-expression `const` (EL-COMP-005 §3, §8.1, T-OUT-16, CCR-EL-230). A consumer of `tsir/0.4` refuses the
 * new key (strict decode), so it never reads a function as not hoisted. Still accepted: a 0.5 document reads losslessly
 * under `tsir/0.6` and later (no parameter is rest in it: the key is refused there, and the front refused every rest signature
 * until 0.6). No producer writes it any more. */
export const TSIR_0_5 = "tsir/0.5" as const

/** `tsir/0.4` = `tsir/0.3` with the assumption kind `exact`: a declared `//@ exact <param>` boundary (EL-COMP-007
 * §6), which `tsir/0.3` recorded as a `cast` (EL-COMP-005 §7, §8.1, T-P3-13, CCR-EL-235). A consumer of `tsir/0.3`
 * refuses the new kind (literal union), so it never reads a boundary as some other assumption. Still accepted: a
 * 0.4 document reads losslessly under `tsir/0.5` (no function is hoisted in it: the key is refused there, so a
 * constant that reaches a function declared below it stays refused). No producer writes it any more. */
export const TSIR_0_4 = "tsir/0.4" as const

/** `tsir/0.3` = `tsir/0.2` with `libCall.form`: the call form the front selected for an ES built-in, `null`
 * for a `pkg:` model (EL-COMP-005 §8.1, D-03 §6, CCR-EL-203). A consumer of `tsir/0.2` refuses the new key
 * (strict decode), so it never reads a document with the form dropped. Still accepted: a 0.3 document reads
 * losslessly under `tsir/0.4` (no 0.3 producer wrote `exact`, and the decoder refuses that kind there). No
 * producer writes it any more. */
export const TSIR_0_3 = "tsir/0.3" as const

/** `tsir/0.2` = `tsir/0.1` with one `LocalId` per binding (`l:x`, `l:x#2`…,
 * EL-COMP-005 §5.1, CCR-EL-163): a consumer of `tsir/0.1` that derived a name
 * from the text after the last `#` would misread the numbered ids, so it must
 * refuse the new spelling. Still accepted: a 0.2 document reads losslessly,
 * because each `lib:es` libCall's form is derived by `selectForm` over its TSIR
 * types (§8.2). No producer writes it any more. */
export const TSIR_0_2 = "tsir/0.2" as const

/** `tsir/0` plus the additive changes EL-COMP-005 §8.1 lists (receiver,
 * spreadMerge, ownership facts; CCR-EL-161). Still accepted: a `tsir/0.1`
 * document reads losslessly under `tsir/0.2` and later (§8.2): its ids may repeat,
 * and a repeated id keeps its meaning (the inner binding shadows). No producer
 * writes it any more. */
export const TSIR_0_1 = "tsir/0.1" as const

/** The `tsir/0` family's first spelling (CCR-EL-095). Still accepted: every
 * document ever written under it is a `tsir/0.1` document with the same
 * meaning (EL-COMP-005 §8 "Accepted range"), so reading it as 0.1 is
 * lossless. No producer writes it any more. */
export const TSIR_0 = "tsir/0" as const

/** Every version the decoders of this package understand, newest first. */
export const ACCEPTED_SCHEMA_VERSIONS = [SCHEMA_VERSION, TSIR_0_20, TSIR_0_19, TSIR_0_18, TSIR_0_17, TSIR_0_16, TSIR_0_15, TSIR_0_14, TSIR_0_13, TSIR_0_12, TSIR_0_11, TSIR_0_10, TSIR_0_9, TSIR_0_8, TSIR_0_7, TSIR_0_6, TSIR_0_5, TSIR_0_4, TSIR_0_3, TSIR_0_2, TSIR_0_1, TSIR_0] as const
export type AcceptedSchemaVersion = (typeof ACCEPTED_SCHEMA_VERSIONS)[number]

/** Whether `version` is `floor` or a later spelling (the accepted list is newest first): the one reading of "this document's
 * spelling carries what `floor` added". */
export function versionAtLeast(version: AcceptedSchemaVersion, floor: AcceptedSchemaVersion): boolean {
  return ACCEPTED_SCHEMA_VERSIONS.indexOf(version) <= ACCEPTED_SCHEMA_VERSIONS.indexOf(floor)
}

export function isAcceptedSchemaVersion(value: unknown): value is AcceptedSchemaVersion {
  return (ACCEPTED_SCHEMA_VERSIONS as readonly unknown[]).includes(value)
}

/** Parse options every TSIR decoder uses: refuse a key the schema does not
 * declare instead of stripping it (Effect Schema's default is to strip). */
export const STRICT_PARSE_OPTIONS = { onExcessProperty: "error" } as const

/** The refusal message for a version outside the accepted range. */
export function unsupportedVersionMessage(consumer: string, version: unknown): string {
  const shown = typeof version === "string" ? `"${version}"` : String(version)
  return `${consumer}: unsupported TSIR schema version ${shown} (accepted: ${ACCEPTED_SCHEMA_VERSIONS.map((v) => `"${v}"`).join(", ")})`
}

/** Refuse a document whose `schemaVersion` is outside the accepted range,
 * before its shape is decoded (a clearer message than a union mismatch). */
export function assertAcceptedSchemaVersion(consumer: string, data: unknown): void {
  const version = data !== null && typeof data === "object" ? (data as { readonly schemaVersion?: unknown }).schemaVersion : undefined
  if (!isAcceptedSchemaVersion(version)) throw new Error(unsupportedVersionMessage(consumer, version))
}
