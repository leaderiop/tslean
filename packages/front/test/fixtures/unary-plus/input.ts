// T-P6-30: unary `+` is ToNumber, the same model as `Number(x)` called as a function (T-P6-18).

export const plusString = (s: string): number => +s
export const numberString = (s: string): number => Number(s)
export const plusNumber = (n: number): number => +n
export const plusFlag = (b: boolean): number => +b
export const numberFlag = (b: boolean): number => Number(b)
export const plusLiteral = (): number => +"  12  "
export const plusLiteralNumber = (): number => +7

export enum Level { Low = "1", High = "2" }
export const plusLevel = (l: Level): number => +l

/** `@std/semver`'s `parse_range.ts` shape: a comparator built from regex groups with `+group`. */
export interface Groups { readonly major: string; readonly minor: string }
export const comparator = (g: Groups): { readonly major: number; readonly minor: number } => ({ major: +g.major, minor: +g.minor })

// --- refused: TSL-E214 at the `+`, naming the operand's kind ---------------------------------------------------------

export const plusRecord = (o: Groups): number => +o
export const plusArray = (xs: number[]): number => +xs
export const plusUnion = (x: string | number): number => +x
export const plusOptional = (s: string | undefined): number => +s

// --- refused by the type mapper: an operand whose type has no TSIR form keeps the mapper's own refusal -----------------

export const plusParsed = (s: string): number => +JSON.parse(s)
export const plusUnknown = (s: string): number => +(s as unknown)

// --- refused inside the operand: the operand's own refusal, located at the operand, reported once -------------------

export const plusBitNot = (n: number): number => +~n
export const plusRegexSource = (): number => +/a/.source
