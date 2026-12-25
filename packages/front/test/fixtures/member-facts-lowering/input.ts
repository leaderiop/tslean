// `exactOptionalPropertyTypes` is off: `b` may be present with the value `undefined`, which the model cannot tell from an
// absent key. One observation of the own keys per member with the catalogue's `reflects` fact.
interface P { readonly a: number; readonly b?: number }
export const keys = (p: P): number => Object.keys(p).length
export const values = (p: P): number => Object.values(p).length
export const entries = (p: P): number => Object.entries(p).length
export const hasOwn = (p: P): boolean => Object.hasOwn(p, "b")
export const getOwnPropertyNames = (p: P): number => Object.getOwnPropertyNames(p).length
export const getOwnPropertySymbols = (p: P): number => Object.getOwnPropertySymbols(p).length
export const getOwnPropertyDescriptor = (p: P): boolean => Object.getOwnPropertyDescriptor(p, "b") === undefined
export const getOwnPropertyDescriptors = (p: P): boolean => Object.getOwnPropertyDescriptors(p).b === undefined
export const assign = (p: P): number => Object.assign({ a: 0 }, p).a
export const hasOwnProperty = (p: P): boolean => p.hasOwnProperty("b")
export const propertyIsEnumerable = (p: P): boolean => p.propertyIsEnumerable("b")
// Members of `Object` that read no key.
export const isFrozen = (p: P): boolean => Object.isFrozen(p)
export const isPrototypeOf = (p: P): boolean => p.isPrototypeOf({})
// Members with the `reflects` fact on another owner: each has a refusal of its own.
export const stringified = (p: P): string => JSON.stringify(p)
export const ownKeys = (p: P): number => Reflect.ownKeys(p).length
export const reflectDescriptor = (p: P): boolean => Reflect.getOwnPropertyDescriptor(p, "b") === undefined
// A list of records that hold an `unknown` value: an update that keeps elements or takes one out is admitted, `splice` is not.
interface Frame { readonly value: unknown }
export const frames = (v: unknown): number => { const list: Frame[] = [{ value: v }]; list.push({ value: v }); list.pop(); return list.length }
export const framesCut = (v: unknown): number => { const list: Frame[] = [{ value: v }]; list.splice(0, 1); return list.length }
