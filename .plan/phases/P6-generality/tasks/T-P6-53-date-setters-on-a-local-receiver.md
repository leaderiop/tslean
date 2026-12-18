---
id: T-P6-53
title: "Date setters on a local receiver: a spec 007 §4a change (own CCR) admits a `Date` writer on a local exactly where §2-§4 admit a field write to a local record of the same provenance; `TSL-E313` elsewhere; alias grid"
phase: P6
lane: front
status: done
owner: wf113-impl-T-P6-53
claimed_at: 2026-12-18T12:37:57Z
size: M
priority: normal
depends_on: [T-P6-52]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/fixtures/date-setters-local/**"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/fixtures/date-setters-local/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-313
---

# T-P6-53 — Date setters on a local receiver

> **Status:** `done` · **Size:** M · **Lane:** front (ownership) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (the `Date` cell and its setters on fresh receivers)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`const d = date(x); d.setDate(d.getDate() + n); return d` (tempo's `addDay`, and `monthEnd`) is admitted: a `Date` writer on a local receiver is admitted exactly where spec 007 §2-§4 admit a field write to a local record of the same provenance, and `TSL-E313` stays everywhere else.

## Why

D-17: ownership is enforced, not assumed. Today spec 007 §4a lists `Date` writers under R-ReceiverMutation, which refuses `d.setDate(...)` on a local (`TSL-E313`), so tempo's `addDay` and `monthEnd` stay refused even after realm.7 and realm.8. Option (a)'s "mutable time-value cell under the rules of any mutable record" needs this separate normative §4a change under its own CCR (CCR-EL-313), not a change folded into an assumption.

## Read first

- D-17; spec 007 §1-§4 (places, escape, uniqueness), §4a (R-ReceiverMutation, the `Date` writers in its list)
- `packages/front/src/lower/receiver-mutation.ts` and `packages/front/src/ownership/**` (how a field write to a local record is admitted today)

## Instructions

1. Under CCR-EL-313, move `Date` writers out of R-ReceiverMutation's fresh-only list in §4a and state the rule: a `Date` setter on a local receiver is admitted exactly where §2-§4 admit a field write to a local record of the same provenance; every other operand keeps `TSL-E313`. Update `spec/README.md` (Change History), and run check-registries, check-links and check-ccr.
2. Implement it by reusing the §2-§4 machinery (the same places, escape and uniqueness facts as a record field write); never a value copy.
3. Alias grid (Node vs Lean): `const a = d; a.setDate(5); d.getDate()` is either refused or modelled as an alias, never as a copy; plus a setter on a parameter (refused unless §4 uniqueness admits it), on a field, on a captured `Date`, and on the result of a call.

## Acceptance criteria

- [x] tempo's `addDay` and `monthEnd` shapes pass the ownership stage over an owned local `Date` (`const d = new Date(x)`), and the real functions' remaining refusals are named in the handoff with their codes; the provenance of tempo's `const d = date(x)` (a user call's result) is [T-P6-75](T-P6-75-call-result-provenance.md)'s (amended 2026-12-18 by the implementer when filing T-P6-75: spec 007 §1 reads a call result as unknown origin, so §2-§4 admit no write to it, record or `Date`)
- [x] the alias grid agrees with Node or refuses; no row is modelled as a copy — `pnpm vitest run packages/translate/test/date-setters-local.test.ts` → exit 0
- [x] a setter on a non-admitted operand stays `TSL-E313` with its `freshnessWitness` — `pnpm vitest run packages/front/test/date-setters-local.test.ts` → exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- This change is in the **front-core** mutation scope (D-16: `ownership/**`, `lower/receiver-mutation.ts`, and every new front src file by default). Its mutants are runner survey jobs (T-P2-156), never an agent-started Stryker run; §7 implementer mutations are hand-applied.
- Value-copy semantics makes `setDate` through an alias unsound (D-17 soundness risk "Aliasing").
- Other writers in §4a's list (typed arrays, `DataView`, `ArrayBuffer`, `Map`/`Set`) are unchanged.

## Out of scope

- Local-time setters' arithmetic (T-P6-54); the realm assumptions themselves (T-P6-52, T-P6-54).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-18T13:06Z · wf113-impl-T-P6-53 · todo → claimed → in-progress → review
- Did: (branch `tsl/T-P6-53-date-setters-local`, worktree `/home/yopu/Project/Perso/tsl-T-P6-53`.) The workflow called this a change request, but the task was `todo` with no branch: claimed fresh (7cf2d0bbd, touches narrowed: `packages/front/src/ownership/**` → none, `packages/translate/src/**` → `builders.ts`; +`local-builder-rebinding.test.ts`), amended +`packages/translate/src/expr.ts` (ee6ae2330, hub shared 1/2). Front: `REBINDABLE_MEMBERS.Date` = `setTime` + the seven `setUTC*` (`lower/receiver-mutation.ts`), so a setter STATEMENT on an owned, non-escaping local `Date` is admitted by the T-P2-31 builder rule itself (same frames, same aliasing/escape/`finally`/capture conditions), never by a new list. Catalogue (`es/date-regexp.ts`): `getTime` and the eight `getUTC*` read their receiver (`result: value`, a Number), so `d.setUTCDate(d.getUTCDate() + n)` keeps `d` owned; `valueOf` unchanged (`VALUE_OF_OPERAND`); catalogue golden regenerated (9 rows, `result` only). Translate: `REBINDINGS.Date` (`builders.ts`, `dateSetter`): `d ← TsLean.JsDate.ofTime =<< TsLean.JsDate.<member> d a (some b | none) …` (the cell of the value the setter returns, optional-argument counts from `DATE_FORM_MEMBERS`); `expr.ts` libCall case emits a rebinding (a new branch; `emitRebinding` takes `libCall` too). No Lean change. Spec (CCR-EL-313): 007 r1.30 §4a *The `Date` setter* + §10 *Writes*; 008 r1.92 `TSL-E313` row narrowed (no new code); EL-BEH-004 r1.2 (BEH-EL-013); README r1.347. `SPAWNING_TESTS` += `packages/translate/test/date-setters-local.test.ts`.
- Acceptance:
  - tempo shapes: `npx vitest run packages/front/test/date-setters-local.test.ts` → exit 0, 6/6. `ownedAddDay` / `ownedMonthEnd` (tempo's bodies over `const d = new Date(inputDate)`, UTC setters) extract. The REAL tempo functions (`ts-lean` extraction of `fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json`, probe): `addDay` and `monthEnd` are refused `TSL-E123` at the signature (`MaybeDateInput` = `undefined | null | string | Date`, T-P6-56); with a `Date` parameter, their bodies are refused `TSL-E214` (`Date#getDate` / `setDate` read the host time zone, realm.8, T-P6-54), and over UTC setters `TSL-E313` ("the local `d`") because `d = date(inputDate)` is the result of a user call, unknown origin under spec 007 §1 — filed T-P6-75 (plan commit 0a20ec5d1, which also amends this acceptance line, adds T-P6-75 to T-P6-03b and T-P6-EXIT). `date()` itself is refused for its own reasons (clock T-P6-60, parse T-P6-55, `string | Date` T-P6-57).
  - alias grid: `npx vitest run packages/translate/test/date-setters-local.test.ts` → exit 0, 4/4: 365 Node-vs-Lean `#guard` rows through the real compiler (tempo's two shapes over 9 time values × counts incl. NaN, ±Infinity, the range ends, a loop, branches, every setter with optional arguments present/absent, a `let`, a lambda's own `Date`, two copies of one argument; one labelled `unsafeNumber` row where Node answers NaN), a dropped-write control rejected, and 9 alias rows (D-17's `const a = d; a.setUTCDate(5); d.getUTCDate()`, the reverse alias, parameter, field, capture, user-call result, stored, `finally`, kept result) each refused `TSL-E313` and absent from the TSIR, with Node showing the shared write a copy would miss.
  - E313 + witness: same front file: 13 refused rows with their witness (`the parameter \`d\``, `the field \`at\` of the parameter \`o\``, `the local \`a\``, `the module constant \`EPOCH\``, …); `setDate` on a fresh local stays `TSL-E214`.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (337 registered, 337 cited).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, no regeneration needed (no corpus declaration changes outcome: tempo's setters stop earlier, see above).
  - `pnpm check` exits 0: deferred to §9 step 5 (or the train).
- Pre-review gate (tree after 4f6b6931d, base main 0a20ec5d1, load 8-14): `npx vitest run packages/tsir` 34 files 2090/2090 exit 0; `npx vitest run packages/translate` 204 files 3314/3314 exit 0; `npx vitest run packages/front` 180 files 8960/8961 — the one failure was my new file extracting in `beforeAll` (`memo-in-tests.test.ts`); fixed (4f6b6931d) and `npx vitest run packages/front/test/memo-in-tests.test.ts packages/front/test/date-setters-local.test.ts` 18/18; `tests/vitest-projects.test.ts` 7/7. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 83-builtin-ids, 88-census-generality-fresh: each exit 0. 76 not run (no Lean change).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (758 tasks, 21 warnings, other tasks / stale tracker by design); `node scripts/check-plan.mjs --touches-diff T-P6-53` → 21 paths, all inside touches on main. Catalogue golden: `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` then the plain run 13/13 (byte-stable).
- Mutations (hand-applied, D-21; each restored): M1 `REBINDABLE_MEMBERS.Date` renamed → front date-setters-local (4 fail); M2 `TIME_VALUE_RESULT` = {} → front date-setters-local (3 fail); M2b getters' facts {} (getTime kept) → front date-setters-local (3 fail); M3 libCall rebinding branch removed (`expr.ts`) → translate date-setters-local (2 fail, TSL-E500); M4 optional count off by one → translate date-setters-local (Lean type error); M5 no `ofTime =<<` (a JsNum rebound into a Cell) → translate date-setters-local; M6 every optional `none` → translate date-setters-local (guards); M7 `REBINDINGS.Date` removed → local-builder-rebinding table test + translate date-setters-local; M8 setter filter widened to getters → local-builder-rebinding table test. All killed. Not mutated: the `expr.receiver === null` guard in `emitRebinding` (a type narrowing; a `Date.setUTC` call always has its receiver, the form rejects a null one).
- Hubs: hub packages/front/src/lower/expr.ts shared 1/2 (not edited); hub packages/translate/src/expr.ts shared 1/2 (one new branch in the `libCall` case, `emitRebinding`'s parameter type widened): no other active task lists either, so clean (no co-holder branch for `git merge-tree`).
- Baseline-only: n/a (no full check by the implementer, §7).
- Flakes: none.
- Deviations: (1) acceptance line 1 amended on main (0a20ec5d1) and T-P6-75 filed: §2-§4 admit no write to a call result (record `TSL-E314` or builder `TSL-E313`), so tempo's `const d = date(x)` cannot pass by "the same provenance" rule; extending provenance across calls is a separate interprocedural fact. (2) Conservative refusals kept and documented in spec 007 §4a: the number-hint coercion of an owned `Date` after a set (`+d`, `valueOf` is `VALUE_OF_OPERAND`) and `new Date(a)` of the owned local `a` (a bare operand; making it a read also needs `value-sources.ts`, whose fresh constructor holds every operand, and `ownership/local.ts` R-Escape: `TSL-E300` was observed with only the builder rule relaxed, so both were reverted). (3) The touches amendment +`packages/translate/src/expr.ts` (the libCall dispatch). (4) A setter on a parameter is never admitted: R-UniqueParam's backward functions carry no `Date` write-back (spec 007 §4a, test row `onParam`).
- Open: T-P6-75 (todo). Next: T-P6-54's local-time setters can join `REBINDABLE_MEMBERS.Date` / `REBINDINGS.Date` with rows of their own.

### 2026-12-18T14:45Z · wf113-rev-T-P6-53 · review (approved (train))
- Reviewer: wf113-rev-T-P6-53 (not the implementer). Branch head c8de2e24f on main 0a20ec5d1 (main has not moved: no rebase needed, `git merge-base --is-ancestor main HEAD`).
- Step 1 (diff): 21 paths; `node scripts/check-plan.mjs --touches-diff T-P6-53` → all inside touches on main (vitest.config.ts is the `SPAWNING_TESTS` hunk only); tracker diff vs main empty. Deliverables met: §4a *The `Date` setter* under CCR-EL-313, reuse of the T-P2-31 builder rule (no new ownership list, no value copy), alias grid. Out of scope respected (local-time setters stay `TSL-E214`; other §4a writers unchanged). Hubs: `packages/translate/src/expr.ts` one new `libCall` branch + `emitRebinding` parameter union widened (local edit, §8.1 rule 2); `packages/front/src/lower/expr.ts` not edited; no other active task holds either (clean, no co-holder for merge-tree).
- Deviations judged: (1) fresh claim: fine. (2) acceptance line 1 amended + T-P6-75 filed (0a20ec5d1): accepted. The task's own Instructions step 3 lists "the result of a call" in the alias grid, and spec 007 §1 reads a call result as unknown origin, so the Goal's `const d = date(x)` example cannot pass under its own "same provenance" rule; reproduced: the fixture's `viaDateAddDay` / `viaDateMonthEnd` and the alias row `onCallResult` are `TSL-E313`. T-P6-75 is in T-P6-03b and T-P6-EXIT `depends_on`, so the goal is not lost. (3) conservative refusals `+d` / `new Date(a)`: refusals, sound, spec'd and pinned by tests. (4) parameter never admitted: sound. (5) unused touch: harmless.
- Step 2 (acceptance, re-run): front `npx vitest run packages/front/test/date-setters-local.test.ts` → 6/6 exit 0; translate `npx vitest run packages/translate/test/date-setters-local.test.ts` → 4/4 exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (337 registered, 337 cited); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (no regeneration).
- Step 3 (independent probes): throwaway fixture (deleted): `d.setUTCMonth(1, undefined)`, a `number | undefined` optional argument, a spread argument, `setUTCFullYear(2001, undefined, 3)` → all `TSL-E214` (no `none`/`some` confusion reaches the emission); `while (true)` + `break`, `switch`, a comparison of `getTime` after a set, a fresh-receiver setter reading the local → extracted, 60 Node-vs-Lean `#guard` rows over 6 time values (incl. NaN, ±8.64e15) all pass in the real compiler, and an added wrong guard fails the probe (control). `valueOf` after a set → `TSL-E313` (spec'd conservative). Mutations (each restored): P1 `getTime` facts back to `{}` → killed (front 2, translate 2); P2 optional argument index shifted (`call.args[i]`) → killed (translate date-setters-local 2); P6 `setTime` dropped from `REBINDABLE_MEMBERS.Date` → killed (front, translate, local-builder-rebinding table); P10 `TsLean.JsDate.ofTime` dropped from `REBINDING_NAMES` → SURVIVES: that list only feeds the `#check` existence probe in local-builder-rebinding.test.ts, nothing ties it to the emitted names (pre-existing design of the list; the emission itself is compiled by the Node-vs-Lean rows, so no soundness gap). Test check: the dropped-write control and the alias grid's Node-side assertions are real (`js` differs from `copy`).
- Step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (758 tasks, 21 warnings: stale tracker by design on a branch, other tasks).
- Step 5 pre-merge gate (tree c8de2e24f = rebased tree, load 11-16): `npx vitest run packages/tsir` 34 files 2090/2090 exit 0; `npx vitest run packages/translate` 204 files 3314/3314 exit 0; `npx vitest run packages/front` 180 files 8961/8961 exit 0; `npx vitest run tests/vitest-projects.test.ts` (+ the classified file) 11/11. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 83-builtin-ids, 88-census-generality-fresh: each exit 0. R4: the listed regenerated artifact `.reports/tsl/census/generality/**` is fresh (census `--check` exit 0, step 88), nothing to regenerate; no TSIR golden, Lean corpus or digest change.
- Full gate: not run by the reviewer (merge train §9.1; not a solo exception: no §7 (a)/(b) path, not an exit task). "`pnpm check` exits 0" is ticked by the train.
- Baseline-only: n/a (no full check run here). Flakes: none.
- Verdict: approved (train)
train: ready

### 2026-12-18T14:13Z · wf113-train-1 · review → done
- Merge train wf113-train-1 (§9.1), carrying T-P5-22 then T-P6-53; not the reviewer of either task. Boarded on main 0a20ec5d1 with head bf8b00bd4 (handoff ends `train: ready`). Stack position 2, on T-P5-22.
- Append-only conflict resolved by the train (§9.1 step 2): `spec/README.md` Change History cell, T-P5-22's CCR-EL-343 entry (1.347) and this task's CCR-EL-313 entry; both kept in stack order, this task's entry renumbered 1.348 and the Revision bumped to 1.348; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 288 links OK; 338 registered, 338 cited). The resolution is carried in the rebased commit 613586e5f (`T-P6-53: spec 007 §4a ...`, its message names the resolution as `T-P6-53: train wf113-train-1 resolves append-only conflict (spec/README.md)`), not as a separate commit: the conflict arose while replaying that commit.
- R4 applied once on the stack top (this branch): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, `node scripts/tsl-census.mjs --corpus generality --check` exit 0 (the listed `.reports/tsl/census/generality/**`); nothing regenerated, no regeneration commit; the digest is checked by the full gate (`packages/cli/test/verify.test.ts` passed).
- full gate: train wf113-train-1, `pnpm check` exit 0 on the stack top 47adf6d75 (run-check: all steps passed; vitest 17421 passed, 3 failed = the 3 known `evaluate-decision.differential` KNOWN-FAILURE tests; baseline-only: yes). Load during the run: 1-min peak about 29, 8.2 at the end.
- `pnpm check` exits 0 ticked from that run. Main did not move during the gate. Branch head rebased onto T-P5-22's done commit 0ea9a8a68 (a task-file-only commit of T-P5-22; the tree is otherwise the gated stack top).
