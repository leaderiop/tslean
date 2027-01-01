import { Brand, Schema } from "effect"
import * as B from "effect/Brand"

// T-P6-827: each use of a brand's constructor that is no call of `Brand.nominal<T>()`, one to a line.
type Role = string & Brand.Brand<"Role">
type Other = string & Brand.Brand<"Other">
type Count = number & Brand.Brand<"Count">
type Flag = boolean & Brand.Brand<"Flag">
type Shape = { readonly a: string } & Brand.Brand<"Shape">
type Names = readonly string[] & Brand.Brand<"Names">
type Word = ("x" | "y") & Brand.Brand<"Word">
const make = Brand.nominal<Role>()
const other = Brand.nominal<Other>()
export const r01 = (s: string): boolean => make.option(s)._tag === "Some"
export const r02 = (s: string): boolean => make.result(s)._tag === "Success"
export const r03 = (s: string): boolean => make.is(s)
export const r04 = Brand.make<Role>((s) => s.length > 0)
export const r05 = Brand.check<Role>(Schema.isMinLength(1))
export const r06 = Brand.all(make, other)
export const r07 = Brand.nominal<Count>()
export const r08 = Brand.nominal<Flag>()
export const r09 = Brand.nominal<Shape>()
export const r10 = Brand.nominal<Names>()
export const r11 = Brand.nominal<Word>()
export const r12 = (): boolean => make === make
export const r13 = (s: string): Role => { const local = B.nominal<Role>(); return local(s) }
export const r14 = (s: string): Role => Brand.nominal<Role>()(s)
export const r15 = (): readonly string[] => Object.keys(make)
export const r16 = (): number => make.length
export const r17: (s: "x" | "y") => Role = Brand.nominal<Role>()
export const r18 = { make: Brand.nominal<Role>() }
const none = (): [] => []
export const r19 = Brand.nominal<Role>(...none())
export const r20: (s: string, more: number) => Role = Brand.nominal<Role>()
export const r21 = (): void => { make.toString = () => "mine" }
export const r22 = (): number => { Object.assign(make, { extra: 1 }); return 1 }
export const r23 = (): string => `${make}`
export const r24 = (s: string): Role => make.call(undefined, s)
export const r25 = (): number => { const wide: { readonly length: number } = make; return wide.length }
