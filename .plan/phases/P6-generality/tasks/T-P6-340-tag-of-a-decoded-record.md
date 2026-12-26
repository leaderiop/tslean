---
id: T-P6-340
title: "`JSON.parse(s) as A` decodes a record without its tag: a text with `\"_tag\":\"Q\"`, or with no tag, is the variant `A` in Lean, a silent wrong value"
phase: P6
lane: translate
status: claimed
owner: wf196-impl-T-P6-340
claimed_at: 2026-12-26T16:43Z
size: S
priority: critical-path
depends_on: [T-P6-243]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/expr.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/translate/test/json-parse-of-a-tag.test.ts"
  - "packages/translate/test/fixtures/json-parse-of-a-tag/**"
  - "packages/translate/test/adapter-json.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-340 — the tag of a decoded record

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf189-rev-T-P6-243, from the probes of its review. **Silent: Lean's value is not Node's.**

## Goal
The decoder of `JSON.parse(s) as T` checks the tag of each record of `T` that a reader answers from the type. A parsed value with another tag, or none, is no `T`: the model failure `parseAs` already promises.

## Why
```ts
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
interface H { readonly a: A }
type Ok = { readonly ok: true; readonly v: number }
type Res = Ok | { readonly ok: false; readonly v: number }
const tagOf = (u: U): string => u._tag
const isOk = (r: Res): string => (r.ok ? "yes" : "no")
export function whole(t: string): string { return tagOf(JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A) }
export function inside(t: string): string { const h = JSON.parse(JSON.stringify({ a: { _tag: t, v: 1 } })) as H; return tagOf(h.a) }
export function flag(t: string): string { return isOk(JSON.parse(JSON.stringify({ ok: t === "A", v: 1 })) as Ok) }
export function absent(t: string): string { return tagOf(JSON.parse(JSON.stringify({ v: t.length })) as A) }
```
With `t = "Q"` Node gives `"Q"`, `"Q"`, `"no"` and `undefined`; real Lean gives `"A"`, `"A"`, `"yes"` and `"A"` (measured on `main` at 3d001d7c3 and on the branch of T-P6-243, the element of a list included). The Lean record of a variant has no field for its tag, `decoderOf` (`adapters/json.ts`) reads the fields of the Lean record only, and so nothing looks at `_tag`. T-P6-243 checks the records a literal, a spread or an assignment makes; a decoder makes one too.

## Read first
- `packages/translate/src/adapters/json.ts`: `decoderOf`, `JSON_PARSE_ROW`; `packages/tsir/src/builtins/forms.ts`: `jsonParseShape`
- `packages/translate/src/expr.ts`: `recordTags` (which tags a reader takes from the type)
- `lean/TsLean`: `Json.dObject`, `dField`, `parseAs`

## Instructions
1. Red first: the four functions, an element of a list, an optional field, a record of no union (its tag is a field, and Node's value is kept), a record that has a tag as a field and lands at a union, in Node and in real Lean.
2. The shape carries the tags `recordTags` says, and the decoder compares each with the own value of the key. One owner of the rule: no second list of tags.
3. Look at every other place a library row builds a program record from a value that is no TSIR expression, and say in the handoff what each does with a tag.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/json-parse-of-a-tag.test.ts` → exit 0, red before the change
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `JSON.parse` cast to a tagged union, refused by the front.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
