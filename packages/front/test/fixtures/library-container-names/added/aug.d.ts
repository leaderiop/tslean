// The package `tsl-aug` adds members to types of the library, of `tsl-box` and of `effect` (T-P6-206): by a merged interface, and by a
// type that interface extends. `toBool`, `isEmpty`, `isSome` and `isNone` are names the model's own types have.
import type { Box, Hinted, Sized } from "tsl-box"

export interface AugBased { readonly based: boolean }
export interface AugSized extends Sized { readonly wide: boolean }

declare global {
  interface GlobalBased { readonly based: boolean }
  interface String extends GlobalBased, Record<"keyed", boolean> { readonly toBool: boolean }
  interface ReadonlyArray<T> extends Record<"filled", boolean> { readonly isEmpty: boolean }
  interface ReadonlySet<T> extends Record<"length", number> { readonly extra: number }
  interface Boolean extends Record<"length", number> {}
  interface ObjectBased { readonly deep: number }
  interface Object extends ObjectBased, Record<"plain", number> { readonly own: number }
}
declare module "tsl-box" {
  interface Box extends AugBased { readonly toBool: boolean }
  interface Lid extends Sized, AugSized {}
  interface Crate extends String {}
  interface Case extends Hinted { readonly toBool: boolean }
}
declare module "effect/Option" {
  interface None<out A> extends AugBased { readonly isSome: boolean }
  interface Some<out A> extends AugBased { readonly isSome: boolean }
}

export interface AugText extends String { readonly z: number }
export interface AugBox extends Box { readonly y: number }
export interface AugKeyed extends Pick<String, "toBool"> { readonly z: number }
