// T-P0-46: an `unknown` value passed through a parameter, a required field and an optional field (Node-vs-Lean rows).

export interface FieldOptions {
  readonly fields?: ReadonlyArray<string>
}

export interface CustomPolicy {
  readonly _tag: string
  readonly name: string
  readonly params?: unknown
  readonly fields?: ReadonlyArray<string>
}

export const fieldsKey = (fields: ReadonlyArray<string> | undefined): { readonly fields?: ReadonlyArray<string> } =>
  fields === undefined ? {} : { fields }

// `fixtures/apps/policy-relationship-signature.ts#hasCustom`, verbatim.
export const hasCustom = (name: string, params?: unknown, options?: FieldOptions): CustomPolicy => ({
  _tag: "HasCustom",
  name,
  ...(params === undefined ? {} : { params }),
  ...fieldsKey(options?.fields),
})

// A key present with `undefined`: the optional field holds the carrier's `undefined`, not an absent key.
export const withPresent = (name: string, params: unknown): CustomPolicy => ({ _tag: "Present", name, params })

export interface Envelope {
  readonly id: number
  readonly payload: unknown
}

export const envelope = (id: number, payload: unknown): Envelope => ({ id, payload })

export const payloadOf = (e: Envelope): unknown => e.payload

export const relabel = (e: Envelope, id: number): Envelope => ({ ...e, id })

export const payloadIsNull = (e: Envelope): boolean => e.payload === null

export const forward = (name: string, params: unknown): CustomPolicy => hasCustom(name, params)

export type Bag = Readonly<Record<string, unknown>>

export interface Stamped {
  readonly id: string
  readonly attributes: Bag
}

export const stamp = (id: string, attributes: Bag): Stamped => ({ id, attributes })

export const resourceIdentity = (self: Bag): Bag => self

// A merge whose first source is a spread of a passthrough record, then a conditional one.
export const merged = (e: Envelope, renumber: boolean): Envelope => ({ ...e, ...(renumber ? { id: e.id + 1 } : {}) })

// A spread update that overwrites the passthrough field with an `unknown` value.
export const setPayload = (e: Envelope, p: unknown): Envelope => ({ ...e, payload: p })
