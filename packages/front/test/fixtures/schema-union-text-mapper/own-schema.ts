// T-P6-212: the program's own `Schema`: its constants have the type the program gives them, not the one Effect's would have.
const Schema = {
  Number: 1,
  Literal: (tag: string): string => tag,
  Struct: <T>(_: T): { readonly Type: { readonly a: string } } => ({ Type: { a: "" } }),
  Array: <T>(_: T): { readonly Type: string } => ({ Type: "" }),
  Union: <T>(_: T): { readonly Type: number } => ({ Type: 0 }),
}
export const Rec = Schema.Struct({ a: Schema.Number })
export type Rec = typeof Rec.Type
export const atRec = (value: (typeof Rec)["Type"]): number => 1
export const Arr = Schema.Array(Schema.Number)
export type Arr = typeof Arr.Type
export const atArr = (value: (typeof Arr)["Type"]): number => 1
export const Uni = Schema.Union([Schema.Struct({ _tag: Schema.Literal("x") })])
export type Uni = typeof Uni.Type
export const atUni = (value: (typeof Uni)["Type"]): number => 1
