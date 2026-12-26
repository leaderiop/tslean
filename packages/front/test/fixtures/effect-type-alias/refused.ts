import type { Exit, Option, Result } from "effect"

/** Unions with members of `effect` that are no `Option` and no `Result`. */
export type Mixed = Option.None<number> | Option.Some<string>
export function mixed(o: Mixed): boolean { return o !== undefined }
/** One channel is the same in both members, the other is not. */
export type MixedResult = Result.Success<string, number> | Result.Failure<boolean, number>
export function mixedResult(r: MixedResult): boolean { return r !== undefined }
export type Beside = Option.Option<string> | { readonly _tag: "X" }
export function beside(o: Beside): boolean { return o !== undefined }
export type Half = Option.Some<string> | { readonly _tag: "X" }
export function half(o: Half): boolean { return o !== undefined }
export type Two = Option.Option<string> | Option.Option<number>
export function two(o: Two): boolean { return o !== undefined }
/** `Exit` has members named `Success` and `Failure` too. */
export type Ended = Exit.Exit<string, number>
export function ended(e: Ended): boolean { return e !== undefined }
/** A channel with no model. */
export type OfSymbol = Option.Option<symbol>
export function ofSymbol(o: OfSymbol): boolean { return o !== undefined }
export type FailsWithSymbol = Result.Result<string, symbol>
export function failsWithSymbol(r: FailsWithSymbol): boolean { return r !== undefined }
