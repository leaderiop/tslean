// The same from a module, by `declare global`, for every type whose values the library makes. `isEmpty` is a name Lean's own list and
// string types have.
import type * as Option from "effect/Option"

declare global {
  interface ReadonlySet<T> { readonly extra: number; readonly size: number }
  interface ReadonlyMap<K, V> { readonly extra: number }
  interface Array<T> { isEmpty: boolean; second(): T }
  interface ListBased { readonly listed: boolean }
  interface ReadonlyArray<T> extends ListBased { readonly isEmpty: boolean }
  interface Based { readonly based: boolean }
  interface String extends Based { readonly isEmpty: boolean; readonly toBool: boolean }
  interface Number { readonly twice: number; readonly length: number }
  interface Boolean { readonly flipped: boolean }
  interface BigInt { readonly half: number }
  interface Object { readonly own: number }
  interface RegExp { readonly marked: boolean }
  interface Date { readonly mark: number }
  interface RegExpMatchArray { readonly marked: boolean }
  interface QueuingStrategyInit { readonly wide: number }
}

interface Rec { readonly a: number }
type Tagged = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
class Pt {
  readonly x: number
  constructor(x: number) { this.x = x }
  get doubled(): number { return this.x * 2 }
  get quadrupled(): number { return this.doubled * 2 }
  get added(): number { return this.own }
}

export function readonlySetSize(x: ReadonlySet<string>): boolean { return x.size >= 0 }
export function readonlyMapSize(x: ReadonlyMap<string, number>): boolean { return x.size >= 0 }
export function arrayLength(x: number[]): number { return x.length }
export function arrayCall(x: number[]): string { return x.join() }
export function tupleLength(x: readonly [number, string]): number { return x.length }
export function textLength(x: string): number { return x.length }
export function textOption(x: string | undefined): number | undefined { return x?.length }
export function recordField(x: Rec): number { return x.a }
export function recordOption(x: Rec | undefined): number | undefined { return x?.a }
export function taggedField(x: Tagged): number { return x.n }
export function taggedTag(x: Tagged): string { return x.k }
export function instanceField(x: Pt): number { return x.x }
// A record the library declares and the program adds a field to: every field is the record's.
export function libraryRecord(x: QueuingStrategyInit): number { return x.wide }

export function libraryRecordOption(x: QueuingStrategyInit | undefined): number | undefined { return x?.wide }
// A member the program's or a package's type declares, which is no field of a record: a get accessor, the tag of a union.
export function accessor(): number { return new Pt(1).doubled }
export function packageTag(x: Option.Option<number>): string { return x._tag }
export function accessorOption(x: Pt | undefined): number | undefined { return x?.doubled }

export function plainField(x: Record<string, number>): number | undefined { return x.a }

// The model holds a regular expression and a match by what the library alone declares (as a `Date`, EL-COMP-007 realm.7).
export function pattern(x: RegExp): number { return 1 }
export function dateUnion(x: string | Date): number { return 1 }
export function matchCount(x: RegExpMatchArray): number { return x.length }

export function readonlySetExtra(x: ReadonlySet<string>): number { return x.extra }
export function readonlyMapExtra(x: ReadonlyMap<string, number>): number { return x.extra }
export function arrayExtra(x: number[]): boolean { return x.isEmpty }
export function arrayOptionExtra(x: readonly number[] | undefined): boolean { return x?.isEmpty ?? false }
export function tupleExtra(x: readonly [number, string]): boolean { return x.isEmpty }
export function textExtra(x: string): boolean { return x.isEmpty }
export function literalExtra(x: "a"): boolean { return x.isEmpty }
export function numberExtra(x: number): number { return x.twice }
export function booleanExtra(x: boolean): boolean { return x.flipped }
export function bigintExtra(x: bigint): number { return x.half }
export function recordExtra(x: Rec): number { return x.own }
export function recordOptionExtra(x: Rec | undefined): number | undefined { return x?.own }
export function taggedExtra(x: Tagged): number { return x.own }
export function instanceExtra(x: Pt): number { return x.own }
export function plainExtra(x: Record<string, number>): number { return x.own }

