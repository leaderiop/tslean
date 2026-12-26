import * as Schema from "effect/Schema"

const SubjectRef = Schema.Struct({ _tag: Schema.Literal("SubjectRef"), path: Schema.String })
const ActionRef = Schema.Struct({ _tag: Schema.Literal("ActionRef"), path: Schema.String })

export const ValueRef = Schema.Union([SubjectRef, ActionRef])

export type ValueRef = typeof ValueRef.Type

export type Bad = { readonly a: number } | { readonly a: string } | string

export const tagOf = (ref: ValueRef): string => (ref._tag === "SubjectRef" ? ref.path : "")
export const badUse = (b: Bad): string => b.a
