// T-P6-802
import { Schema } from "effect"
export const common = { id: Schema.String.annotate({ title: "id" }) }
const shape = { a: Schema.String }
const names = ["a", "b"]
const limits = { text: { max: 3 }, list: [1, 2] }
const low = names.length > 1 ? 1 : 2
export const isName = (text: string): boolean => names.includes(text) && names.toReversed().join("") !== text && text.length < Math.max(names.length, limits.text.max) && Math.min(low, 3) > 0
export const other = (shape: { a: number }): void => { shape.a = 1 }
export const x = Schema.Struct({ ...common, one: Schema.Literals(names), two: Schema.Struct(shape), three: Schema.String.check(Schema.isMaxLength(limits.text.max)) })
const flag = true
const mixed = { max: 3, run: (n: number): number => n, some: Schema.String, pick: (flag ? Schema.String : Schema.Number) as Schema.Top, deep: flag ? { max: 1 } : { max: 2 }, inner: { a: Schema.String } }
export const sum = (): number => mixed.max + mixed.deep.max
export const runs = (): readonly ((n: number) => number)[] => [mixed.run]
export const fromMixed = Schema.Struct({ either: Schema.Union([mixed.some, mixed.pick]), inner: Schema.Struct(mixed.inner) })
export { shape }
export const seven = (): number => 7
