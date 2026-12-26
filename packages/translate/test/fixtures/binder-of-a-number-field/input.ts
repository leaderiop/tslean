// A field whose name starts with a digit, or holds what a Lean identifier cannot, read where the emission binds a name made
// from the field's: after a test that narrowed it (T-P6-247). Each `runs…` calls the functions above it on both sides of
// the test.

// --- a nil ----------------------------------------------------------------------------------------------------------------
export const digit = (t: { readonly 0: string | undefined }): string => (t[0] !== undefined ? t[0] : "no")
export const digitNull = (t: { readonly 0: string | null }): string => (t[0] !== null ? t[0] : "no")
export const digitBoth = (t: { readonly 0: string | null | undefined }): string => (t[0] !== null && t[0] !== undefined ? t[0] : "no")
export const digitOneNil = (t: { readonly 0: string | null | undefined }): string => (t[0] !== undefined ? (t[0] ?? "null") : "no")
export const digitText = (t: { readonly "0": string | undefined }): string => (t["0"] !== undefined ? t["0"] : "no")
export const digitTruthy = (t: { readonly 0: string | undefined }): string => (t[0] ? t[0] : "no")
export const digitAnd = (t: { readonly 0: string | undefined }): boolean => t[0] !== undefined && t[0].length === 1
export const digitIf = (t: { readonly 0: string | undefined }): string => {
  if (t[0] === undefined) return "no"
  return t[0]
}
export const inLoop = (t: { readonly 0: string | undefined }): string => {
  let out = ""
  for (const n of [1, 2]) if (t[0] !== undefined) out += t[0] + (n === 1 ? "," : "")
  return out
}
export const inCallback = (t: { readonly 0: string | undefined }): string => {
  const read = (): string => (t[0] !== undefined ? t[0] : "no")
  return read() + read()
}
export const runsNil = (): readonly string[] =>
  [
    digit({ 0: "a" }), digit({ 0: undefined }), digitNull({ 0: "a" }), digitNull({ 0: null }), digitBoth({ 0: "a" }), digitBoth({ 0: null }), digitBoth({ 0: undefined }),
    digitOneNil({ 0: "a" }), digitOneNil({ 0: null }), digitOneNil({ 0: undefined }), digitText({ "0": "a" }), digitText({ "0": undefined }), digitTruthy({ 0: "a" }), digitTruthy({ 0: "" }),
    digitAnd({ 0: "a" }) ? "one" : "other", digitAnd({ 0: "ab" }) ? "one" : "other", digitIf({ 0: "a" }), digitIf({ 0: undefined }),
    inLoop({ 0: "a" }), inLoop({ 0: undefined }), inCallback({ 0: "a" }), inCallback({ 0: undefined }),
  ]

// --- an optional field, and a chain ---------------------------------------------------------------------------------------
export const optional = (t: { readonly 0?: string }): string => (t[0] !== undefined ? t[0] : "no")
export const optionalUndefined = (t: { readonly 0?: string | undefined }): string => (t[0] !== undefined ? t[0] : "no")
export const optionalUnion = (t: { readonly 0?: string | number }): string => (typeof t[0] === "string" ? t[0] : "no")
export const chain = (t: { readonly 0: string | undefined } | undefined): string => (t?.[0] !== undefined ? t[0] : "no")
export const chainDeep = (t: { readonly 0: { readonly 1: string | undefined } | null }): string => (t[0]?.[1] !== undefined ? t[0][1] : "no")
export const chainAfter = (t: { readonly 0: string | undefined }): string => `${t[0]?.length ?? -1}`
export const runsOptional = (): readonly string[] =>
  [
    optional({ 0: "a" }), optional({}), optionalUndefined({ 0: "a" }), optionalUndefined({}), optionalUnion({ 0: "a" }), optionalUnion({ 0: 1 }), optionalUnion({}),
    chain({ 0: "a" }), chain({ 0: undefined }), chain(undefined), chainDeep({ 0: { 1: "a" } }), chainDeep({ 0: { 1: undefined } }), chainDeep({ 0: null }),
    chainAfter({ 0: "a" }), chainAfter({ 0: undefined }),
  ]

