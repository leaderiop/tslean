---
id: T-P6-340
title: "`JSON.parse(s) as A` decodes a record without its tag: a text with `\"_tag\":\"Q\"`, or with no tag, is the variant `A` in Lean, a silent wrong value"
phase: P6
lane: translate
status: done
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
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-420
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
- [x] `npx vitest run packages/translate/test/json-parse-of-a-tag.test.ts` → exit 0, red before the change
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `JSON.parse` cast to a tagged union, refused by the front.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:48Z · wf196-impl-T-P6-340 · in-progress → review
- Did: `lean/TsLean/Lib/Json.lean`: `dTag`, the decoder of one value and no other, with six `#guard`s. `forms.ts`: a `TypeResolver` may say the tags a reader takes from a type (`tags`), and the shape of a record carries them; absent means "not known". `expr.ts`: the call of a row hands it `recordTags`, unchanged and still the one owner of the rule. `adapters/json.ts`: `decoderOf` compares each tag, under `dField`, before it reads the fields; a record whose tags are not known has no emission (`TSL-E500`), so the check cannot be lost silently. New test and fixture, `adapter-json.test.ts` says that its record has no tag, a provenance row, a `SPAWNING_TESTS` entry.
- Acceptance, on c76c3bb1d (base 0a8ea1221), lean 4.34.0:
  - `npx vitest run packages/translate/test/json-parse-of-a-tag.test.ts` → exit 0, 7 passed. Red before: with the change of `packages/*/src` and `lean/` taken out, 4 failed, and Lean rejects 100 of the `#guard`s.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Tests: 23 files, 658 passed, exit 0: the new test, `adapter-json` (translate, front), `facade`, `lean-reserved-names`, `text-cast-to-a-tag`, `unsound-programs`, `mutation-forms`, `mutation-facade*`, `mutation-expr-s*`, `vitest-projects`, `suite-record`, `translate-form-guard`, cli `scale-bound` and `pipeline`. The guards, `tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 267 passed. `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-340` (13 paths, all inside), `check-lean-axioms TsLean`, and `--check` of the goldens, corpus, loop examples, tokens and grids → exit 0. `run-check --step` of the static steps of §9.2 rule 3 and 71, 73 → exit 3, its pass; 72, 75, 76 with `TSL_PARTIAL_OK=1` → exit 0.
- Baseline-only: yes (no failing test in what was run)
- Mutations, 11 of 11 killed. By `json-parse-of-a-tag.test.ts`, unless said: `recordTags` not handed to the row; no tag handed; the comparison left out of the decoder; the row's refusal without tags; `decoderOf`'s refusal without tags; only the first tag compared; a text compared as a boolean and the reverse; a tag name with a lone surrogate; the shape without its tags. The row's refusal without Lean names → `adapter-json.test.ts`. `dTag` that takes any value → the `#guard`s of `Json.lean`.
- Regenerated artifacts: unchanged. The digest, generated again, is byte-identical.
- Hub `packages/translate/src/expr.ts`: clean with T-P6-293 (`git merge-tree`). Hub `packages/tsir/src/builtins/forms.ts`: no other holder.
- Accepted programs lost: none. A run whose text has another tag, or none, is now the model failure `unsupported` where it was a wrong value.
- Other places that build a program record from a value that is no TSIR expression (instruction 3):
  - `JSON.parse(s)` at `unknown`: a cast (`as unknown as A`) is refused (`TSL-E101`), a type predicate to `A` too (`TSL-E305`), an annotation without a cast (`TSL-E100`). In a module constant a parse has no reference run (`TSL-E502`).
  - `Object.fromEntries(…) as unknown as A` → `TSL-E101`; `structuredClone(…) as A` → `TSL-E213`; a declared external that returns `A`, called with a text → `TSL-E217` in the probe.
  - `Object.assign` and `Object.freeze` are opaque externals: the tag of a literal argument is checked where the literal is made (T-P6-243), and the result is held as a record with its `_tag` field, or taken at its type.
  - A literal field that no variant leaves out (a record of no union, one that lands at a union, a variant of two unions told apart by two fields) has no decoder: `TSL-E100`, before and after. A record whose `_tag` is a `string` keeps Node's value.
  - The value codec of the DRT gate drops a wrong tag at the type of a variant: filed as T-P6-352.
