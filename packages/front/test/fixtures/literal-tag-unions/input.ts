// T-P6-14: unions of object types discriminated by a common literal-typed property other than `_tag`/`kind`/`type`.

// The zod issue shape (`src/ZodError.ts`): discriminated by `code` (string literals).
export type Issue =
  | { code: "too_small"; minimum: number }
  | { code: "too_big"; maximum: number }
  | { code: "custom"; message: string }

export function issueBound(issue: Issue): number {
  if (issue.code === "too_small") return issue.minimum
  if (issue.code !== "too_big") return -1
  return issue.maximum
}

export function issueLabel(issue: Issue): string {
  switch (issue.code) {
    case "too_small":
      return "small " + issue.minimum
    case "too_big":
      return "big " + issue.maximum
    case "custom":
      return issue.message
  }
}

export function issueCode(issue: Issue): string {
  return issue.code
}

export function tooSmall(minimum: number): Issue {
  return { code: "too_small", minimum }
}

// The zod parse-result shape (`src/helpers/parseUtil.ts`): discriminated by `status`.
export type ParseResult =
  | { status: "valid"; value: number }
  | { status: "dirty"; value: number }
  | { status: "aborted" }

export function parsedValue(result: ParseResult): number {
  switch (result.status) {
    case "valid":
      return result.value
    case "dirty":
      return -result.value
    case "aborted":
      return 0
  }
}

export function isAborted(result: ParseResult): boolean {
  return result.status === "aborted"
}

export function dirty(value: number): ParseResult {
  return { status: "dirty", value }
}

// The zod safe-parse shape (`src/types.ts`): discriminated by the boolean `success`.
export type SafeParse = { success: true; data: number } | { success: false; error: string }

export function unwrap(result: SafeParse): number {
  if (result.success) return result.data
  return result.error.length
}

export function unwrapFailureFirst(result: SafeParse): number {
  if (result.success === false) return -result.error.length
  return result.data
}

export function unwrapNegated(result: SafeParse): number {
  if (result.success !== true) return result.error.length + 100
  return result.data * 2
}

export function successOf(result: SafeParse): boolean {
  return result.success
}

export function succeed(data: number): SafeParse {
  return { success: true, data }
}

export function failWith(error: string): SafeParse {
  return error === "" ? { success: false, error: "empty" } : { success: false, error }
}

export function switchSuccess(result: SafeParse): string {
  switch (result.success) {
    case true:
      return "ok " + result.data
    case false:
      return "error " + result.error
  }
}

// Two candidate tags (`level` and `mode`): the first by name, `level`, is the discriminant.
export type TwoTags = { mode: "x"; level: "one"; n: number } | { mode: "y"; level: "two" }

export function twoTagsN(t: TwoTags): number {
  return t.level === "one" ? t.n : 0
}

// A test on the candidate that was not chosen refuses.
export function byMode(t: TwoTags): number {
  return t.mode === "x" ? t.n : 0
}

// A conventional name still comes first: `kind` discriminates, although `code` would too.
export type KindFirst = { kind: "a"; code: "z"; x: number } | { kind: "b"; code: "y" }

export function kindFirst(k: KindFirst): number {
  return k.kind === "a" ? k.x : 1
}

// No discriminant: the tag is optional in a member.
export type OptionalTag = { state: "on"; n: number } | { state?: "off" }

export function optionalTag(o: OptionalTag): number {
  return o.state === "on" ? o.n : 0
}

// No discriminant: the same tag value in two members.
export type DuplicateTag = { state: "on"; n: number } | { state: "on"; m: string }

export function duplicateTag(d: DuplicateTag): number {
  return d.state === "on" ? 1 : 0
}

// No discriminant: a string literal in one member, a boolean literal in the other.
export type MixedTag = { ok: "yes"; n: number } | { ok: false }

export function mixedTag(m: MixedTag): number {
  return m.ok === false ? 0 : m.n
}

// No discriminant: a number literal is no tag (the TSIR union form carries strings and booleans).
export type NumberTag = { version: 1; a: string } | { version: 2; b: string }

export function numberTag(v: NumberTag): string {
  return v.version === 1 ? v.a : v.b
}

// No discriminant: a conventional name (`_tag`, always tried first) that is optional in a member.
export type OptionalConventional = { _tag: "a"; n: number } | { _tag?: "b" }

export function optionalConventional(o: OptionalConventional): number {
  return o._tag === "a" ? o.n : 0
}

// An option of a union value: through an optional chain, a property other than the discriminant is still a variant's,
// read only once the value is narrowed (refused by the translator, TSL-E500).
export function optionalMode(t: TwoTags | undefined): string | undefined {
  return t?.mode
}

// A narrowed boolean-tagged variant converted into a record that holds the tag as a `boolean` slot: the slot is the
// variant's own tag, known statically.
export function toFlat(u: SafeParse): number {
  if (u.success) {
    const r: { success: boolean; data: number } = u
    return r.data
  }
  return 0
}

// A record of another declaration, its own `success: true`, widened into a boolean-tagged union: the variant its tag
// names (`true`, holding `value` only) receives it, so no absent optional field is read. The `false` variant's optional
// `note` is not a path of this widening.
export interface SafeTrue {
  success: true
  value: number
}
export type SafeNoted = { success: true; value: number } | { success: false; error: string; note?: string }

export function injectTrue(r: SafeTrue): SafeNoted {
  return r
}

export function notedValue(u: SafeNoted): number {
  return u.success ? u.value : -1
}

export function injectRead(r: SafeTrue): number {
  const u: SafeNoted = r
  return notedValue(u)
}

// The same widening when the variant its own tag names has an optional field the source lacks: that variant is the
// only path, and reading its absent optional `extra` is an exactness finding (TSL-E305, refused). A tag that matched
// no variant would leave no path at all and drop the refusal.
export interface SafeCount {
  success: true
  count: number
}
export type SafeExtra = { success: true; count: number; extra?: string } | { success: false; error: string }

export function injectExtra(r: SafeCount): SafeExtra {
  return r
}

// The string arm of the same conversion: a narrowed string-tagged variant converted into a record that holds the tag
// as a `string` slot, under a conventional name (`_tag`) and under the chosen `code`.
export type Outcome = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }

export function toFlatTagged(u: Outcome): number {
  if (u._tag === "Ok") {
    const r: { _tag: string; data: number } = u
    return r.data
  }
  return -1
}

export function issueFlat(issue: Issue): number {
  if (issue.code === "too_small") {
    const r: { code: string; minimum: number } = issue
    return r.minimum
  }
  return 0
}
