/** T-P6-205: enums the module refuses for a number, beside string enums that share a name with one of their members, or with
 * one of them. */

export enum Num { A = 1 }
export enum Mixed { A = 1, C = "c", Named = 2 }

/** One member: the checker gives a type of the enum the member as its symbol. */
export enum One { A = "one" }
export enum OneC { C = "one-c" }
export enum Two { A = "x", B = "y" }
/** A member named as a refused enum, and an enum named as a member of one. */
export enum Holder { Num = "holds", Other = "other" }
export enum Named { Z = "z", Y = "y" }
/** The enum of a namespace, of the name and the member names of the refused one. */
export declare namespace Inner { enum Mixed { A = "ia", C = "ic" } }

/** Members, and an alias of a namespace, named as the library's containers; and an enum of such a name. */
export enum Kind { Record = "record", Array = "array" }
export declare namespace Inner { type Map = string }
enum Set { A = 1 }

/** Refused enums whose symbol has another declaration too, a namespace before or after the enum. */
export declare namespace Before { type T = string }
export enum Before { A = 1, C = "c" }
export enum After { A = 1, C = "c" }
export declare namespace After { type T = string }

export interface HasOne { readonly one: One }
export type AliasOne = One
export type AliasTwoA = Two.A
export type AliasInnerC = Inner.Mixed.C

export type AliasRecord = Kind.Record
export type AliasInnerMap = Inner.Map
/** The library's own `Record`, read from its written arguments. */
export type AliasKeys = Record<"a" | "b", number>

export function one(x: One): boolean { return x === "one" }
export function oneOption(x: One | undefined): boolean { return x === "one" }
export function oneMember(x: One.A): boolean { return x === "one" }
export function oneUnion(x: One | "z"): boolean { return x === "z" }
export function oneList(x: readonly One[]): number { return x.length }
export function oneKeys(x: ReadonlySet<One>): number { return x.size }
export function oneField(x: HasOne): boolean { return x.one === "one" }
export function oneAlias(x: AliasOne): boolean { return x === "one" }
export function oneC(x: OneC): boolean { return x === "one-c" }
export function twoMember(x: Two.A): boolean { return x === "x" }
export function twoAlias(x: AliasTwoA): boolean { return x === "x" }
export function holderMember(x: Holder.Num): boolean { return x === "holds" }
export function named(x: Named): boolean { return x === "z" }
export function innerMember(x: Inner.Mixed.C): boolean { return x === "ic" }
export function innerUnion(x: Inner.Mixed.C | "z"): boolean { return x === "z" }
export function innerAlias(x: AliasInnerC): boolean { return x === "ic" }

export function recordAlias(x: AliasRecord): boolean { return x === "record" }
export function keysAlias(x: AliasKeys): number { return x.a }
export function innerMapAlias(x: AliasInnerMap): number { return x.length }

export interface HasNum { readonly num: Num }
export type AliasNum = Num
export type AliasMixedC = Mixed.C
export type AliasSet = Set

export function num(x: Num): boolean { return x === 1 }
export function numMember(x: Num.A): boolean { return x === 1 }
export function numOption(x: Num | undefined): boolean { return x === undefined }
export function numField(x: HasNum): boolean { return x.num === 1 }
export function numAlias(x: AliasNum): boolean { return x === 1 }
export function setAlias(x: AliasSet): boolean { return x === 1 }
export function mixed(x: Mixed): boolean { return x === "c" }
export function mixedMember(x: Mixed.C): boolean { return x === "c" }
export function mixedNumber(x: Mixed.Named): boolean { return x === 2 }
export function mixedUnion(x: Mixed.C | "z"): boolean { return x === "z" }
export function mixedAlias(x: AliasMixedC): boolean { return x === "c" }
export function before(x: Before): boolean { return x === "c" }
export function beforeUnion(x: Before.C | "z"): boolean { return x === "z" }
export function after(x: After): boolean { return x === "c" }
export function afterUnion(x: After.C | "z"): boolean { return x === "z" }
