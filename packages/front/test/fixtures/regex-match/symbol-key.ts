// T-P6-44 review F1: a symbol-keyed member is no record field. The checker names it `__@<description>@<symbol id>`,
// whose id changes from run to run, so neither a declaration name nor a message may carry it (`symbolKeyOf`).

const KEY: unique symbol = Symbol("key")

// The lib's String#match protocol: an object type with a `[Symbol.match]` method (the structural path).
export function matchWith(s: string, matcher: { [Symbol.match](s: string): RegExpMatchArray | null }): number {
  return s.match(matcher)?.length ?? 0
}

// A declared interface with a member keyed by a program symbol (the collected-declaration path).
export interface Keyed {
  readonly [KEY]: number
  readonly n: number
}
export function keyedN(k: Keyed): number {
  return k.n
}

// An anonymous object type (the structural path), a union member (the union path) and an intersection member.
export function anonymousKeyed(k: { readonly [KEY]: number; readonly n: number }): number {
  return k.n
}
export type Tagged = { readonly kind: "a"; readonly [KEY]: number } | { readonly kind: "b" }
export function taggedKind(t: Tagged): string {
  return t.kind
}
export function bothKeyed(k: { readonly n: number } & { readonly [KEY]: number }): number {
  return k.n
}

// A string-keyed property spelled like the checker's late-bound name is a field, keeping its name.
export interface Spelled {
  readonly "__@key@1": number
}
export function spelled(s: Spelled): number {
  return s["__@key@1"]
}
