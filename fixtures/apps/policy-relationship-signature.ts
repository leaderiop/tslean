/**
 * §93 pilot — INV-PILOT-010/012, completing Policy.ts's `hasX` combinator
 * family (CCR-EL-058/061): the last three of Policy.ts's 10 combinators,
 * each blocked by its own separate gap — `hasRelationship` (SUB-R-154: an
 * intersection-typed `options` parameter, `FieldOptions & { readonly
 * depth?: number }`), `hasSignature` (SUB-R-153: a `string |
 * SignatureMeaning` parameter widened to plain String; SUB-R-155: the SAME
 * optional-field ternary written inline at the spread site instead of
 * factored into a helper — `...(options?.signerRole === undefined ? {} :
 * { signerRole: options.signerRole })`), and `hasCustom` (SUB-R-158: an
 * `unknown`-typed parameter).
 *
 * `hasRelationship`'s intersection type has no name in real qadi (it's
 * written inline at the parameter position) — the dialect synthesizes one
 * (`DepthFieldsOptions`, from the merged field names) since Lean needs an
 * actual structure to type the parameter with; real qadi stays anonymous at
 * this exact spot.
 *
 * This fixture is byte-faithful to both real functions, down to the two
 * chained trailing spreads on `hasRelationship` (`...depthKey(...)`
 * followed by `...fieldsKey(...)`) and the mixed helper-call /
 * inline-ternary spread forms on `hasSignature`. `makeRelationName` is
 * `Brand.nominal`, the same runtime-identity brand `hasRole`'s
 * `makeRoleName` is (INV-PILOT-002's own fixture note applies here too) —
 * comparing against plain `string` is faithful.
 *
 * `hasCustom` (CCR-EL-061, SUB-R-158) completes the family: its `params?:
 * unknown` lowers to a bare, uninterpreted Lean type (`axiom Unknown :
 * Type`) — sound because nothing here ever claims anything about its
 * structure, only that a value flows through unchanged (the same
 * `resolveOptionalFieldSpread` inline-ternary passthrough SUB-R-155 already
 * covers, `...(params === undefined ? {} : { params })`, this time over an
 * opaque payload instead of a `string`/`number`). All 10 of Policy.ts's
 * `hasX` combinators now extract.
 */
export interface FieldOptions {
  readonly fields?: ReadonlyArray<string>
}

export interface RelationshipPolicy {
  readonly _tag: string
  readonly relation: string
  readonly depth: number | undefined
  readonly fields: ReadonlyArray<string> | undefined
}

export interface DepthOption {
  readonly depth?: number
}

const depthKey = (depth: number | undefined): DepthOption => (depth === undefined ? {} : { depth })

const fieldsKey = (fields: ReadonlyArray<string> | undefined): FieldOptions =>
  fields === undefined ? {} : { fields }

export const hasRelationship = (
  relation: string,
  options?: FieldOptions & { readonly depth?: number },
): RelationshipPolicy => ({
  _tag: "HasRelationship",
  relation,
  ...depthKey(options?.depth),
  ...fieldsKey(options?.fields),
})

// Real qadi's `SignatureMeaning` is `(typeof SIGNATURE_MEANINGS)[keyof
// typeof SIGNATURE_MEANINGS]` — a union of string literals (Signature.ts),
// itself a subtype of `string`. A plain string-literal union here is
// faithful to that shape without needing the indexed-access type it's
// actually spelled with (which the dialect doesn't resolve anyway — see
// SUB-R-153's own `TypeReference`-shaped widening, which never inspects
// what the reference names).
export type SignatureMeaning = "authored" | "approved" | "witnessed"

export interface SignatureOptions extends FieldOptions {
  readonly scope?: "Resource" | "Any"
  readonly signerRole?: string
}

export interface SignaturePolicy {
  readonly _tag: string
  readonly meaning: string
  readonly scope: string
  readonly signerRole: string | undefined
  readonly fields: ReadonlyArray<string> | undefined
}

export const hasSignature = (
  meaning: string | SignatureMeaning,
  options?: SignatureOptions,
): SignaturePolicy => ({
  _tag: "HasSignature",
  meaning,
  scope: options?.scope ?? "Resource",
  ...(options?.signerRole === undefined ? {} : { signerRole: options.signerRole }),
  ...fieldsKey(options?.fields),
})

export interface CustomPolicy {
  readonly _tag: string
  readonly name: string
  readonly params: unknown | undefined
  readonly fields: ReadonlyArray<string> | undefined
}

export const hasCustom = (
  name: string,
  params?: unknown,
  options?: FieldOptions,
): CustomPolicy => ({
  _tag: "HasCustom",
  name,
  ...(params === undefined ? {} : { params }),
  ...fieldsKey(options?.fields),
})
