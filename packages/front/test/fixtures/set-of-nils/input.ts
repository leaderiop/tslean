// T-P6-168: sets whose element type no `TsLean.JsKey` constructor holds are refused where the type is mapped; the test
// runs each of them in Node on a set the model cannot hold.
export function spreadUndefined(s: Set<undefined>): (number | undefined)[] { return [...s] }
export function spreadLocal(s: Set<undefined>): number { const xs = [...s]; return xs.length }
export function loopNull(s: ReadonlySet<null>): number { let n = 0; for (const x of s) n++; return n }
export function loopOption(s: ReadonlySet<number | undefined>): number { let n = 0; for (const x of s) n++; return n }
export function spreadNullable(s: Set<string | null>): number { const xs = [...s]; return xs.length }
export function spreadBothNils(s: Set<number | undefined | null>): number { const xs = [...s]; return xs.length }
export function spreadBigint(s: ReadonlySet<bigint>): number { const xs = [...s]; return xs.length }

// An alias's target is mapped from its syntax, another path than a parameter's type.
export type Nils = Set<undefined>
export type Options = ReadonlySet<number | undefined>
export function throughAlias(s: Nils): number { const xs = [...s]; return xs.length }
export function throughOptionAlias(s: Options): number { const xs = [...s]; return xs.length }

export interface Box { readonly s: ReadonlySet<undefined> }
export function throughField(b: Box): number { let n = 0; for (const x of b.s) n++; return n }

const count = <T>(s: ReadonlySet<T>): number => { let n = 0; for (const x of s) n++; return n }
export function throughGeneric(s: ReadonlySet<undefined>): number { return count(s) }

export function built(): number { return new Set([undefined]).size }

// Sets a `JsKey` holds.
export enum Level { Low = "low", High = "high" }
export type Strings = Set<string>
export function keptString(s: Set<string>): number { const xs = [...s]; return xs.length }
export function keptNumber(s: ReadonlySet<number>): number { const xs = [...s]; return xs.length }
export function keptBoolean(s: Set<boolean>): number { const xs = [...s]; return xs.length }
export function keptEnum(s: Set<Level>): number { const xs = [...s]; return xs.length }
export function keptLiteral(s: Set<"a">): number { const xs = [...s]; return xs.length }
export function keptLiterals(s: Set<"a" | "b">): number { const xs = [...s]; return xs.length }
export function keptTemplate(s: Set<`x${string}`>): number { const xs = [...s]; return xs.length }
export function keptAlias(s: Strings): number { const xs = [...s]; return xs.length }
export function keptOptionalSet(s: Set<string> | undefined): number { return s === undefined ? 0 : s.size }

// A set of objects keeps the refusal of R-Identity.
export interface Point { readonly x: number }
export function objects(s: Set<Point>): number { const xs = [...s]; return xs.length }

// An element type that is refused itself keeps its own code.
export type Symbols = Set<symbol>
export function symbols(s: ReadonlySet<symbol>): number { return s.size }
