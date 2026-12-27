// Two unions that share a member, told apart by `ok` and by `kind`; the member is an instance of a generic type.
export type Fail<T> = { readonly ok: false; readonly at: T; readonly kind: "io"; readonly note?: string }
export type Outcome<T> = { readonly ok: true; readonly value: T } | Fail<string>
export type Trouble = Fail<string> | { readonly kind: "net"; readonly n: number }
export function outcome(n: number): Outcome<number> { return n > 1 ? { ok: true, value: n } : n > 0 ? { ok: false, at: "x", kind: "io" } : { ok: false, at: "xyz", kind: "io", note: "ab" } }
export function trouble(n: number): Trouble | null { return n > 2 ? null : n > 1 ? { kind: "net", n } : { ok: false, at: "x", kind: "io", note: "abcd" } }
