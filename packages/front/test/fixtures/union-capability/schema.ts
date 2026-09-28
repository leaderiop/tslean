import { Schema } from "effect/Schema"

export const ValueRef = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal("SubjectRef"), path: Schema.String }),
  Schema.Struct({ _tag: Schema.Literal("ActionRef"), path: Schema.String }),
])

export type ValueRef = typeof ValueRef.Type

export type Bad = { readonly a: number } | string

export const tagOf = (ref: ValueRef): string => (ref._tag === "SubjectRef" ? ref.path : "")
export const badUse = (b: Bad): string => b.a