// A primitive has no member of its own, whatever holds it: a union of literals, an enum, a tag, a key. `toBool` is a name the
// model's string has.
type Lit = "a" | "b"
enum Color { Red = "red", Blue = "blue" }
enum Single { Only = "only" }
interface Held { readonly l: Lit; readonly r: Rec }
export function unionLength(x: Lit): number { return x.length }
export function unionOptionLength(x: Lit | undefined): number | undefined { return x?.length }
export function enumLength(x: Color): number { return x.length }
export function heldLength(x: Held): number { return x.l.length }
export function tagLength(x: Tagged): number { return x.k.length }
export function keyLength(x: keyof Rec | "b"): number { return x.length }
export function elementLength(xs: readonly Lit[]): readonly number[] { return xs.map((x) => x.length) }

export function unionExtra(x: Lit): boolean { return x.toBool }
export function unionOptionExtra(x: Lit | undefined): boolean | undefined { return x?.toBool }
export function unionNullExtra(x: Lit | null): boolean | undefined { return x?.toBool }
export function unionAssertedExtra(x: Lit | undefined): boolean { return x!.toBool }
export function enumExtra(x: Color): boolean { return x.toBool }
export function enumOptionExtra(x: Color | undefined): boolean | undefined { return x?.toBool }
export function enumMemberExtra(x: Color.Red): boolean { return x.toBool }
export function singleEnumExtra(x: Single): boolean { return x.toBool }
export function heldExtra(x: Held): boolean { return x.l.toBool }
export function elementExtra(xs: readonly Lit[]): readonly boolean[] { return xs.map((x) => x.toBool) }
export function loopExtra(xs: readonly Color[]): number { let n = 0; for (const x of xs) if (x.toBool) n++; return n }
export function tagExtra(x: Tagged): boolean { return x.k.toBool }
export function keyExtra(x: keyof Rec | "b"): boolean { return x.toBool }
export function castExtra(x: string): boolean { return (x as Lit).toBool }
export function chosenExtra(x: Lit, b: boolean): boolean { return (b ? x : "b").toBool }
export function templateExtra(x: `a${string}`): boolean { return x.toBool }
// The same of a member that another interface of the program gives `String`, and of one of `Object`.
export function inheritedExtra(x: Lit): boolean { return x.based }
export function inheritedTextExtra(x: string): boolean { return x.based }
export function inheritedEnumExtra(x: Color): boolean { return x.based }
// One member of the union has the library's own `length`, the other the one the program adds.
export function mixedExtra(x: string | number): number { return x.length }
export function unionObjectExtra(x: Lit): number { return x.own }

// One member of the union has the member of its own, the other has the one of `Object`.
type Half = { readonly k: "a"; readonly own: number } | { readonly k: "b"; readonly n: number }
export function halfNarrowed(x: Half): number { return x.k === "a" ? x.own : 0 }
export function halfExtra(x: Half): number { return x.own }
export function patternHalfExtra(x: Half): number { const { own } = x; return own }

// A destructuring reads the fields of the record, its tag among them, and no member of `Object`.
type Paired = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
export function fieldPattern(x: Held): number { const { l, r: { a } } = x; return l.length + a }
export function tagPattern({ k, n }: Tagged): string { return k + String(n) }
export function narrowedPattern(x: Paired): string { if (x.k === "a") { const { k } = x; return k } const { k, s } = x; return k + s }
export function libraryPattern({ wide }: QueuingStrategyInit): number { return wide }

export function patternExtra(x: Rec): number { const { own } = x; return own }
export function patternRenamedExtra(x: Rec): number { const { own: q } = x; return q }
export function patternQuotedExtra(x: Rec): number { const { "own": q } = x; return q }
export function patternLetExtra(x: Rec): number { let { own } = x; own += 1; return own }
export function patternParameterExtra({ own }: Rec): number { return own }
export function patternCallbackExtra(xs: readonly Rec[]): readonly number[] { return xs.map(({ own }) => own) }
export function patternNestedExtra(x: Held): number { const { r: { own } } = x; return own }
export function patternElementExtra(xs: readonly [Rec, number]): number { const [{ own }] = xs; return own }
export function patternTaggedExtra(x: Paired): number { const { own } = x; return own }
export function patternLibraryMember(x: Rec): number { const { toString } = x; return 1 }

