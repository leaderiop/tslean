// a value that the program says is there, and is not: Node throws at the next member
interface A { readonly b?: { readonly c: number }; readonly l: readonly { readonly n: number }[]; readonly m: ReadonlyMap<string, { readonly n: number }>; readonly s?: string }
export function a1(o: A | undefined): number | undefined { return o?.b!.c }
export function a2(o: A | undefined): number | undefined { return o?.l[0]!.n }
export function a3(o: A | undefined): number | undefined { return o?.m.get("k")!.n }
export function a4(o: A | undefined): number | undefined { return o?.l.find((x) => x.n > 1)!.n }
export function a5(o: A | undefined): number | undefined { return o?.l.at(0)!.n }
export function a6(o: A | undefined): number | undefined { return o?.s!.length }
export function a7(o: A | undefined): string | undefined { return o?.s!.trim() }
export function a8(o: A | undefined): number | undefined { return (o?.b)!.c }
export function a9(o: A | undefined): boolean { return o?.b!.c === undefined }
export function b1(o: { readonly p?: A } | undefined): number | undefined { return o?.p?.b!.c }
export function b2(o: { readonly p?: A } | undefined): number | undefined { return o?.p!.b?.c }
export function b3(o: { readonly p?: A } | undefined): number { return o?.p!.b?.c ?? 7 }
export function b4(xs: readonly number[]): number { return xs[0]! }
export function b5(xs: readonly number[]): boolean { return xs[0]! === undefined }
export function b6(s: string | null): string { return `${s!}` }
export function b7(s: string | undefined): boolean { return s! === "a" }
export function b8(o: A | undefined): string { try { return String(o?.b!.c === undefined) } catch { return "threw" } }
export function b9(s: string | undefined): string { const t = s!; return typeof t }
