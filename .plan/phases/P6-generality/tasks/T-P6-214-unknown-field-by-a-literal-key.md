---
id: T-P6-214
title: "`e[\"v\"]` of a field declared `unknown` is refused after a test where `e.v` is accepted"
phase: P6
lane: front
status: done
owner: wf177-impl-T-P6-214
claimed_at: 2026-12-25T14:14:12Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unknown-field-by-key.test.ts"
  - "packages/front/test/fixtures/panic/keys.ts"
  - "packages/front/test/fixtures/unknown-field-by-key/**"
  - "packages/translate/test/unknown-field-by-key.test.ts"
  - "packages/translate/test/fixtures/unknown-field-by-key/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-214 — unknown field by a literal key

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
A field declared `unknown` is typed by one rule, whether it is read `e.v`, `e?.v`, `e["v"]` or `e?.["v"]`.

## Why
```ts
interface R { readonly v: unknown }
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(e: R): string { return e["v"] !== undefined ? show(e["v"]) : "u" }
export function size(e: R): number { return Array.isArray(e["v"]) ? e["v"].length : 0 }
```
is refused (`read`: TSL-E500 "the `unknown` field `.v` read at `option` has no narrowing of the carrier"; `size`: TSL-E100). Written `e.v`, both are accepted. `lowerPropertyAccess` types the field with `unknownReadType` where `carrierField` holds; the literal key in `lowerElementAccess` (`recordElementKey`) takes the type of the checker, and `carrierFieldDeclared` is asked of a property access only.

## Read first
- `packages/front/src/lower/expr.ts`: `carrierField`, `carrierFieldDeclared`, `unknownReadType`, `lowerPropertyAccess`, `lowerElementAccess`

## Instructions
1. Red first: each spelling after `!== undefined`, `!== null` and `Array.isArray`, with no nil and under `?.`.
2. Lower the field read in one function for both spellings, not a second copy of the rule.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unknown-field-by-key.test.ts packages/translate/test/unknown-field-by-key.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T17:16Z · wf177-impl-T-P6-214 · in-progress → review
- Did: `packages/front/src/lower/expr.ts` only, one rule for both spellings of a field read:
  - `lowerFieldRead` reads a field of a record; `lowerPropertyAccess` and the key branch of `lowerElementAccess` both call it. It holds the carrier rule (`unknownReadType`) and the rule of records with no tag (T-P6-178), which the key spelling had half of.
  - `memberSymbol` finds the declaration of a field read by a name or by a key the program fixes (`"v"`, a template, a `const`, a number), and `placeSymbol` replaces `placeName`. So a callback, a `for…of` and `Object.values` over `e["v"]`, `"date" in s["style"]` and `f(s["style"])` go by the declaration, as with a name. A member of a tuple is no field and keeps its refusal (`tupleRead`, `untagged-record-union.test.ts`).
  - `atOpenRecord` asks for the declaration only where the receiver is a record.
  - Closed on the way: with a user predicate `v is number[]` or `v is string | number`, the front extracted `isNumbers(e["v"]) ? e["v"] : []` where it refuses `e.v`. Both are TSL-E101 now (rows `numbers`, `union`).
