---
id: T-P6-41
title: "A narrowed member of a union whose shape equals a variant of an EARLIER union reads as that union's variant: the emitted Lean projects a field of the union itself and does not compile"
phase: P6
lane: front
status: done
owner: wf37-impl-T-P6-41
claimed_at: 2026-12-03T08:56:23Z
size: M
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/front/test/fixtures/variant-shape-collision/**"
  - "packages/front/test/variant-shape-collision.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/cli/test/drt-variant-shape-collision.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-41 — a narrowed union member that collides with an earlier union's variant shape

> **Found by:** T-P6-14's implementer (wf36-impl-T-P6-14, 2026-12-02), while pinning the boolean arm of the tag
> comparisons. Pre-existing for string tags; T-P6-14's boolean tags (`{ success: true; data: T }`, every zod result)
> make it common.

## Goal

When two unions share a member of the same shape, a value of the SECOND union narrowed to that member is a variant of
the second union, and its fields are read through that union's `tsAs_*`. The emitted Lean compiles and agrees with Node.

## Why

`variantRecordOf` (`packages/front/src/types.ts`) maps an anonymous member type to the variant record of the FIRST
union in declaration order whose variant has the same fields (T-CHK-45 rank). The narrowed type of `a` in
`a._tag === "Ok" ? a.data : …` for `type OutAlt = { _tag: "Ok"; data: number } | { _tag: "Bad"; code: number }`, declared
after `type Outcome = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }`, therefore maps to `OutcomeOk`, a
variant of `Outcome`. The translator's `narrow` (`packages/translate/src/expr.ts`) finds the variant's union differs from
the declared `OutAlt` and emits `pure a.data` on the `Union_OutAlt` value: Lean rejects it (`Invalid field data … of
type Union_OutAlt`). Reproduced on T-P6-14's branch tree (string tags, code path unchanged from `main`) and with
`success: true | false` (`type SafeAlt = { success: true; data: number } | { success: false; code: number }` after
`SafeParse`). The declaration is emitted, not refused, so the failure surfaces only when its Lean is compiled (the
corpus build or a DRT oracle build of the module fails), a crash rather than a silent wrong value, but every function
of the module is lost with it.

## Read first
- `packages/front/src/types.ts` `variantRecordOf`, `namedUnionOf`, `variantRecordIdentity`
- `packages/translate/src/expr.ts` `narrow`; `packages/translate/src/unions.ts` `variantOf`
- T-P6-14's fixture comment at `SafeAlt` (`packages/front/test/fixtures/literal-tag-unions/input.ts`)

## Instructions
1. Decide where the narrowed member's identity comes from: the checker knows which union's member the narrowed type is
   (the member type object of the declared union); prefer the union of the declared type of the narrowed expression over
   the first structural claimant, or have `narrow`/`variantOf` accept a variant record shared by the declared union.
   Choose the principled fix and record why.
2. Fixture: the string pair (`Outcome`/`OutAlt`) and the boolean pair (`SafeParse`/`SafeAlt` with the same `true`
   member), each with a narrowing read and a widening between the two unions; Node `#guard` rows through the real Lean
   compiler and a DRT run.

## Acceptance criteria
- [x] The fixture's functions are extracted, emitted, and every Node row holds as a `#guard` in real Lean — `npx vitest run packages/translate/test/variant-shape-collision.test.ts` → exit 0
- [x] Mutation: reverting the fix makes that test fail (the Lean `Invalid field` error) — recorded in the handoff
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Changing the T-CHK-45 rank rule for records that are not union members.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03T11:05Z · wf37-impl-T-P6-41 · in-progress → review
- Context found at claim: the probe of this task (`Outcome`/`OutAlt`, `SafeParse`/`SafeAlt` with members declared separately) was already fixed on `main` by T-P2-82 (merged 1c0f24d8, filed independently for the same bug): the member's symbol names its own union (front `memberUnions`). Reproduced: on `main` 764b45ae both pairs emit `tsAs_*` reads and elaborate. What T-P2-82's reviewer left open is the member SHARED BY DECLARATION (`type M = { _tag: "Ok"; data: number }; type S = M | …; type N = M | …`): the type alone cannot name the union, the narrowed value of `N` is typed at `S`'s variant record, and the Lean projects `u.data` on `Union_N` (`Invalid field data`), for a local, an option local and a field path, string and boolean tags. That residue is this task's fix.
- Step 1 decision (where the identity comes from): the TRANSLATOR, from the declared type of the narrowed value, as Instruction 1's second option. The front maps a checker type with no knowledge of the declared type of the expression it types (a shared member's symbol is registered by both unions), and the lowering that knows it is outside `touches`; the translator's `narrow` (local, option local) and the field path already hold the declared union. `expr.ts` `variantNarrowing(declared, useType)`: the variant of the DECLARED union of the tag the checker proved (the other union's tag when both are discriminated by the same field, else the literal the narrowed record holds in the declared union's tag field), read through the declared union's `tsAs_<tag>`. A narrowing converts nothing: `conversion-point-guard.test.ts` (D-02 Decision 8c, one conversion point in `emitExpr`) rejected my first version, which converted the declared variant record to the narrowed record through `applyConversion` from a helper in `convert.ts`. So the declared variant's record must be the same Lean type as the narrowed record (the same record or the same canonical shape, `shapeOfRecord`); otherwise the declaration is refused TSL-E500 (named detail with both unions), never emitted as a projection Lean rejects. Refused: a shared member discriminated by `_tag` in one union and by `kind` in the other (each record keeps the other's discriminant: two shapes), and a shared member with a union-typed field (two nominal records). Both crashed the module's Lean before; now only those declarations are refused. `convert.ts` ends unchanged (it is still in `touches`; no change needed).
- Did: `packages/translate/src/expr.ts` (`variantNarrowing`, `heldTag`, `sameShape`, `narrowedVariant`; `narrow` local and option-local branches and the field-path branch use it). Fixture `packages/front/test/fixtures/variant-shape-collision/` (23 functions): the string pair `Outcome`/`OutAlt` and the boolean pair `SafeParse`/`SafeAlt` with the same `true` member (narrowing reads, widening both ways, `viaAlt`); the shared-by-declaration pairs `SharedFirst`/`SharedSecond` (local, `SecondHolder.inner` field path, `SharedSecond | undefined`, widening into the first) and `BoolFirst`/`BoolSecond`; `ByTag`/`ByKind` (refused `byKindData`, `kindToTag`; `byTagData` emitted); `Wrap` (own nominal variant, emitted) and `WrapFirst`/`WrapSecond` (refused `wrapSecondToFirst`). Tests: `packages/translate/test/variant-shape-collision.test.ts` (emission and `tsAs_*` shape; the three refusals with their details; 50 Node rows as `#guard`s in real Lean; control guard rejected), `packages/front/test/variant-shape-collision.test.ts` (all 23 extracted; TSIR identities: separate members are their own union's variant, a shared member is typed at the first claimant's record), `packages/cli/test/drt-variant-shape-collision.test.ts` (DRT over the 20 emitted functions, oracle built by the real toolchain, 120 cases each, seed 0x7e0f0641). Both spawning tests added to `SPAWNING_TESTS` (membership-only, §8).
- Scope amendment (§6.3): `touches` gains `packages/cli/test/drt-variant-shape-collision.test.ts`: Instruction 2 asks for a DRT run, and a test outside `packages/cli` may not import `packages/cli/src` (check-lean-seam rule (c), as `variant-cast.test.ts` notes). No active task touches it (new file).
- Claim note: the claim commit 764b45ae also added `T-P6-41` to `T-BLT-37`'s `depends_on` (todo, touches `expr.ts`): `check-plan --write` refused the claim without it (D-01 V10).
- Acceptance:
  - `npx vitest run packages/translate/test/variant-shape-collision.test.ts` → exit 0, 4 passed
  - Mutation, reverting the fix (`expr.ts` and `convert.ts` from `main`): `variant-shape-collision.test.ts` → 2 failed (`every function is emitted…`, `every row agrees with Node`: `Invalid field data … Union_SharedSecond.data` (local, option local, field path), `Union_BoolSecond.data`, `Union_ByKind.data`); the DRT test fails too (the oracle does not build). Reverting T-P2-82's identity instead (`variantRecordOf` ignores `ownUnions`): the front test fails 2 (`OutcomeOk` for `altData`); the Lean and DRT tests stay green, as the translator now narrows a separately declared member typed at another union's record the same way (same shape).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or schema; `vitest.config.ts` gains only two `SPAWNING_TESTS` entries)
- Cheap gates (final tree cfa53267): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0 (642 tasks valid, 3 warnings: the two stale trackers on the branch, by design, and the T-P2-96/T-P6-33 spec/README.md overlap, not mine); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/conversion-point-guard.test.ts` + the three new tests → exit 0, 23 passed.
- Pre-review gate (final tree): `npx vitest run packages/translate` → exit 0, 146 files, 2755 passed; `npx vitest run packages/front` → exit 1, 7585 passed, 1 failed: `scale-sweep.test.ts > 10,000 interfaces … within 20 s` (23164 ms, load 60 to 90); re-run alone (§11.10) → passed, load 21.12 (the same load flake the train wf37-train-7 reproduced on `main`; the diff changes no front source); `npx vitest run packages/cli` → exit 0, 31 files, 857 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus → each exit 0.
- Implementer mutations (each against the three new tests):
  - tag rule forced to the other union's tag → killed (Lean `Invalid field data … Union_ByKind`, refusal test)
  - `heldTag` never consulted → killed (same)
  - same-Lean-type refusal removed → killed (Lean application type mismatch, refusal test)
  - `sameShape` always true → killed (same)
  - same-record short-cut removed (`variant.record !== narrowed`) → killed (`wrapData`, an own nominal variant, refused)
  - `sameShape` counts two undefined shapes as equal → killed (`wrapSecondToFirst` emitted, Lean type mismatch)
  - local site / option-local site / field-path site restricted to the own union (the pre-fix rule) → each killed (Lean `Invalid field data`; `maybeSecond`, `holderData`)
  - narrowing through the narrowed record's union instead of the declared one → killed (Lean type mismatch)
  - survivor, equivalent on every reachable input: `heldTag`'s `!f.optional` removed. The field it reads is the declared union's discriminant held by a record of the same member (shared declaration) or claimed with equal optionality (`claimantOf`), and a union whose tag is optional is refused TSL-E103, so an optional field of that name never reaches it; kept as the soundness guard (an absent optional key names no variant).
- Regenerated artifacts: unchanged (goldens and corpus byte-identical; no corpus module hits the new path).
- Baseline-only: n/a (no full run by the implementer, §7).
- Open (pre-existing, not filed; for the orchestrator): (1) a type predicate narrowing a union to an intersection (`u is Extract<OutAlt, …> & Extra`) emits `u.extra` on the union value (Lean `Invalid field`): the narrowed type is no variant record, so this task's path does not see it. (2) T-P2-82's reviewer's Schema case (one Schema struct in two `Schema.Union`s) and `Extract<P,…> | Extract<Q,…>` were not probed here. (3) The refusals above could become emissions only with a conversion at the narrowing, which D-02 forbids outside `emitExpr`; a front-side identity (typing the narrowed reference at its declared union's variant, in the lowering) would serve them and is outside `touches`.
- Next: reviewer: §9 (train); expected byte-identical generators; the new tests need the Lean toolchain.

### 2026-12-03T11:20Z · wf37-rev-T-P6-41 · review → in-progress (changes requested)
- Step 1 (diff): 8 files, all inside `touches` plus the two membership-only `SPAWNING_TESTS` entries (§8); tracker diff vs `main` empty. Deviations 1, 2, 4, 5, 6 accepted. Deviation 3 (TSL-E500 refusals instead of emission) accepted on evidence: a reviewer probe (scratch fixture, deleted) with `byKindSelf`/`byKindPass` (narrowed `ByKind` value returned or passed as `ByKind`) and `wrapSecondSelf`/`wrapSecondPass` gives, on `main`'s `expr.ts`, Lean `Invalid field data … Union_ByKind` / `Invalid field inner … Union_WrapSecond` (status 1), and on the branch 4 TSL-E500 refusals with the rest of the module elaborating (status 0): no function that compiled before is refused now.
- Step 2 (acceptance): `npx vitest run packages/translate/test/variant-shape-collision.test.ts packages/front/test/variant-shape-collision.test.ts packages/cli/test/drt-variant-shape-collision.test.ts` → exit 0, 3 files, 8 passed. Reverting the fix (`expr.ts` from `main`) → translate test 3 failed (Lean `Invalid field data … Union_SharedSecond` ×3, `Union_BoolSecond`, `Union_ByKind`), DRT test fails (oracle does not build): the mutation acceptance line holds.
- Step 3 (independent mutations, each against the three new tests + `conversion-point-guard.test.ts`):
  - tag rule always `heldTag` (never the other union's tag) → killed (3 tests + DRT)
  - refusal condition `&&` → `||` → killed (4 tests)
  - option-local unwrap binding dropped → killed (Lean rows + DRT)
  - variant lookup → `declared.variants[0]` → killed (4 tests)
  - refusal disabled → killed (3 tests + DRT)
  - **SURVIVOR: `heldTag` accepts string literals only (`|| typeof held.value === "boolean"` removed)** → 16 passed. Not equivalent: reviewer probe `type Mixed = { _tag: "A"; success: true; data: number }; type ByTagM = Mixed | { _tag: "B"; success: true; code: number }; type BySuccess = Mixed | { _tag: "A"; success: false; note: string }; function bySuccess(u: BySuccess) { return u.success ? u.data + 1 : u.note.length }` → branch: refused TSL-E500 (the new detail), module elaborates; mutant: emitted, Lean `Invalid field data … Union_BySuccess` (status 1), i.e. the crash class this task removes, for a boolean-tagged (zod-style) union sharing a member with a `_tag` union.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/conversion-point-guard.test.ts` → 15 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → all steps passed. Load 15–17.
- Step 5 not run (not approving).
- Findings (to fix before the next review):
  - [ ] Kill the `heldTag` boolean-arm survivor: add to the fixture a shared-by-declaration member whose second union is discriminated by a BOOLEAN field and the first by `_tag` (e.g. the `Mixed`/`ByTagM`/`BySuccess` probe above, with a narrowing read such as `bySuccess`), assert its TSL-E500 refusal and detail in `packages/translate/test/variant-shape-collision.test.ts` (and the updated function counts in the front test and the refusal list), and show that removing `|| typeof held.value === "boolean"` in `heldTag` fails that test.
  - [ ] File the "Open, not filed" item (1) (a type predicate narrowing a union to an intersection, `u is Extract<…> & Extra`, emits `u.extra` on the union value, Lean `Invalid field`) per PROTOCOL §6 step 5 (a plan commit on `main` under the lock), or name the existing task that covers it; §6.5 says discovered work is filed, not left in the handoff. Items (2) and (3) may stay as notes.
- Baseline-only: n/a (no full run).

### 2026-12-03T10:40Z · wf37-impl-T-P6-41 · in-progress → review
- Did (reviewer finding 1, the `heldTag` boolean-arm survivor): fixture `packages/front/test/fixtures/variant-shape-collision/input.ts` gains the reviewer's probe: `Mixed = { _tag: "A"; success: true; data: number }` shared by declaration by `ByTagM` (discriminated by `_tag`) and `BySuccess` (discriminated by the boolean `success`), with `bySuccess` (a narrowing read). The narrowed `u` of `BySuccess` is typed at `ByTagMA` (which keeps `success: true`), so the tag is the boolean `true` the record holds (`heldTag`'s boolean arm), and the two variant records are two Lean types: refused TSL-E500. `packages/translate/test/variant-shape-collision.test.ts`: the refusal list (emitted comments and `translate()` outcomes, now in id order) gains `bySuccess`, its detail is asserted (`… union \`BySuccess\` narrowed to its \`true\` member … union \`ByTagM\` …`), and details are looked up by id. `packages/front/test/variant-shape-collision.test.ts`: 24 functions; `bySuccess`'s receiver is `ByTagMA`, a record holding `success: true`. `packages/cli/test/drt-variant-shape-collision.test.ts`: comment names `bySuccess` among the refused (not a DRT candidate; the oracle still builds the module).
- Did (reviewer finding 2): filed the "Open" item (1) as **T-P6-42** (a type predicate narrowing a union to an intersection emits a projection on the union value), plan commit 3e3ebdb2 on `main` under the lock (`check-plan --write`, both trackers committed by path, `--check-trackers` → exit 0, lock released by trap). No existing task covered it (`grep` of open `.plan`/`.tasks` tasks for predicate/intersection narrowing). Re-probed before filing with a scratch fixture (deleted): on this branch and with `main`'s `expr.ts`, `rich(u) = isRich(u) ? u.extra + u.data : 0` emits `TsLean.JsNum.add u.extra u.data` on `Union_OutAlt`, Lean `Invalid field extra … Union_OutAlt.extra` (status 1). T-P6-42 depends on T-P6-41 (both touch `expr.ts`). Items (2) and (3) stay notes.
- Mutation (the survivor): `heldTag` accepts string literals only (`|| typeof held.value === "boolean"` removed) → killed: `variant-shape-collision.test.ts` 3 failed (emitted refusal list, refusal list/detail, `every row agrees with Node`: Lean `Invalid field data … Union_BySuccess.data`); `conversion-point-guard.test.ts` green. Restored.
- Acceptance:
  - `npx vitest run packages/translate/test/variant-shape-collision.test.ts` → exit 0, 4 passed
  - Mutation (reverting the fix): unchanged from the previous entry
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception; this round changes only test and fixture files)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0 (642 tasks valid on the branch, 3 warnings: two stale trackers by design, T-P2-96/T-P6-33 overlap not mine); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/conversion-point-guard.test.ts` + the three T-P6-41 tests → exit 0, 5 files, 23 passed.
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 146 files, 2755 passed; `npx vitest run packages/front` → exit 0, 120 files, 7586 passed; `npx vitest run packages/cli` → exit 0, 31 files, 857 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus → each exit 0. Load 22–35 during the runs.
- Regenerated artifacts: unchanged. Baseline-only: n/a (no full run by the implementer, §7).
- Next: reviewer: §9 (train).

### 2026-12-03T10:56Z · wf37-rev-T-P6-41 · review → review (approved (train))
- Re-review after the change request (§9 step 2, steps 1 to 4 for the new diff, finding-specific tests and mutations, pre-merge gate on the final tree).
- Step 1 (diff): the round's diff (3a66e44d..c9889d9d) touches only the fixture, the three T-P6-41 tests and this file, all inside `touches`; whole branch vs `main`: 8 files inside `touches` plus the two membership-only `SPAWNING_TESTS` entries (§8, no §7 exception (b)); tracker diff vs `main` empty. Finding 1: the `Mixed`/`ByTagM`/`BySuccess` probe and `bySuccess` are in the fixture, the refusal and its detail are asserted, the front count is 24 and `bySuccess`'s receiver `ByTagMA` (holding `success: true`) is asserted. Finding 2: T-P6-42 filed in plan commit 3e3ebdb2, an ancestor of `main` (status todo, depends_on T-P6-41, touches expr.ts and its own fixture/test). Deviations accepted: the .plan filing needs no FINDINGS/EXIT edits (those are .tasks rules); the 10:40Z stamp out of order with the earlier local-time stamps is cosmetic.
- Step 2 (acceptance, branch head c9889d9d): `npx vitest run packages/translate/test/variant-shape-collision.test.ts packages/front/test/variant-shape-collision.test.ts packages/cli/test/drt-variant-shape-collision.test.ts packages/translate/test/conversion-point-guard.test.ts` → exit 0, 4 files, 16 passed. Reverting-the-fix acceptance line: verified in the previous review (unchanged code).
- Step 3 (mutations, independent):
  - finding-specific: `heldTag` boolean arm removed (`|| typeof held.value === "boolean"`) → killed: translate test 3 failed (emitted refusal list, refusal list/detail, Lean `Invalid field data … Union_BySuccess.data`), DRT test fails (oracle does not build). Restored.
  - `heldTag` string arm removed (boolean only) → killed (translate test 3 failed). Restored.
  - test-side: fixture `bySuccess` renamed → front + translate tests 3 failed (receiver identity, refusal list, refusal detail). Restored.
  - survivors: none.
- Step 5 (train): rebased onto `main` 335b95f5 (12 commits replayed cleanly; `vitest.config.ts` merged with main's changes, only the two T-P6-41 entries differ). R4: `touches` lists no regenerated artifact; `gen-tsir-goldens --check` → 51 byte-identical, `gen-corpus-lean --check` → 138 byte-identical on the rebased tree.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0 (643 tasks valid, 2 warnings: the two stale trackers on the branch, by design).
- Pre-merge gate (rebased tree): `npx vitest run packages/translate` → exit 0, 146 files, 2755 passed; `npx vitest run packages/front` → exit 0, 120 files, 7586 passed; `npx vitest run packages/cli` → exit 0, 31 files, 857 passed; `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh → each exit 0 (all steps passed). Load 15 to 36 during the runs; no flakes.
- Note for the orchestrator: T-P2-83 (claimed, Stryker raise on `expr.ts` slice s01) does not list `expr.ts` in `touches` and does not depend on T-P6-41; this task adds code to `expr.ts` (`variantNarrowing`, `heldTag`, `sameShape`, `narrowedVariant`), so its mutant set changes when this merges.
- `pnpm check` exits 0: left to the merge train (§9.1). Baseline-only: n/a (no full run by the reviewer, train).
- Verdict: approved (train)
- train: ready

### 2026-12-03T12:55Z · wf37-train-8 · review → done (merge train §9.1)
- Board: `.git/tsl-train` written under the §5 lock (train wf37-train-8: T-P6-41 at b5fd2edc, `main` 335b95f5); `train: ready` verified in the reviewer handoff.
- Stack: detached worktree `../tsl-train-wf37-8`; `main` 335b95f5 was already an ancestor of the branch, so the stack top was b5fd2edc. R4: no regenerated artifact listed; nothing regenerated.
- Full gate on b5fd2edc (`pnpm check`, detached, started at load 20.30): exit 1, 94 steps, only `vitest` failed: 4 failed / 14691 passed. 3 are the known `evaluate-decision.differential` baseline; 1 is `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? (outside) …" (`verdict` fail, a timeout-shaped test), which passed re-run alone (§11.10: `-t` → 1 passed; whole file → 43 passed), load 31.26 / 27.86 / 36.71. Every other check-step passed.
- `main` moved during the gate to c9100f14 (T-P2-104: check-step 68 per-test time budgets of the tsir/front/translate suites, `tests/test-time-budget.test.ts`, one `vitest.config.ts` line; no `packages/**`). §9.1 step 6: rebased the stack onto c9100f14 (13 commits, clean; `vitest.config.ts` auto-merged) and re-ran what the new commits can affect: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → all steps passed (11859 tests judged, 0 over budget; load 23.65–25.36); `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `npx vitest run tests/test-time-budget.test.ts tests/vitest-projects.test.ts` + the three T-P6-41 tests + `conversion-point-guard.test.ts` → 6 files, 43 passed.
- full gate: train wf37-train-8, pnpm check baseline-only (3 known evaluate-decision.differential + 1 drt-gate load timeout passing alone at load 31.26); rebased onto c9100f14 with step 68 and affected tests green
- Baseline-only: yes.
