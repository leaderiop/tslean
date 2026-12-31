// T-P6-770: a name that is a lone surrogate, in each place where a reason or a table of the oracle quotes it.
export const ok = (n: number): number => n + 1
export function fieldWithoutForm(o: { readonly "\ud800": bigint }): bigint { return o["\ud800"] }
export function chainToNull(o: { readonly "\ud800": number | null } | undefined): number | null | undefined { return o?.["\ud800"] }
export function throwsFunction(n: number): number { throw { "\ud800": (x: number) => x + n } }
type Tagged = { readonly k: "a"; readonly "\ud800": number } | { readonly k: "b"; readonly "\ud800": number }
export function beforeTheTag(t: Tagged): number { return t["\ud800"] }
type TagName = { readonly "\ud800": "a"; readonly n: number } | { readonly "\ud800": "b" }
export function byTagName(t: TagName): number { return t["\ud800"] === "a" ? t.n : 0 }
type TagValue = { readonly k: "\ud800"; readonly n: number } | { readonly k: "b" }
export function byTagValue(t: TagValue): number { return t.k === "b" ? 0 : t.n }
export const table = { "\ud800": (x: number): number => x + 1, b: (x: number): number => x }
export class Named {
  static "\ud800"(x: number): number { return x }
  get "\udc00"(): number { return 1 }
}
// The name of this member is the text that stands for a lone surrogate.
export class Spelled {
  static "\\u{D800}"(x: number): number { return x + 2 }
}
