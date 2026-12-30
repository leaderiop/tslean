/** T-P6-492: under `exactOptionalPropertyTypes` the checker reads such a field as one that can be `undefined`, though the second member allows none, in
 * `Yes & Maybe & Either` and not in `Either & Yes & Maybe`. The field and what reads it have one type. */
interface Yes { readonly f?: true }
interface Either { readonly f: boolean }
interface Maybe { readonly f?: boolean | undefined }
export function compared(n: number): number {
  const v: Yes & Either & Maybe = { f: true }
  const w: Maybe & Either & Yes = v
  return n + (v.f === undefined ? 1 : 2) + (w.f === undefined ? 10 : 20)
}
type Named = Either & Maybe & Yes
export function defaulted(n: number): boolean {
  const v: Named = { f: true }
  const f = v.f
  return (f ?? false) && n > 1
}
interface A { readonly f?: "a" }
interface AOrB { readonly f: "a" | "b" }
interface Texts { readonly f?: "a" | "b" | undefined }
/** Each order, whatever the checker reads. */
export function orders(n: number): number {
  const [a, b, c]: [Yes & Either & Maybe, Yes & Maybe & Either, Either & Yes & Maybe] = [{ f: true }, { f: true }, { f: true }]
  const [d, e, g]: [Either & Maybe & Yes, Maybe & Yes & Either, Maybe & Either & Yes] = [{ f: true }, { f: true }, { f: true }]
  return n + [a.f, b.f, c.f, d.f, e.f, g.f].filter((f) => f === true).length
}
export function text(n: number): number {
  const v: A & Texts & AOrB = { f: "a" }
  return n + (v.f ?? "none").length + (v.f === "a" ? 10 : 20)
}
interface One { readonly f?: 1 }
interface Num { readonly f: number }
interface Nums { readonly f?: number | undefined }
export function number(n: number): number {
  const v: One & Num & Nums = { f: 1 }
  return n + v.f
}
/** The argument of the type parameter holds `undefined`. */
function ofAny<T>(v: { readonly f: T | undefined } & { readonly f: T }, w: { readonly f: T } & { readonly f: T | undefined }): number {
  return (v.f === undefined ? 1 : 2) + (w.f === undefined ? 10 : 20)
}
export function argument(n: number): number {
  const s: string | undefined = n > 1 ? "s" : undefined
  return ofAny<string | undefined>({ f: s }, { f: s }) + 100 * ofAny<string>({ f: "s" }, { f: "s" })
}
