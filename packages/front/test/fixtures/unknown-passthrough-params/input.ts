// T-P0-46: an `unknown` value that is only passed through: a parameter, a required field, an optional field, a map.

export interface FieldOptions {
  readonly fields?: ReadonlyArray<string>
}

export interface CustomPolicy {
  readonly _tag: string
  readonly name: string
  readonly params?: unknown
  readonly fields?: ReadonlyArray<string>
}

const fieldsKey = (fields: ReadonlyArray<string> | undefined): { readonly fields?: ReadonlyArray<string> } =>
  fields === undefined ? {} : { fields }

// The optional field: `fixtures/apps/policy-relationship-signature.ts#hasCustom`, verbatim.
export const hasCustom = (name: string, params?: unknown, options?: FieldOptions): CustomPolicy => ({
  _tag: "HasCustom",
  name,
  ...(params === undefined ? {} : { params }),
  ...fieldsKey(options?.fields),
})

export interface Envelope {
  readonly id: number
  readonly payload: unknown
}

// The required field: built, read back, copied with a spread, nested.
export const envelope = (id: number, payload: unknown): Envelope => ({ id, payload })

export const payloadOf = (e: Envelope): unknown => e.payload

export const relabel = (e: Envelope, id: number): Envelope => ({ ...e, id })

export const payloadIsNull = (e: Envelope): boolean => e.payload === null

export interface Batch {
  readonly first: Envelope
  readonly rest: ReadonlyArray<Envelope>
}

export const batchOf = (first: Envelope, rest: ReadonlyArray<Envelope>): Batch => ({ first, rest })

export const firstPayload = (b: Batch): unknown => b.first.payload

// The parameter: handed on to a user function, returned as it is.
export const forward = (name: string, params: unknown): CustomPolicy => hasCustom(name, params)

export const identity = (v: unknown): unknown => v

// A string-keyed bag of `unknown` values passed as it is (T-P2-25's `map`).
export type Bag = Readonly<Record<string, unknown>>

export interface Stamped {
  readonly id: string
  readonly attributes: Bag
}

export const stamp = (id: string, attributes: Bag): Stamped => ({ id, attributes })

// A merge whose first source is a spread of a passthrough record, then a conditional one.
export const merged = (e: Envelope, renumber: boolean): Envelope => ({ ...e, ...(renumber ? { id: e.id + 1 } : {}) })

// An optional field that is NOT typed `unknown`, read on a passthrough record: only an optional `unknown` field's read
// is refused, not every optional field's.
export const fieldsLen = (c: CustomPolicy): number => (c.fields === undefined ? 0 : c.fields.length)

// A spread update that overwrites the passthrough field with an `unknown` value: the field is stored, so admitted.
export const setPayload = (e: Envelope, p: unknown): Envelope => ({ ...e, payload: p })
