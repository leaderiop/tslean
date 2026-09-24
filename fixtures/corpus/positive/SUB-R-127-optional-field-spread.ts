import { Effect } from "effect"

export interface FieldsWrap { readonly fields?: string }
export interface Options { readonly fields?: string }
export interface Tagged {
  readonly _tag: string
  readonly role: string
  readonly fields?: string
}

// The qadi Policy.ts idiom (CCR-EL-048 follow-through): a same-module
// one-parameter helper whose body is `cond ? {} : { field }` — contributes
// zero or one field depending on whether its argument is present.
const fieldsKey = (fields: string | undefined): FieldsWrap =>
  fields === undefined ? {} : { fields }

export const hasRole = (role: string, options: Options | undefined): Tagged => ({
  _tag: "HasRole",
  role,
  ...fieldsKey(options?.fields),
})