- Flakes: none
- Deviations: 1. `touches` +`packages/translate/src/expr.ts` and +`packages/translate/test/adapter-json.test.ts`, in the claim: `recordTags` is there and only the call of the row has its declarations. 2. The task asks for Node's value from "a record that has a tag as a field and lands at a union"; that program is refused, and the test says so. 3. The draft was made before the claim, while the hub `expr.ts` was full; everything above but the red run was run again after the claim.
- Open: T-P6-352, which T-P6-316 and T-P6-EXIT wait on.
- Next: a row that builds a record of the program reads `types.tags`.

### 2026-12-26T17:31Z · wf196-rev-T-P6-340 · review → done
- Verdict: **approved**, merged under §9.2.
- Did (reviewer): 1. EL-COMP-011 §12 lists the combinators of the decoder and did not name the tag check: added, CCR-EL-420, `touches` amended on `main` (f5f3b58e3). 2. The tag of two lines left the fixture and is a row of the emission: it made `name-capture.test.ts` red, a defect of `docCommentText` that was there before, filed as T-P6-359.
- Acceptance: `npx vitest run packages/translate/test/json-parse-of-a-tag.test.ts` → exit 0, 8 passed. `gen-corpus-lean.mjs --check` → exit 0, byte-identical. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 39182a741; base 68114fb60 (before this entry)
- Gate, on base f5f3b58e3: `heavy.mjs --kind suite -- npx vitest run packages/tsir` → exit 0, 2201 passed; `packages/translate` → exit 1, 4577 passed, 1 failed (`name-capture`, "over every translator fixture", the tag of two lines); with the fixture changed the file passes. Guards → exit 0, 267 passed; the named list → exit 0, 312 passed; the digest → exit 0; cli `scale-bound`, `pipeline` → exit 0, 70 passed. `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `check-lean-axioms TsLean`, `--check` of the five generators → exit 0. Static steps → exit 3, their pass; 71 (both), 72, 73, 75, 76 with `TSL_PARTIAL_OK=1` → exit 0.
- Again after the change of the fixture and the rebase over T-P6-310 (tests only): the task's test, `adapter-json`, `false-theorems`, `unsound-programs`, `name-capture`, `facade`, `sourcemap`, `vitest-projects` and the guards → exit 0, 435 passed; the static steps → exit 3; `check-registries`, `check-links`, `check-ccr` → exit 0.
- Whole gate again, on base 04e2d5d7d (tree cb11e02f7), after T-P6-295 merged into the same package: `packages/translate` → exit 0, 4603 passed; everything else of the gate as above, `packages/tsir` left out (the new commits do not touch it) → the same exits. The conflict in the Change History of `spec/README.md` keeps both entries (revision 1.421). The commits of `main` since change plan files only.
- Baseline-only: yes
- Probes: 11 mutants of the reviewer, 11 killed: the tags of an inner record dropped, `dOptField` for a tag, a constant key, a boolean tag inverted, only `_tag` kept, a text normalised, unknown tags read as none, the row's guard without its tags part, a key with a lone surrogate let through; `dTag` inverted, `dTag` that takes any text (the `#guard`s). Two for the new row, both killed: the key not escaped, the line break of a tag lost.
- Probes in Node and in real Lean, none wrong: an alias, `Readonly<A>`, `Extract<U, …>`, `<A>JSON.parse(t)`, a list of `A | null`, a generic record, a type parameter, a class field, a spread, an unread result, an enum tag, a union declared in another module than its variant.
- Regenerated artifacts: unchanged
- Hub `packages/translate/src/expr.ts`: clean with T-P6-293; `spec/README.md` conflicts there in the Change History (append-only, §8).
- Flakes: none
- Deviations: the implementer's four are accepted. 2: the program is refused `TSL-E100`, and the test pins it.
- Open: T-P6-352, T-P6-359.
- Next: a run where the tag is wrong and never read is a model failure too: the cast is false there.
