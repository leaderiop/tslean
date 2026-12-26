// T-P6-235: what neither spelling admits. `<form>Dot` and `<form>Key` are one read, refused by the same rule.
export function methodDot(x: number[]): boolean { return x.indexOf === undefined }
export function methodKey(x: number[]): boolean { return x["indexOf"] === undefined }
export function addedDot(x: number[]): boolean { return x.isEmpty }
export function addedKey(x: number[]): boolean { return x["isEmpty"] }
export function textAddedDot(x: string): number { return x.added }
export function textAddedKey(x: string): number { return x["added"] }
export function setAddedDot(x: Set<string>): number { return x.extra }
export function setAddedKey(x: Set<string>): number { return x["extra"] }
export function setMethodDot(x: Set<string>): boolean { return x.has === undefined }
export function setMethodKey(x: Set<string>): boolean { return x["has"] === undefined }
export function mapMethodDot(x: Map<string, number>): boolean { return x.get === undefined }
export function mapMethodKey(x: Map<string, number>): boolean { return x["get"] === undefined }
export function dateDot(x: Date): boolean { return x.getTime === undefined }
export function dateKey(x: Date): boolean { return x["getTime"] === undefined }
export function numberDot(x: number): boolean { return x.toFixed === undefined }
export function numberKey(x: number): boolean { return x["toFixed"] === undefined }
export function matchDot(s: string): number { const m = /a/.exec(s); return m === null ? 0 : m.index }
export function matchKey(s: string): number { const m = /a/.exec(s); return m === null ? 0 : m["index"] }
export function patternDot(): string { return /a/.source }
export function patternKey(): string { return /a/["source"] }
export function eitherDot(x: string | string[] | undefined): number | undefined { return x?.length }
export function eitherKey(x: string | string[] | undefined): number | undefined { return x?.["length"] }

// A string the program does not fix, or whose value is not what its type says.
export function typedKey(x: number[], k: "length"): number { return x[k] }
export function typedIndex(x: number[], k: "0"): number | undefined { return x[k] }
export function typedIndexes(x: number[], k: "0" | "1"): number | undefined { return x[k] }
export function typedText(x: string, k: "length"): number { return x[k] }
export function typedSet(x: Set<string>, k: "size"): number { return x[k] }
export function typedMap(x: Map<string, number>, k: "size"): number { return x[k] }
export function typedTuple(x: [number, string], k: "length"): number { return x[k] }
export function typedEither(x: string | string[], k: "length"): number { return x[k] }
export function mixedKey(x: number[], k: "length" | 0): number | undefined { return x[k] }
export function letKey(x: number[]): number { let k: "length" = "length"; return x[k] }
export function claimedKey(x: number[]): number { const k = "size" as string as "length"; return x[k] }
export function claimedIndex(x: [number, string]): string { const k = "0" as string as "1"; return x[k] }
export function claimedGlobal(): number { const k = "PI" as string as "E"; return Math[k] }
export function noMember(x: number[]): number | undefined { return x["NaN"] }

// A receiver, and a key, of a type the model refuses: the reason is the type's.
export function anyDot(x: number): number { return (x as any).length }
export function anyKey(x: number): number { return (x as any)["length"] }
export function anyIndex(x: number[], k: number): number | undefined { return x[k as any] }

// A key that is a number stays an index.
export function counted(x: number[], k: number): number | undefined { return x[k] }
export function counted01(x: string, k: 0 | 1): string | undefined { return x[k] }

// A text that is not the text of its number names a member, here a claimed one.
export function claimedMember(x: number[]): number { const q = (y: number[]): y is number[] & { readonly "01": number } => y.length > 1; return q(x) ? x["01"] : 0 }

// The keys of a plain object are its own, also of one that has the name of a global of the library.
export function shadowed(Math: { readonly PI: number }): number { return Math["PI"] }
export function plainAt(x: Record<string, number>): number | undefined { return x["0"] }
export function plainByText(x: Record<string, number>, k: string): number | undefined { return x[k] }
export function recordLength(x: { readonly length: number }): number { return x["length"] }
