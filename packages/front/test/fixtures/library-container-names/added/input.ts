// Reads of members that one package adds to a type of the library or of another package, on values of those types and on what a type
// predicate claims (T-P6-206). `tsl-aug` comes first: the order of the imports does not say which package declares a type.
import type { AugBased, AugBox, AugKeyed, AugText } from "tsl-aug"
import type { Box, Case, Crate, Lid, Loose, Text, Trunk } from "tsl-box"
import type * as Option from "effect/Option"

type Lit = "a" | "b"
interface Rec { readonly a: number }
interface Mine extends String { readonly z: number }
interface MyBox extends Box { readonly y: number }

export function textExtra(x: string): boolean { return x.toBool }
export function textBased(x: string): boolean { return x.based }
export function textKeyed(x: string): boolean { return x.keyed }
export function litExtra(x: Lit): boolean { return x.toBool }
export function listExtra(x: readonly number[]): boolean { return x.isEmpty }
export function pairExtra(x: readonly [number, string]): boolean { return x.isEmpty }
export function pairKeyed(x: readonly [number, string]): boolean { return x.filled }
export function setLength(x: ReadonlySet<string>): number { return x.length }
export function flagLength(x: boolean): number { return x.length }
export function setExtra(x: ReadonlySet<string>): number { return x.extra }
export function recExtra(x: Rec): number { return x.own }
export function recBased(x: Rec): number { return x.deep }
export function recKeyed(x: Rec): number { return x.plain }
export function recPattern(x: Rec): number { const { own } = x; return own }
export function optionExtra(x: Option.Option<number>): boolean { return x.isSome }
export function optionBased(x: Option.Option<number>): boolean { return x.based }

const isMine = (x: Lit): x is Lit & Mine => x === "a"
const isPicked = (x: Lit): x is Lit & Pick<String, "toBool"> => x === "a"
const isText = (x: Lit): x is Lit & Text => x === "a"
const isAugText = (x: Lit): x is Lit & AugText => x === "a"
const isAugKeyed = (x: readonly number[]): x is readonly number[] & AugKeyed => x.length > 0
const isBox = (x: readonly number[]): x is readonly number[] & Box => x.length > 0
const isMyBox = (x: readonly number[]): x is readonly number[] & MyBox => x.length > 0
const isAugBox = (x: readonly number[]): x is readonly number[] & AugBox => x.length > 0
const isCopiedBox = (x: readonly number[]): x is readonly number[] & Pick<Box, "toBool" | "z"> => x.length > 0
const isCase = (x: readonly number[]): x is readonly number[] & Case => x.length > 0
const isLid = (x: readonly number[]): x is readonly number[] & Lid => x.length > 0
const isCrate = (x: readonly number[]): x is readonly number[] & Crate => x.length > 0
const isLoose = (x: readonly number[]): x is readonly number[] & Loose => x.length > 0
const isTrunk = (x: readonly number[]): x is readonly number[] & Trunk => x.length > 0
const isBased = (x: readonly number[]): x is readonly number[] & AugBased => x.length > 0
export function mineExtra(x: Lit): boolean { return isMine(x) ? x.toBool : false }
export function mineKeyed(x: Lit): boolean { return isMine(x) ? x.keyed : false }
export function pickedExtra(x: Lit): boolean { return isPicked(x) ? x.toBool : false }
export function heirExtra(x: Lit): boolean { return isText(x) ? x.toBool : false }
export function heirBased(x: Lit): boolean { return isText(x) ? x.based : false }
export function ownHeirExtra(x: Lit): boolean { return isAugText(x) ? x.toBool : false }
export function ownHeirBased(x: Lit): boolean { return isAugText(x) ? x.based : false }
export function ownHeirPicked(x: readonly number[]): boolean { return isAugKeyed(x) ? x.toBool : false }
export function boxExtra(x: readonly number[]): boolean { return isBox(x) ? x.toBool : false }
export function boxBased(x: readonly number[]): boolean { return isBox(x) ? x.based : false }
export function myBoxExtra(x: readonly number[]): boolean { return isMyBox(x) ? x.toBool : false }
export function myBoxBased(x: readonly number[]): boolean { return isMyBox(x) ? x.based : false }
export function augBoxExtra(x: readonly number[]): boolean { return isAugBox(x) ? x.toBool : false }
export function augBoxBased(x: readonly number[]): boolean { return isAugBox(x) ? x.based : false }
export function copiedBoxExtra(x: readonly number[]): boolean { return isCopiedBox(x) ? x.toBool : false }
export function caseExtra(x: readonly number[]): boolean { return isCase(x) ? x.toBool : false }
export function caseHint(x: readonly number[]): number { return isCase(x) ? x.hint ?? 1 : 0 }
export function trunkExtra(x: readonly number[]): boolean { return isTrunk(x) ? x.toBool : false }
export function lidWide(x: readonly number[]): boolean { return isLid(x) ? x.wide : false }
export function crateExtra(x: readonly number[]): boolean { return isCrate(x) ? x.toBool : false }
export function crateBased(x: readonly number[]): boolean { return isCrate(x) ? x.based : false }

export function textLength(x: string): number { return x.length }
export function listLength(x: readonly number[]): number { return x.length }
export function pairLength(x: readonly [number, string]): number { return x.length }
export function optionTag(x: Option.Option<number>): string { return x._tag }
export function mineOwn(x: Lit): number { return isMine(x) ? x.z + x.length : 0 }
export function heirOwn(x: Lit): number { return isText(x) ? x.z + x.length : 0 }
export function ownHeirOwn(x: Lit): number { return isAugText(x) ? x.z : 0 }
export function boxOwn(x: readonly number[]): number { return isBox(x) ? x.z + x.size : 0 }
export function myBoxOwn(x: readonly number[]): number { return isMyBox(x) ? x.y + x.z + x.size : 0 }
export function augBoxOwn(x: readonly number[]): number { return isAugBox(x) ? x.y + x.z + x.size : 0 }
export function copiedBoxOwn(x: readonly number[]): number { return isCopiedBox(x) ? x.z : 0 }
export function caseOwn(x: readonly number[]): number { return isCase(x) ? x.z : 0 }
export function lidSize(x: readonly number[]): number { return isLid(x) ? x.size : 0 }
export function crateOwn(x: readonly number[]): number { return isCrate(x) ? x.z : 0 }
export function looseOwn(x: readonly number[]): number { return isLoose(x) ? x.z : 0 }
export function trunkOwn(x: readonly number[]): number { return isTrunk(x) ? x.y + x.z : 0 }
export function basedOwn(x: readonly number[]): boolean { return isBased(x) ? x.based : false }
