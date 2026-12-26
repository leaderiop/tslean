---
id: T-P6-247
title: "A field named by a number and read where a test narrowed it is emitted under a name that is no Lean identifier (`let 0_some_3 ← …`)"
phase: P6
lane: translate
status: done
owner: wf183-impl-T-P6-247
claimed_at: 2026-12-26T05:32:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/test/binder-of-a-number-field.test.ts"
  - "packages/translate/test/fixtures/binder-of-a-number-field/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-247 — the binder of a field named by a number

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-224: found by the probe of that task, older than it. Loud: Lean rejects the emitted file.

## Goal
Every name the emission binds is one Lean reads as an identifier, whatever the source name it is made from.

## Why
```ts
export const digit = (t: { readonly 0: string | undefined }): string => (t[0] !== undefined ? t[0] : "no")
export const uni = (t: { readonly "0": unknown }): string => (typeof t["0"] === "string" ? t["0"] : "no")
```
Both are extracted and emitted, and the module does not compile: `let 0_some_3 ← t.«0».getDM …` and `let 0_kind_7 ← …` give "unexpected character; expected decimal number". `bindMonadic` replaces every character outside `[a-zA-Z0-9_]` of the name it is given and writes the result as it is, so a field `a-b` is fine and a field `0` is not. The reads of the name are escaped (`pure «0_some_3»`), the binding is not.

## Read first
- `packages/translate/src/expr.ts`: `bindMonadic`, and its callers that build a base from a field name (`_some`, `_kind`)
- `packages/translate/src/lean-names.ts`: `mangleIdent`

## Instructions
1. Red first: both rows, a field `0` read through `?.`, an optional field `0?`, and a read by a key of a union of numbers (`t[k]` with `k: 0 | 1`, T-P6-224) after a test.
2. Fix the one place that makes the name, not the callers. Look for other places that build a binder from a source name.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/binder-of-a-number-field.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows through the real compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The names of the fields themselves, which are escaped.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T05:39Z · wf183-impl-T-P6-247 · in-progress → review
- Did: the rule moved to the one place every invented name comes from, the fresh supply (`lean-names.ts#inventedStem`, applied by `moduleFresh`): each character outside `[A-Za-z0-9_]` is `_`, as before, and a stem that would start with a digit starts with `_` (`let _0_some_3 ← …`). Its three copies at the callers are gone (`bindMonadic`, `emitSettledCall`, `unknown-match.ts#withMatched`), so no caller can pass a source name unescaped. The reservation (`reservingFresh`) judges the finished name, so a local `_0_some_1` is not captured (`captured.ts`).
- Other places that build a Lean name from a source name, read and left: `externals.ts` (`ext_…`), `shapes.ts` (`Shape_…`), `declName` (`Record_…`) and the codec's `enc_…`/`dec_…` start with a letter; `unions.ts` and the declarations go through `mangleIdent`.
- Acceptance:
  - `npx vitest run packages/translate/test/binder-of-a-number-field.test.ts` → exit 0, 2 passed. With the `src` of `main`: 2 failed, Lean says `unexpected character; expected decimal number`.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, byte-identical (so are the loop examples, `gen-loop-examples.mjs --check` → exit 0)
  - `pnpm check`: deferred to the sentinel (§9.2)
- Mutations (run on the draft of the same `lean-names.ts`, before the rebase onto the claim, with `mutation-names-lean-names.test.ts`): no digit rule → both tests of the new file; no character rule, the base taken as it is → both, and the name-supply row of `mutation-names-lean-names`; the digit rule without `0` → both; reserved names not skipped → 6 tests failed. Equivalent: the two replacements in the other order (neither makes nor removes what the other looks for).
- Affected tests: the new file, `mutation-expr-s01` to `s10`, `lean-names`, `mutation-names-lean-names`, `lean-reserved-names`, `name-capture`, `nullish-binder`, `field-name-capture`, `unknown-field-by-union-key`, every `*guard*` file and `tests/vitest-projects.test.ts` → 635 of 636 passed; the one failure asked for the new file in `SPAWNING_TESTS`. Added, then `vitest-projects` and the new file → 9 passed.
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `check-plan --touches-diff T-P6-247` → all inside; check-steps 12, 13, 65, 74, 79, 82, 84, 85, 86 → passed (`86`: the DRT mutation report is fresh).
- One pinned text moved: `mutation-names-lean-names.test.ts` asked the supply for the base `none#0` and expected `none#0_4`, no identifier; it is `none_0_4`.
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with T-P6-234; only the append-only `fixtures/README.md` conflicts, keep both rows).
- Limit, not of this task: a call of a function held by a field (`t[0]("z")`, and `t.f("z")` alike) is refused `TSL-E214`, whatever the field's name.
- Deviations: none. baseline-only: no full check was run.

### 2026-12-26T06:13Z · wf183-rev-T-P6-247 · review → done
- Verdict: approved. The rule sits in the supply every invented name comes from; no caller can pass a source name around it, and the reservation judges the finished name. Merge first, check after (§9.2).
- Acceptance, run again by the reviewer: `npx vitest run packages/translate/test/binder-of-a-number-field.test.ts` → exit 0, 2 passed (without the digit rule both fail); `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Reviewer mutations of `inventedStem` and `reservingFresh`, each run with the task's test and `mutation-names-lean-names`: 11, 10 killed at first (no digit rule; without `0`; the digit replaced, not prefixed; every digit prefixed; always prefixed; no character rule; the first character only; characters dropped; Unicode digits kept; the reservation judging the name without its `_`). Survivor: the digit rule without `9`. Row added by the reviewer: the base `9` in the supply test, which kills it (11 of 11).
- Reviewer probe (scratch, Node against the real Lean compiler, all agree): a `switch` on a tag held by the field `0`, a `switch (typeof t[7])`, a tuple, three nested fields `0`, a spread, a `try`, a loop over records, the fields `0`, `0a` and `_0` in one test, a function named `_0_some`.
- Pre-merge gate, on the tree rebased onto `4e9a67b26` (after T-P6-234): `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4281 passed, record fd5bec06d26c5fcf; the 17 static steps of §9.2 → exit 3 (their pass); check-step 75 → 0; the corpus report digest test → 0; every `*guard*` test → 267 passed; the eight listed files → 312 passed; `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `gen-corpus-lean --check`, `gen-loop-examples --check` → 0. The later commit on main is a plan filing only.
- Deviations judged: the three added touches are on main and needed; the moved expectation (`none#0_4` → `none_0_4`) pinned a name that is no plain identifier; the `TSL-E214` limit has another cause. R4: no regenerated artifact is listed and none changed.
- hub conflict resolved: none in packages/translate/src/expr.ts (clean); `fixtures/README.md` (append-only): both rows kept.
- baseline-only: no full check was run.