- Acceptance (base 52958eb7b, which holds T-P6-204 and T-P6-210):
  - `npx vitest run packages/front/test/unknown-field-by-key.test.ts packages/translate/test/unknown-field-by-key.test.ts` → exit 0, 16 passed. Red with the source of the base: exit 1, 10 failed (TSL-E305, TSL-E100).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` (check-step 72) and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (check-step 74) → exit 0, byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10 11 12 13 60 70 71-census-freshness 71-tsir-determinism 72 73 74 82 83 84 85 88` (full names) → exit 0, all passed. `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-214` → exit 0, 12 paths. `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0. The related test files of front and translate (`unknown*`, `untagged*`, `lower-panic*`, `mutation-expr-s*`, …), `tests/vitest-projects.test.ts` and the guards → exit 0, 64 files, 1761 passed.
- Tree: 7ee8355b14c2d39b261027dfe44d654d7769e706 (before this entry); base 52958eb7b
- Baseline-only: not judged (no full check, §9.2)
- Mutations (hand-applied, 19; 16 killed):
  - key read past the shared rule; carrier branch off; no key in `memberSymbol`; number key not as text; `atOpenRecord` off; `wholeAtOpenRecord` off; `placeSymbol` for names only; chain flag dropped; `Object.values` by name only; callback over a field by key off → `front/test/unknown-field-by-key.test.ts`
  - parentheses of `placeSymbol`; `in` at the object's own type; record guard of `atOpenRecord` off → `untagged-presence-test.test.ts`
  - a tuple member taken for a field → `untagged-record-union.test.ts`; callback over an element off → `unknown-element-is-array.test.ts`; plain-object rule off → `unchecked-index-*.test.ts`
  - Survivors, no input found that tells them apart: (1) `nonNullable` in `memberSymbol`: a test that narrows `e?.["v"]` narrows `e` too, so the receiver has no nil left there; kept because the function is asked of `o?.["f"]`. (2) The `array` fact in `yieldsUnknownElements` and (3) the `symbol === undefined` case of `lowerInOfUntagged` (a call, already typed as the union): conditions older than this task.
- Probe: the fixtures of front and translate named `unknown*`, `optional-list-of-unknown` and `untagged*`, and 42 more functions, were rewritten from `.f` to `["f"]` and extracted in both spellings: same outcome and same TSIR for each function. Two exceptions: `this["v"] = …` in a constructor is refused with another code than `this.v = …`; two `refused.ts` that import their `input.ts` were not compared, the harness could not load them alone. Run before the tuple rule was narrowed.
- Regenerated artifacts: unchanged (goldens, corpus, digest, both censuses).
- Hub `packages/front/src/lower/expr.ts`: clean, no co-holder on main after T-P6-210 merged.
- Flakes: none.
- Deviations: 1. `touches` +`packages/front/test/fixtures/panic/keys.ts` (plan commit on main): the contained-panic sweep must reach the new checker read. 2. The commits were first made on top of T-P6-210's unmerged branch, then rebased onto `main` after it merged.
- Open: T-P6-224 filed (`t[k]` with a union of literal keys over `unknown` fields). T-P6-215 extended (the list `filter` gives back; `Object.values(xs[0])`). `const y = e["v"]` after a nil test stays refused, as `const y = e.v`: T-P6-221. A field read on a tagged union before its tag is tested stays TSL-E500 in both spellings, for any type (T-P6-14).
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-25T18:16Z · wf177-rev-T-P6-214 · review → done
- Verdict: approved. The diff is one rule for both spellings, inside `touches` on main; no tracker edit. Both deviations accepted: the sweep fixture is an amendment on main, and the branch is a plain rebase on main.
- Acceptance, re-run: the two task test files → exit 0, 16 passed (18 with the reviewer's rows); `gen-tsir-goldens.mjs --check` (53) and `gen-corpus-lean.mjs --check` (158) → exit 0, byte-identical. `pnpm check`: deferred to the sentinel (§9.2). "Red before the fix" was not run on the base source; the mutants below that undo parts of the fix fail the same tests.
- Probes: about 60 functions extracted in both spellings (a field `__v`, intersections, tagged and untagged unions, class members, user predicates, spreads, `switch`, loops, optional records with no tag, records with an index signature with `noUncheckedIndexedAccess` off, numeric and empty keys): same outcome and same TSIR for each.
- Mutations (independent, 10), run on 13 test files: 7 killed at once. Two survivors were missing rows, added by the reviewer in `refused.ts` and `unknown-field-by-key.test.ts`:
  - `optionalValues` kills "`Object.values` of any element access holds `unknown` values";
  - `optionalMapped` and `optionalValues` kill "an optional field counts as the carrier" (`carrierFieldDeclared`).
  - Left: `nonNullable` in `memberSymbol`; equivalent on every input found, for the implementer's reason (a test of `e?.["v"]` narrows `e` too).
- Pre-merge gate, on base 6b6d58027: `heavy.mjs --kind suite` of `packages/front` → exit 0, 10302 passed (record a406edf16bad5480); of `packages/translate` → exit 0, 4128 passed (record 377f846bd9717336).
- main moved (T-P6-205, `packages/front/src/types/**`). Rebased onto 9e522757b; one conflict, in the append-only `fixtures/README.md`, both entries kept. Run again on that tree (b3a232bc712a38b37e5bd30bcf07626d6842138a): typecheck, `check-plan`, `--touches-diff`, goldens, corpus and loop examples → exit 0; the static steps of §9.2 → exit 3, their pass; steps 71 (both), 73, 88 → exit 0; the front files `{unknown,untagged,refused-enum,types,lower-panic,lower-expr,tuple,optional}*` with `tests/vitest-projects.test.ts` → 968 passed; guards → 259 passed; the report digest of `verify.test.ts` → exit 0. The whole front suite was not repeated after T-P6-205. The eight files the wave names (`spread-calls`, `mutation-scope`, …) → exit 0 before that rebase. Later commits on main are plan files only.
- R4: no regenerated artifact listed; none changed.
- Hub `packages/front/src/lower/expr.ts`: no conflict in the rebase.
- Baseline-only: no full check (§9.2). No failure and no flake in the gate.