// An intersection has the members any of its constituents declares, and no member the program adds to the library's. The last
// three declare a member under the name of an added one, at a type the added one is not of (else the claim narrows nothing).
type Open = { readonly date: number; readonly time: number } | { readonly date: number } | { readonly time: number }
type Z = { readonly z: number }
const isTextZ = (x: string): x is string & Z => x !== ""
const isLitZ = (x: Lit): x is Lit & Z => x === "a"
const isListZ = (x: readonly number[]): x is readonly number[] & Z => x.length > 0
const isPairZ = (x: readonly [number, string]): x is readonly [number, string] & Z => x[0] > 0
const isSetZ = (x: ReadonlySet<string>): x is ReadonlySet<string> & Z => x.size > 0
const isOpenZ = (x: Open): x is Open & Z => "date" in x
const isRecZ = (x: Rec): x is Rec & Z => x.a > 0
const isTextOwn = (x: string): x is string & { readonly own: 1 } => x !== ""
const isListOwn = (x: readonly number[]): x is readonly number[] & { readonly own: 1 } => x.length > 0
const isOpenOwn = (x: Open): x is Open & { readonly own: 1 } => "date" in x
export function textDeclared(x: string): number { return isTextZ(x) ? x.z : 0 }
export function litDeclared(x: Lit): number { return isLitZ(x) ? x.z : 0 }
export function listDeclared(x: readonly number[]): number { return isListZ(x) ? x.z : 0 }
export function pairDeclared(x: readonly [number, string]): number { return isPairZ(x) ? x.z : 0 }
export function setDeclared(x: ReadonlySet<string>): number { return isSetZ(x) ? x.z : 0 }
export function openDeclared(x: Open): number { return isOpenZ(x) ? x.z : 0 }
export function openChosenDeclared(x: Open, y: Open, b: boolean): number { return isOpenZ(x) && isOpenZ(y) ? (b ? x : y).z : 0 }
export function recDeclared(x: Rec): number { return isRecZ(x) ? x.z : 0 }
export function textOwnDeclared(x: string): number { return isTextOwn(x) ? x.own : 0 }
export function listOwnDeclared(x: readonly number[]): number { return isListOwn(x) ? x.own : 0 }
export function openOwnDeclared(x: Open): number { return isOpenOwn(x) ? x.own : 0 }
export function textBothLength(x: string): number { return isTextZ(x) ? x.length : 0 }
export function listBothLength(x: readonly number[]): number { return isListZ(x) ? x.length : 0 }

export function textBothExtra(x: string): boolean { return isTextZ(x) ? x.toBool : false }
export function textBothOwn(x: string): number { return isTextZ(x) ? x.own : 0 }
export function litBothExtra(x: Lit): boolean { return isLitZ(x) ? x.toBool : false }
export function listBothExtra(x: readonly number[]): boolean { return isListZ(x) ? x.isEmpty : false }
export function listBothOwn(x: readonly number[]): number { return isListZ(x) ? x.own : 0 }
export function pairBothExtra(x: readonly [number, string]): boolean { return isPairZ(x) ? x.isEmpty : false }
export function setBothExtra(x: ReadonlySet<string>): number { return isSetZ(x) ? x.extra : 0 }
export function openBothOwn(x: Open): number { return isOpenZ(x) ? x.own : 0 }
export function recBothOwn(x: Rec): number { return isRecZ(x) ? x.own : 0 }

