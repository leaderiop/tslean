// T-P6-224: the type each arm of a read by a union key reads its field at, not narrowed and after each test.
export type K = "a" | "b"
interface H { readonly a: unknown; readonly b: unknown }
/** One field is no `unknown` value, and it may be absent. */
type Union = { readonly a: unknown; readonly b: string | undefined }

export function whole(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] }
export function text(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; return typeof t[k] === "string" ? t[k] : "" }
export function notUndefined(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== undefined ? t[k] : 0 }
export function notNull(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== null ? t[k] : 0 }
export function absent(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] === undefined ? t[k] : 0 }
export function size(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].length : 0 }
export function mapped(k: K, v: unknown): string[] { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }

export function mixedText(k: K, v: unknown, s: string | undefined): string { const t: Union = { a: v, b: s }; return typeof t[k] === "string" ? t[k] : "" }
export function mixedNumber(k: K, v: unknown, s: string | undefined): number { const t: Union = { a: v, b: s }; return typeof t[k] === "number" ? t[k] : 0 }
export function mixedAbsent(k: K, v: unknown, s: string | undefined): unknown { const t: Union = { a: v, b: s }; return t[k] === undefined ? t[k] : 0 }
export function mixedMapped(k: K, v: unknown, xs: readonly unknown[]): string[] { const t: { readonly a: unknown; readonly b: readonly unknown[] } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
/** The type of a function says no kind, alone or beside `undefined`: the arm stays, for the translator to refuse. */
export function undecided(k: K, v: unknown): string { const t: { readonly a: unknown; readonly b: () => string } = { a: v, b: () => "x" }; return typeof t[k] === "string" ? t[k] : "" }
export function undecidedMember(k: K, v: unknown, f: (() => string) | undefined): unknown { const t: { readonly a: unknown; readonly b: (() => string) | undefined } = { a: v, b: f }; return t[k] === undefined ? t[k] : 0 }

// No field is `unknown`: an arm is narrowed in the same way.
export function plainText(k: K, s: string | undefined): string { const t: { readonly a: string | undefined; readonly b: number } = { a: s, b: 1 }; return typeof t[k] === "string" ? t[k] : "" }
export function plainMember(k: K, s: string | number | undefined): number { const t: { readonly a: string | number | undefined; readonly b: boolean } = { a: s, b: true }; return typeof t[k] === "number" ? t[k] : 0 }
export function plainNil(k: K, s: string | null | undefined): null | string { const t: { readonly a: string | null | undefined; readonly b: number } = { a: s, b: 1 }; return t[k] === null ? t[k] : "" }
export function plainWhole(k: K, s: string | undefined): string | number | undefined { const t: { readonly a: string | undefined; readonly b: number } = { a: s, b: 1 }; return t[k] }
export function chainedNil(k: K, s: string | null): string | null | undefined { const t = { a: s, b: undefined } as { readonly a: string | null; readonly b: undefined } | undefined; return t?.[k] }
/** A field that holds `undefined` itself has one absent value under `?.`. */
export function chained(k: K, s: string | undefined): string | undefined { const t = { a: s, b: "b" } as { readonly a: string | undefined; readonly b: string } | undefined; return t?.[k] }