// --- a kind, a member and a variant ---------------------------------------------------------------------------------------
export const uni = (t: { readonly "0": unknown }): string => (typeof t["0"] === "string" ? t["0"] : "no")
export const uniList = (t: { readonly 0: unknown }): string => (Array.isArray(t[0]) ? `${t[0].length}` : "no")
export const member = (t: { readonly 0: string | number }): string => (typeof t[0] === "string" ? t[0] : "no")
export const memberOption = (t: { readonly 0: string | number | undefined }): string => (typeof t[0] === "string" ? t[0] : "no")
export const memberLeft = (t: { readonly 0: string | number | undefined }): string => (t[0] !== undefined && typeof t[0] !== "number" ? t[0] : "no")
export type Status = { readonly code: "404"; readonly 1: string } | { readonly code: "200"; readonly 2: string }
export const variant = (t: { readonly 0: Status }): string => (t[0].code === "404" ? t[0][1] : t[0][2])
export const variantOption = (t: { readonly 0: Status | undefined }): string => (t[0] !== undefined && t[0].code === "404" ? t[0][1] : "no")
export const runsKind = (): readonly string[] =>
  [
    uni({ "0": "a" }), uni({ "0": 1 }), uniList({ 0: ["a"] }), uniList({ 0: "a" }), member({ 0: "a" }), member({ 0: 1 }), memberOption({ 0: "a" }), memberOption({ 0: undefined }),
    memberLeft({ 0: "a" }), memberLeft({ 0: 1 }), memberLeft({ 0: undefined }), variant({ 0: { code: "404", 1: "a" } }), variant({ 0: { code: "200", 2: "b" } }),
    variantOption({ 0: { code: "404", 1: "a" } }), variantOption({ 0: undefined }),
  ]

// --- a predicate ----------------------------------------------------------------------------------------------------------
const isNil = (s: string | null): s is null => s === null
const isShort = (s: string | undefined): s is string => s !== undefined && s.length < 2
const isText = (v: string | number): v is string => typeof v === "string"
export const claimedNull = (t: { readonly 0: string | null }): string => (isNil(t[0]) ? "null" : t[0])
export const claimed = (t: { readonly 0: string | undefined }): string => (isShort(t[0]) ? t[0] : "no")
export const claimedMember = (t: { readonly 0: string | number }): string => (isText(t[0]) ? t[0] : "no")
export const runsClaimed = (): readonly string[] =>
  [claimedNull({ 0: "a" }), claimedNull({ 0: null }), claimed({ 0: "a" }), claimed({ 0: "ab" }), claimed({ 0: undefined }), claimedMember({ 0: "a" }), claimedMember({ 0: 1 })]

// --- a key of a union of numbers ------------------------------------------------------------------------------------------
type K = 0 | 1
interface Texts { readonly 0: string | undefined; readonly 1: string | undefined }
interface Held { readonly 0: unknown; readonly 1: unknown }
export const byKey = (k: K, v: string | undefined): string => { const t: Texts = { 0: v, 1: undefined }; return t[k] !== undefined ? t[k] : "no" }
export const byKeyHeld = (k: K, v: unknown): string => { const t: Held = { 0: v, 1: 2 }; return typeof t[k] === "string" ? t[k] : "no" }
export const byKeyPresent = (k: K, v: unknown): string => { const t: Held = { 0: v, 1: 2 }; const x: unknown = t[k] !== undefined ? t[k] : "absent"; return typeof x === "string" ? x : "no" }
export const runsKey = (): readonly string[] =>
  [byKey(0, "a"), byKey(0, undefined), byKey(1, "a"), byKeyHeld(0, "a"), byKeyHeld(0, 1), byKeyHeld(1, "a"), byKeyPresent(0, "a"), byKeyPresent(0, undefined), byKeyPresent(1, "a")]

// --- other names that are no identifier of Lean ---------------------------------------------------------------------------
export const fraction = (t: { readonly 1.5: string | undefined }): string => (t[1.5] !== undefined ? t[1.5] : "no")
export const large = (t: { readonly 1e21: string | undefined }): string => (t[1e21] !== undefined ? t[1e21] : "no")
export const letterAfter = (t: { readonly "2fa": string | undefined }): string => (t["2fa"] !== undefined ? t["2fa"] : "no")
export const dashAfter = (t: { readonly "3-d": string | undefined }): string => (t["3-d"] !== undefined ? t["3-d"] : "no")
export const nothing = (t: { readonly "": string | undefined }): string => (t[""] !== undefined ? t[""] : "no")
export const dash = (t: { readonly "-": string | undefined }): string => (t["-"] !== undefined ? t["-"] : "no")
export const underscore = (t: { readonly _: string | undefined }): string => (t._ !== undefined ? t._ : "no")
export const otherDigit = (t: { readonly "٣": string | undefined }): string => (t["٣"] !== undefined ? t["٣"] : "no")
export const quote = (t: { readonly "'": string | undefined }): string => (t["'"] !== undefined ? t["'"] : "no")
export const runsOther = (): readonly string[] =>
  [
    fraction({ 1.5: "a" }), fraction({ 1.5: undefined }), large({ 1e21: "b" }), letterAfter({ "2fa": "c" }), dashAfter({ "3-d": "d" }), nothing({ "": "e" }), dash({ "-": "f" }),
    underscore({ _: "g" }), otherDigit({ "٣": "h" }), quote({ "'": "i" }), quote({ "'": undefined }),
  ]