// A type of the program that extends a library's type has what it declares, and inherits what the program adds to the library's as
// added: through a second interface, a generic one, an alias, a namespace, a merged declaration, or a mapped type that copies it.
interface MyText extends String { readonly z: number }
interface MyTextDeep extends MyText { readonly y: number }
interface MyTextOwn extends String { readonly toBool: true; readonly z: number }
interface MyTextOwnDeep extends MyTextOwn { readonly y: number }
interface OwnBool { readonly toBool: boolean }
interface TextThenBool extends String, OwnBool { readonly z: number }
interface BoolThenText extends OwnBool, String { readonly z: number }
interface MyMerged extends String { readonly z: number }
interface MyMerged { readonly y: number }
namespace MyMerged { export interface Inner extends String { readonly z: number } }
type TextAlias = String & Z
interface ViaAlias extends TextAlias { readonly y: number }
interface ViaPick extends Pick<String, "toBool"> { readonly z: number }
type Copy<T> = { readonly [K in keyof T]: T[K] }
type When<T> = T extends string ? MyText : Z
interface MyList<T> extends ReadonlyArray<T> { readonly z: number }
interface MyListDeep<T> extends MyList<T> { readonly y: T }
interface MyPair extends Readonly<[number, string]> { readonly z: number }
interface MyGroup extends ReadonlySet<string> { readonly z: number }
interface MyObject extends Object { readonly z: number }
interface MyPt extends Pt { readonly z: number }
const isMyText = (x: string): x is string & MyText => x !== ""
const isMyLit = (x: Lit): x is Lit & MyText => x === "a"
const isMyLitDeep = (x: Lit): x is Lit & MyTextDeep => x === "a"
const isMyLitOwn = (x: Lit): x is Lit & MyTextOwn => x === "a"
const isMyLitOwnDeep = (x: Lit): x is Lit & MyTextOwnDeep => x === "a"
const isTextThenBool = (x: Lit): x is Lit & TextThenBool => x === "a"
const isBoolThenText = (x: Lit): x is Lit & BoolThenText => x === "a"
const isMerged = (x: Lit): x is Lit & MyMerged => x === "a"
const isInner = (x: Lit): x is Lit & MyMerged.Inner => x === "a"
const isViaAlias = (x: Lit): x is Lit & ViaAlias => x === "a"
const isViaPick = (x: Lit): x is Lit & ViaPick => x === "a"
const isPicked = (x: Lit): x is Lit & Pick<MyText, "toBool" | "z"> => x === "a"
const isPickedOther = (x: readonly number[]): x is readonly number[] & Pick<String, "toBool"> & Z => x.length > 0
const isCopied = (x: Lit): x is Lit & Copy<MyText> => x === "a"
const isWhen = (x: Lit): x is Lit & When<string> => x === "a"
const isKeyed = (x: Lit): x is Lit & Record<"toBool", true> => x === "a"
const isBasedZ = (x: Lit): x is Lit & Based & Z => x === "a"
const isEitherZ = (x: Lit): x is Lit & (MyText | MyTextOwn) => x === "a"
const isMyList = (x: readonly number[]): x is MyList<number> => x.length > 0
const isMyListDeep = (x: readonly number[]): x is MyListDeep<number> => x.length > 0
const isMyPair = (x: readonly [number, string]): x is readonly [number, string] & MyPair => x[0] > 0
const isMyGroup = (x: ReadonlySet<string>): x is ReadonlySet<string> & MyGroup => x.size > 0
const isMyObject = (x: Lit): x is Lit & MyObject => x === "a"
const isMyPt = (x: Rec): x is Rec & MyPt => x.a > 0
export function heirText(x: string): number { return isMyText(x) ? x.z + x.length : 0 }
export function heirLit(x: Lit): number { return isMyLit(x) ? x.z : 0 }
export function heirDeep(x: Lit): number { return isMyLitDeep(x) ? x.z + x.y : 0 }
export function heirOwn(x: Lit): boolean { return isMyLitOwn(x) ? x.toBool : false }
export function heirOwnDeep(x: Lit): boolean { return isMyLitOwnDeep(x) ? x.toBool : false }
export function heirTextThenBool(x: Lit): boolean { return isTextThenBool(x) ? x.toBool : false }
export function heirBoolThenText(x: Lit): boolean { return isBoolThenText(x) ? x.toBool : false }
export function heirPicked(x: Lit): number { return isPicked(x) ? x.z : 0 }
export function heirViaPick(x: Lit): number { return isViaPick(x) ? x.z : 0 }
export function heirKeyed(x: Lit): boolean { return isKeyed(x) ? x.toBool : false }
export function heirList(x: readonly number[]): number { return isMyList(x) ? x.z + x.length : 0 }
export function heirListDeep(x: readonly number[]): number { return isMyListDeep(x) ? x.z + x.y : 0 }
export function heirPair(x: readonly [number, string]): number { return isMyPair(x) ? x.z : 0 }
export function heirGroup(x: ReadonlySet<string>): number { return isMyGroup(x) ? x.z + x.size : 0 }
export function heirObject(x: Lit): number { return isMyObject(x) ? x.z : 0 }
export function heirPt(x: Rec): number { return isMyPt(x) ? x.x + x.z : 0 }

