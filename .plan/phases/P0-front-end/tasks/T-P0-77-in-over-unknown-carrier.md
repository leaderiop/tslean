---
id: T-P0-77
title: "`k in v` over the `unknown` carrier is an inspection (`TsLean.Unknown.hasProperty`), not TSL-E201"
phase: P0
lane: front
status: done
owner: wf88-impl-T-P0-77
claimed_at: 2026-12-16T02:37Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79, T-P0-46, T-P0-76]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/fixtures/unknown-inspection/**"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005, ADR-EL-001]
evidence: []
ccr: CCR-EL-319
---

# T-P0-77 — `in` over the `unknown` carrier

> **Status:** `review` · **Size:** M · **Lane:** front (+ translate) · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 deviation (2), filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

T-P0-45 built the model of `k in v` over the carrier (`TsLean.Unknown.hasProperty`, own keys plus the `Object.prototype` keys, `none` where the carrier erased the answer: an array, an `other` object) and checked it against Node (`packages/drt/test/unknown-carrier.test.ts`), but the front end still refuses `in` with TSL-E201 (`refused.ts#hasA`). The H-14 plan amendment lists `in` among the narrowings T-P0-45 owns. Lower `"k" in v` where `v` is an `unknown` value narrowed to a non-null object (the checker's narrowing, as for `Object.hasOwn`) to `hasProperty`, with a model failure on `none`, and narrow `v` in the true branch the way the checker does (`v` keeps the carrier type). Every other `in` stays TSL-E201.

## Read first

- T-P0-45's handoff (deviation 2), `lean/TsLean/Value.lean` (`hasProperty`, `objectPrototypeKeys`), `packages/front/src/lower/unknown-uses.ts`, `packages/front/test/fixtures/unknown-inspection/refused.ts#hasA`.

## Acceptance criteria

- [x] `refused.ts#hasA` moves to the accepted rows; an `in` whose right operand is not a narrowed `unknown` object stays TSL-E201 (negative test)
- [x] a translate test runs the function in Node and checks the emitted Lean by `#guard` over every carrier constructor, a `Date` and a class instance included (model failure allowed only where `hasProperty` is `none`)
- [x] spec rows (008, 016) and one CCR-EL row
- [x] regenerated TSIR goldens → Lean corpus → digest (R3), censuses and DRT pin when a corpus declaration moves
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P0-46, T-P0-76 (shares `unknown-uses.ts` and the front `unknown-inspection` tests with T-P0-46, and the translate `unknown-inspection.test.ts` with T-P0-76). Reason (judge): Follows T-P0-45's `Object.hasOwn:unknown` pattern. The `in` refusal is in `front/lower/expr.ts`, admission is in `unknown-uses.ts`, the form goes in `forms.ts` with its row in `es/object.ts`, and a facade row calls `TsLean.Unknown.hasProperty`. The globs `front/src/lower/**`, `translate/src/**` and `tsir/src/**` are dropped. Add `depends_on` T-P0-46 and T-P0-76: it shares `unknown-uses.ts` and the front `unknown-inspection` tests with T-P0-46 (hidden on main until the migration), and the translate `unknown-inspection.test.ts` with T-P0-76.

### 2026-12-16T05:20Z · wf88-impl-T-P0-77 · todo → claimed → in-progress → review
- Claim: plan commit `2e22f1041` (CCR-EL-319 reserved; touches already file-granular, no narrowing; hub_exclusive none; `hub packages/front/src/lower/expr.ts shared 2/2`, `hub packages/tsir/src/builtins/forms.ts shared 2/2`, `hub packages/translate/src/facade.ts shared 2/2` as the orchestrator counted them; on `main` at claim time only the blocked T-P2-143 listed `expr.ts`). Amendment: plan commit `56ca7efc3` (§6.3 (b)): touches += `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` (the `Reflect.has` row gains a form, so T-P2-63's reviewed catalogue golden changes); T-BLT-EXIT `depends_on` += T-P0-77 (D-01 V10, as T-P6-07/T-P6-03a/T-P6-32 did).
- Did:
  - `packages/tsir/src/builtins/forms.ts`: new form `Reflect.has:unknown` (2 args: an `unknown` object, a string key). `packages/tsir/src/builtins/es/object.ts`: `Reflect.has` leaves the classified names and becomes a row with that form (`throws: never`, `retainsArgs: false`, ECMA-262 §28.1.9 / §13.10.1). Its realm fact stays `refused`, so a SOURCE `Reflect.has(v, k)` is still TSL-E310 before any form is tried; only the `in` operator reaches the form (as `**` reaches `Math.pow` and unary `+` `Number`).
  - `packages/front/src/lower/expr.ts` (hub, local edit: two new functions, one changed line in `lowerBinary`): `k in v` where `v` is a local read (parentheses skipped) whose lowered type is the carrier, and the key a string, lowers to `libCall { model: lib:es/Reflect#has, form: Reflect.has:unknown, args: [v, k] }` (synthesized site, nothing lands at a record). The object is lowered first and the key only once the object is the carrier, so every other `in` keeps TSL-E201 alone. `packages/front/src/lower/unknown-uses.ts`: the form is an inspection.
  - `packages/translate/src/facade.ts` (hub, new row): `Option.getDM (TsLean.Unknown.hasProperty v k) (TsLean.failModel TsLean.ModelError.unsupported)`: a model failure exactly where `hasProperty` is `none` (an array, an `other` object). The failure term is spelled inline: `conversion-point-guard.test.ts` forbids `facade.ts` importing `convert.ts#NARROW_FAIL`.
  - Tests: front `unknown-inspection.test.ts` (+ fixtures): accepted `hasA` (moved from `refused.ts`), `hasKeyIn`, `keysIfA` (the branch the `in` narrows reads `v` as the carrier, `Object.keys:unknown`), `hasAParen`, `localHasA` (`const v: unknown`), `unionIn` (a predicate-narrowed union of object kinds); a TSIR-shape test (model, form, null receiver, object first, key second, `bool`); negative rows `recordHasA` (a record, TSL-E201, keeps line 34), `zeroIn` (number key), `lengthIn` (narrowed to an array), `reflectHasA` (source `Reflect.has`, TSL-E310), `boxedHasA` (a holder record's field: not a local read, TSL-E201), `objectKeyIn` (key not lowered over a non-carrier: TSL-E201 alone), `refusedKeyIn` (a carrier `in` whose key refuses: TSL-E219), `globalIn` (TSL-E201). Translate `unknown-inspection.test.ts`: every carrier value (`Date`, `Map`, class instance, function, symbol, bigint, arrays, plain objects incl. `{ toString: 1 }`) × 12 keys (own, index, `Object.prototype` members incl. `__proto__` and `__defineGetter__`, `length`, absent, empty) through `hasKeyIn`, and `hasA`/`hasAParen`/`localHasA`/`unionIn`/`keysIfA` over every value, run in Node and checked by `#guard` in real Lean; `orModelFailure` only where `hasProperty` is `none` (`inErased`: an array or an `other` object); the emitted text is pinned.
  - Spec: EL-COMP-008 1.82 (`TSL-E201` and `TSL-E101` rows narrowed), EL-COMP-016 1.15 (`BinaryExpression`, `UnknownKeyword` rows), `spec/README.md` 1.320: CCR-EL-319.
- Acceptance:
  - `refused.ts#hasA` moves to the accepted rows; negative rows: `npx vitest run packages/front/test/unknown-inspection.test.ts` → exit 0, 98 passed
  - Node + `#guard` over every carrier constructor: `npx vitest run packages/translate/test/unknown-inspection.test.ts` → exit 0, 3 passed
  - spec rows + CCR: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 each
  - regenerated artifacts: no corpus or generality declaration moves; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` (one command each; every artifact byte-identical, so the digest's claims part is unchanged and no DRT pin moves; R1: listed touches left untouched)
  - `pnpm check` exits 0: deferred to §9 step 5 (§7; no exception (a)/(b) path in the diff)
- Pre-review gate: `npx vitest run packages/tsir` → exit 0, 32 files / 2068 tests; `npx vitest run packages/front` → exit 0, 155 files / 8609 tests (final tree); `npx vitest run packages/translate` → exit 0, 185 files / 3227 tests (re-ran `unknown-inspection.test.ts` after the last fixture commit: 3 passed); `packages/front/test/lower-panic.test.ts` → 328 passed.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 732 tasks valid (26 warnings, none T-P0-77's); `node scripts/check-plan.mjs --touches-diff T-P0-77` → 13 paths, all inside touches on main.
- Hubs: `hub packages/front/src/lower/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD`: `expr.ts` auto-merges; the conflicts are only the append-only spec cells and the regenerated generality census, T-P2-143 being stale against main); `hub packages/tsir/src/builtins/forms.ts: clean`, `hub packages/translate/src/facade.ts: clean` (no active co-holder on main).
- Tree: `b27ae5f5c12afb484c2cbd5144c339e2bdf4f0f8` (before this entry); base `56ca7efc3`.
- Baseline-only: not run (full check deferred to §9 step 5).
- Probes (implementer mutations, each reverted):
  - `lowerBinary` always TSL-E201 → `unknown-inspection.test.ts` "hasA is extracted" (8 failed)
  - `isLocalRead` paren branch removed → "hasAParen is extracted" + the TSIR-shape test
  - `isLocalRead` without `localOf` → `refused.ts#globalIn` row; gate removed entirely → `boxedHasA`, `globalIn` rows
  - carrier check removed → `objectKeyIn` row (E219 would appear)
  - `selected.k !== "form"` inverted → "hasA is extracted" (8 failed)
  - `Reflect.has:unknown` dropped from `INSPECTING_FORMS` → 7 failed (`hasA` … refused E101)
  - form key check → `return undefined` → `zeroIn` row
  - row facts: `throws: never` dropped / `retainsArgs: false` dropped → `packages/tsir/test/mutation-catalogue.test.ts` golden
  - facade: fallback `pure false` / `pure true` instead of the model failure, operands reversed → translate "every row agrees with Node" and the emitted-text pin (2 failed each)
  - Survivors, equivalent on every reachable input: (1) `if (isDiagnostic(object)) return object` → `return undefined` and (2) `if (isDiagnostic(key)) return key` → `return undefined`: the operand's refusal is already recorded and a declaration reports its first refusal (probed: `refusedKeyIn` still `[TSL-E219]` with one diagnostic on its line), so the added E201 is never observable; (3) the form's "object is not `unknown`" check: the front end checks the lowered type first and a source `Reflect.has` is TSL-E310 before form selection, so no call reaches it with another object.
- Regenerated artifacts: unchanged (goldens, Lean corpus, censuses byte-identical per steps 71/72/74/88).
- Flakes: none.
- Evidence: commits on `tsl/T-P0-77-in-over-unknown-carrier`.
- Deviations:
  1. The form lives on the `Reflect.has` row (§28.1.9 is HasProperty of an object target, the `in` operator's own operation) rather than a new `Object` row: `in` is no library member, and this follows the `**` → `Math.pow` / unary `+` → `Number` pattern. Source `Reflect.has` stays TSL-E310 (row realm fact).
  2. The `in` object must be a LOCAL read whose lowered type is the carrier. A holder record's carrier field (`"a" in frame.value`, T-P0-79) stays TSL-E201: lowering a field read speculatively would record its own refusals for non-carrier `in`s, and a declaration-based gate (`typeOfSymbol`/`primaryDeclaration`) would move the `lower-panic.test.ts` SWEEP pairs, a file T-P6-15 holds. Not needed by the acceptance; a follow-up can widen it.
  3. Touches amended (+ catalogue golden) and T-BLT-EXIT given a V10 edge, see Claim.
- Open: none filed. Optional follow-up: `in` over a holder record's carrier field.
- Next: reviewer runs §9 (train or solo); the Lean-backed translate test takes ~30 s.

### 2026-12-16T05:40Z · wf88-rev-T-P0-77 · review → review (approved (train))
- Verdict: **approved (train)**. Not a solo exception: no §7 (a)/(b) path in the diff, not an exit task, `priority: normal`. Full gate left to the merge train (§9.1); the "`pnpm check` exits 0" line stays unticked until the train's run.
- Step 1 (diff): every changed path inside touches on `main` (`node scripts/check-plan.mjs --touches-diff T-P0-77` → 14 paths, all inside, exit 0); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Hub edits are local (two new functions + one changed line in `lowerBinary` in `front/src/lower/expr.ts`; one new form entry in `forms.ts`; one new facade row): no rename/move/signature change. Deviations judged against evidence: (1) fresh claim, OK; (2) hub records, OK; (3) form on the `Reflect.has` row: OK, the source call stays TSL-E310 through `REFUSED_REALM_ROWS` (my mutation M2 below); (4) LOCAL read only: within the acceptance ("every other `in` stays TSL-E201"), conservative, follow-up optional; (5) amendment `56ca7efc3` is on `main`; (6) inline failure term, OK.
- Step 2 (acceptance, rerun by me): `npx vitest run packages/front/test/unknown-inspection.test.ts packages/translate/test/unknown-inspection.test.ts packages/tsir/test/mutation-catalogue.test.ts` → 3 files, 114 passed; spec: `check-registries`, `check-links`, `check-ccr` (310 registered, 310 cited) → exit 0 each; regenerated artifacts byte-identical (steps below).
- Step 3 (independent probes; each reverted, file restored):
  - M1 `Reflect.has:unknown` accepts any key (string check removed) → `refused.ts#zeroIn` row fails
  - M2 `"Reflect#has"` removed from `REFUSED_REALM_ROWS` (catalogue.ts) → `refused.ts#reflectHasA` row fails
  - M3 TSIR args `[key, object]` → 9 failed (front TSIR-shape + extracted rows, translate emitted pin + Node agreement)
  - M10 facade `hasProperty` → `hasOwn` → translate "every row agrees with Node" + emitted pin
  - M14 `isLocalRead` → any expression → `boxedHasA`, `globalIn` rows
  - M15 form dropped from `INSPECTING_FORMS` → 7 failed
  - survivors: none. Implementer-declared equivalent survivors (operand-diagnostic early returns) accepted: the operand refusal is already recorded.
  - Throwaway probes at `extractProgram` (`.tmp/probe`, not committed): a key whose evaluation reassigns `v` via a closure is TSL-E302, via a comma TSL-E204, via a module `let` TSL-E231/E217 (so lowering the object before the key reorders no observable effect); `k in v` inside an `if` block, `!("a" in v)`, a template-literal key, `typeof v === "function" && "a" in v` are extracted (the last fails the model: `hasProperty` of `other` is `none`, sound); a literal-union key, a `string | number` key, an `object`-typed `v`, an `any` `v` stay refused. `objectPrototypeKeys` in `lean/TsLean/Value.lean` equals Node's `Object.getOwnPropertyNames(Object.prototype)` (12 names).
- Step 4 / pre-merge gate (rebased onto `main` a1a8b00e5, branch head before this entry c39609a86, tree 039451d3d8f0): `npx vitest run packages/tsir` → exit 0, 32 files / 2068 tests; `npx vitest run packages/front` → exit 0, 155 files / 8609 tests; `npx vitest run packages/translate` → exit 0, 185 files / 3227 tests; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 each for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` (one command each); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 732 tasks valid, exit 0 (tracker-stale warning only, by design on a branch).
- R4: the rebase brought only plan commits (`731ce5258`, `a56dc016d`, `a1a8b00e5`); TSIR goldens and Lean corpus regenerate byte-identically (steps 72, 74 exit 0, working tree clean), so the digest's inputs and claims part are unchanged; no regeneration commit.
- Hubs: `hub packages/front/src/lower/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD`: `expr.ts` auto-merges; conflicts only in append-only spec cells and the regenerated generality census); `forms.ts`, `facade.ts`: no active or blocked co-holder branch conflicts (`tsl/T-P2-134-*` merge-tree: no source conflict).
- baseline-only: n/a (full gate is the train's).
- Flakes: none. Load during the gate 10–15 (1-min).
- train: ready

### 2026-12-16T04:30Z · wf88-train-1 · review → in-progress (changes requested, merge train)
- Verdict: **changes requested** (merge train wf88-train-1, §9.1 step 5). Train stack: T-P2-142 then T-P0-77 on `main` a1a8b00e5; R4 on the top: TSIR goldens and Lean corpus byte-identical, digest byte-identical, `.reports/tsl/verify/report.json` regenerated (T-P2-142's theorems).
- Full gate on the top of the stack (f6487603b): `pnpm check` exit 1; the only failing step is `83-builtin-ids`:
  - `check-builtin-ids: packages/tsir/src/builtins/forms.ts:69: form-id: FormId \`Reflect.has:unknown\` is named in none of spec/components/014-jsarray-semantics.md, spec/components/015-jscollections-semantics.md, spec/components/012-jsstring-semantics.md, spec/components/006-jsnum-semantics.md`
- Bisect (targeted `node scripts/run-check.mjs --step 83-builtin-ids`): `main` → ok; prefix T-P2-142 → ok; prefix T-P2-142 + T-P0-77 → FAILED; T-P0-77 alone rebased on `main` (`node scripts/check-builtin-ids.mjs`) → 1 finding. The culprit is this task's new form id.
- Findings:
  - [x] F1: name the FormId `Reflect.has:unknown` in one of the semantics specs check-step 83 reads (or extend the step's spec set by a scoped amendment, with evidence), with the CCR citation; re-run `node scripts/check-builtin-ids.mjs` → exit 0 and the pre-merge gate.
- Branch: rebased back onto `main` alone (T-P2-142's commits removed from this branch); the train's R4 report regeneration was reverted to `main`'s bytes (commit "restore .reports/tsl/verify/report.json to main") because it carried T-P2-142's theorems.
- Load during the gate: 11–16 (1-min).

### 2026-12-16T06:15Z · wf88-impl-T-P0-77 · in-progress → review (train finding F1 fixed)
- F1 (check-step 83-builtin-ids): fixed. Amendment: plan commit `d9cbc1d49` (§6.3 (b), lock taken and released by script): touches += `spec/components/015-jscollections-semantics.md` (no active task held it; EL-COMP-015 §5 already names the sibling carrier forms `Object.hasOwn:unknown` / `keys` / `values` of T-P0-45, so the new FormId belongs there; the step's spec set is unchanged). Branch rebased onto `main` `d9cbc1d49` (plan commits only since the reviewer's base).
- Did (commit `2763f7df0`): EL-COMP-015 revision 1.6 (Change History entry citing CCR-EL-319): §5 gains a paragraph and a `Form | Source | Emission` row `Reflect.has:unknown` | `k in v`, `k` a string | `TsLean.Unknown.hasProperty v k` (`none` a model failure). The paragraph avoids a backticked `Object.prototype` (the step's reverse check read it as an unknown call form; first draft flagged it, rephrased as "the object prototype (`objectPrototypeKeys`)"). `spec/README.md` 1.320 entry for CCR-EL-319 now also names EL-COMP-015 revision 1.6 (no new CCR).
- Commands and results:
  - `node scripts/check-builtin-ids.mjs` → `check-builtin-ids: ok`, exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 83-builtin-ids` → `run-check: all steps passed`, exit 0
  - `npx vitest run tests/check-builtin-ids.test.ts tests/check-dod-table.test.ts` → 40 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 each (`310 registered, 310 cited, coverage OK`)
  - mutation: the `Reflect.has:unknown` row and its two prose mentions removed from EL-COMP-015 → `check-builtin-ids` reports the train's exact finding (`forms.ts:69: form-id: FormId \`Reflect.has:unknown\` is named in none of …`), 1 finding; restored → ok
- Pre-review gate (final tree): `npx vitest run packages/tsir` → exit 0, 32 files / 2068 tests; `npx vitest run packages/front` → exit 0, 155 files / 8609 tests; `npx vitest run packages/translate` → exit 0, 185 files / 3227 tests. The diff since the train changes only spec text, which is no input of steps 71–75/88 (the reviewer's runs of those on the same code stand); step 83 rerun above.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 733 tasks valid (30 warnings, none T-P0-77's beyond the known active-overlap warnings on append-only/regenerated paths), exit 0; `node scripts/check-plan.mjs --touches-diff T-P0-77` → 15 paths, all inside touches on main, exit 0.
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train (§9.1).
- Hubs: unchanged since the reviewer's record (no hub file touched by this fix).
- Tree: `8848fa04639433d2ed496d206f8bb8847337da06` (before this entry). Load during the gate 13–23 (1-min). Flakes: none.
- Next: reviewer repeats §9 steps 1–4 for the spec diff and the pre-merge gate, then `train: ready`.

### 2026-12-16T06:50Z · wf88-rev-T-P0-77 · review → review (approved (train), re-review after train finding F1)
- Verdict: **approved (train)**. Not a solo exception (no §7 (a)/(b) path, not an exit task, `priority: normal`); the "`pnpm check` exits 0" line stays unticked until the train's full gate.
- Step 1 (diff): the new commits since the train bounce (`2763f7df0`, `b9531ec8c`) change only `spec/components/015-jscollections-semantics.md`, `spec/README.md` and this task file. `spec/components/015-jscollections-semantics.md` is in touches on `main` by plan commit `d9cbc1d49` (checked: no other claimed / in-progress / review task lists it). `node scripts/check-plan.mjs --touches-diff T-P0-77` → 15 paths, all inside touches on main; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations judged: the touches amendment is valid (§6.3 (b), on `main`); extending CCR-EL-319 rather than a new CCR is right (same task, its reserved CCR; the 1.320 cell now names EL-COMP-015 1.6); skipping steps 71–75/88 was acceptable (none of them reads `spec/`: only steps 11, 13 and 83 do), and I re-ran them anyway below. The spec text matches the code (local read, string key, `hasProperty`, `none` a model failure, source `Reflect.has` TSL-E310).
- Step 2 (acceptance, F1): `node scripts/check-builtin-ids.mjs` → `ok`, exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → `all steps passed` for `83-builtin-ids`, `11-dod-table`, `13-idiom-freeze`; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`310 registered, 310 cited`).
- Step 3 (independent probes on the fix; file restored each time, tree clean):
  - table row FormId misspelled `Reflect.has:unknwn` → step 83's reverse check: `015…:174: form-id: \`Reflect.has:unknwn\` is a call form of the specification but not a FormId`, 1 finding (killed)
  - every backticked `Reflect.has:unknown` in 015 (Change History, §5 prose, table row) removed → the train's exact finding (`forms.ts:69 … named in none of …`), 1 finding (killed)
  - table row alone removed, or row + Change History mention → still ok: the §5 prose names the form too (redundant naming, not a defect).
- Pre-merge gate (branch already on `main` `d9cbc1d49`, head `b9531ec8c`, tree `239098997a59`; no rebase needed): `npx vitest run packages/tsir` → exit 0, 32 files / 2068 tests; `npx vitest run packages/front` → exit 0, 155 files / 8609 tests; `npx vitest run packages/translate` → exit 0, 185 files / 3227 tests; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` (one command each) → exit 0 for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh`; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 733 tasks valid, exit 0 (tracker-stale warning only, by design on a branch).
- R4: `main` moved only by plan commits since the last review; TSIR goldens and Lean corpus byte-identical (steps 72, 74 exit 0, working tree clean), so the digest's inputs and claims part are unchanged; no regeneration commit.
- Hubs: the fix touches no hub file; the previous reviewer record stands (`expr.ts` clean against `tsl/T-P2-143-*`; `forms.ts`, `facade.ts` no conflicting co-holder).
- baseline-only: n/a (full gate is the train's). Flakes: none. Load during the gate 12–17 (1-min).
- train: ready

### 2026-12-16T06:18Z · wf88-train-2 · review → done
- full gate: train wf88-train-2, `pnpm check` exit 1, baseline-only: yes. Stack (in order): T-P2-142, T-P0-77 on `main` `027a051bd`, top `cadfb2221`. 96/97 steps ok (`83-builtin-ids`, the wf88-train-1 finding, ok); the vitest step's only failures were the 3 known `evaluate-decision.differential` KNOWN-FAILUREs and one load flake, `packages/cli/test/drt-gate.test.ts > … leakyExit (shared worker, 3 cases)` (1-min load 30–38 during the run). Re-run alone (§11 rule 10): `-t leakyExit` → exit 0, whole file → exit 0, 44/44; load 21.1–22.2. Not this task's area (no DRT harness file in the diff).
- train wf88-train-2 resolves append-only conflict (spec/README.md, spec/components/008-tsl-diagnostics.md): rebasing onto T-P2-139's entries (spec/README 1.320, EL-COMP-008 1.82), both entries kept in stack order and this task's renumbered: spec/README Change History CCR-EL-319 entry 1.320 → **1.321** (Revision 1.321; it names EL-COMP-008 revision 1.83 and EL-COMP-015 revision 1.6), EL-COMP-008 entry 1.82 → **1.83** (Revision 1.83), and the EL-COMP-016 1.15 entry's cross-reference to EL-COMP-008 revision 1.82 → 1.83. The resolution is folded into this task's rebased commits "spec rows (EL-COMP-008 1.82, …) and CCR-EL-319" and "name the FormId Reflect.has:unknown in EL-COMP-015 §5" (a cherry-pick stop is resolved in the picked commit), not a separate commit. `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (311 registered, 311 cited).
- R4 on the top of the stack (TSIR goldens → Lean corpus → digest): `gen-tsir-goldens.mjs` → exit 0, no change; `gen-corpus-lean.mjs` → exit 0, no change; `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %), digest byte-identical (claims part unchanged vs the stacked inputs). Regeneration commit on this branch: "T-P0-77: regenerate .reports/tsl/verify/report.json after rebase (train wf88-train-2 R4)" (the report gains T-P2-142's 5 RecordUnknownWidening theorems; the file is in this task's touches). Step 88 (generality census) → exit 0.
- Main moved during the gate (`027a051bd` → `a932370a7`, plan-only). §9.1 step 6: stack rebased without conflict; `node scripts/check-plan.mjs` → exit 0; `npx vitest run tests/check-plan.test.ts tests/mutation-runner.test.ts tests/mutation-ledger.test.ts` → exit 0, 368 passed; steps `10-plan-lint`, `67-mutation-policy` → exit 0.
- Status: done. Merged by the train with `git merge --ff-only` in stack order, after T-P2-142.
