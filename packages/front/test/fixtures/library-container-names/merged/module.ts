// The same from a module, by `declare global`, for every type whose values the library makes. `isEmpty` is a name Lean's own list and
// string types have.
import type { Option } from "effect"

declare global {
  interface ReadonlySet<T> { readonly extra: number }
  interface ReadonlyMap<K, V> { readonly extra: number }
  interface Array<T> { isEmpty: boolean; second(): T }
  interface ReadonlyArray<T> { readonly isEmpty: boolean }
  interface Based { readonly based: boolean }
  interface String extends Based { readonly isEmpty: boolean; readonly toBool: boolean }
  interface Number { readonly twice: number }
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