export function heirTextExtra(x: string): boolean { return isMyText(x) ? x.toBool : false }
export function heirTextOption(x: string | undefined): boolean | undefined { return x !== undefined && isMyText(x) ? x?.toBool : undefined }
export function heirLitExtra(x: Lit): boolean { return isMyLit(x) ? x.toBool : false }
export function heirLitBased(x: Lit): boolean { return isMyLit(x) ? x.based : false }
export function heirDeepExtra(x: Lit): boolean { return isMyLitDeep(x) ? x.toBool : false }
export function heirOwnBased(x: Lit): boolean { return isMyLitOwnDeep(x) ? x.based : false }
export function heirMergedExtra(x: Lit): boolean { return isMerged(x) ? x.toBool : false }
export function heirInnerExtra(x: Lit): boolean { return isInner(x) ? x.toBool : false }
export function heirViaAliasExtra(x: Lit): boolean { return isViaAlias(x) ? x.toBool : false }
export function heirViaPickExtra(x: Lit): boolean { return isViaPick(x) ? x.toBool : false }
export function heirPickedExtra(x: Lit): boolean { return isPicked(x) ? x.toBool : false }
export function heirPickedOtherExtra(x: readonly number[]): boolean { return isPickedOther(x) ? x.toBool : false }
export function heirCopiedExtra(x: Lit): boolean { return isCopied(x) ? x.toBool : false }
export function heirWhenExtra(x: Lit): boolean { return isWhen(x) ? x.toBool : false }
export function heirBasedExtra(x: Lit): boolean { return isBasedZ(x) ? x.based : false }
export function heirEitherExtra(x: Lit): boolean { return isEitherZ(x) ? x.toBool : false }
export function heirListExtra(x: readonly number[]): boolean { return isMyList(x) ? x.isEmpty : false }
export function heirListDeepExtra(x: readonly number[]): boolean { return isMyListDeep(x) ? x.isEmpty : false }
export function heirListBased(x: readonly number[]): boolean { return isMyList(x) ? x.listed : false }
export function heirPairExtra(x: readonly [number, string]): boolean { return isMyPair(x) ? x.isEmpty : false }
export function heirGroupExtra(x: ReadonlySet<string>): number { return isMyGroup(x) ? x.extra : 0 }
export function heirObjectExtra(x: Lit): number { return isMyObject(x) ? x.own : 0 }
export function heirPtExtra(x: Rec): number { return isMyPt(x) ? x.own : 0 }

// The same of a type a package declares: `isSome` and `isNone` are names the model's option has.
interface OptionBased { readonly isNone: boolean }
declare module "effect/Option" {
  interface None<out A> extends OptionBased { readonly isSome: boolean }
  interface Some<out A> extends OptionBased { readonly isSome: boolean }
}
interface MySome extends Option.Some<number> { readonly z: number }
const isOptionZ = (x: Option.Option<number>): x is Option.Option<number> & Z => x._tag === "Some"
const isMySome = (x: Option.Option<number>): x is MySome => x._tag === "Some"
export function optionDeclared(x: Option.Option<number>): number { return isOptionZ(x) ? x.z : 0 }
export function optionHeir(x: Option.Option<number>): number { return isMySome(x) ? x.z + x.value : 0 }
export function optionExtra(x: Option.Option<number>): boolean { return x.isSome }
export function optionBasedExtra(x: Option.Option<number>): boolean { return x.isNone }
export function optionClaimExtra(x: Option.Option<number>): boolean { return isOptionZ(x) ? x.isSome : false }
export function optionHeirExtra(x: Option.Option<number>): boolean { return isMySome(x) ? x.isSome : false }
export function optionHeirBased(x: Option.Option<number>): boolean { return isMySome(x) ? x.isNone : false }
