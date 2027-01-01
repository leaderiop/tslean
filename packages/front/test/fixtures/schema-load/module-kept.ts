// T-P6-802
import * as S from "effect/Schema"
export const common = { id: S.String.annotate({ title: "id" }) }
const shape = { a: S.String }
const names = ["a", "b"]
const limits = { text: { max: 3 }, list: [1, 2] }
const low = names.length > 1 ? 1 : 2
export const isName = (text: string): boolean => names.includes(text) && names.toReversed().join("") !== text && text.length < Math.max(names.length, limits.text.max) && Math.min(low, 3) > 0
export const other = (shape: { a: number }): void => { shape.a = 1 }
export const x = S.Struct({ ...common, one: S.Literals(names), two: S.Struct(shape), three: S.String.check(S.isMaxLength(limits.text.max)) })
const flag = true
const mixed = { max: 3, run: (n: number): number => n, some: S.String, pick: (flag ? S.String : S.Number) as S.Top, deep: flag ? { max: 1 } : { max: 2 }, inner: { a: S.String } }
export const sum = (): number => mixed.max + mixed.deep.max
export const runs = (): readonly ((n: number) => number)[] => [mixed.run]
export const fromMixed = S.Struct({ either: S.Union([mixed.some, mixed.pick]), inner: S.Struct(mixed.inner) })
export { shape }
export const seven = (): number => 7
