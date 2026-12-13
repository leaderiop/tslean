---
id: T-P6-42
title: "A type predicate that narrows a union to an intersection (`u is Extract<U, …> & Extra`) emits a field projection on the union value, which Lean rejects: refuse it, or emit a sound read"
phase: P6
lane: translate
status: done
owner: wf54-impl-T-P6-42
claimed_at: "2026-12-13T11:29:48Z"
size: M
priority: normal
depends_on: [T-P6-41]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/test/fixtures/predicate-intersection-narrowing/**"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/refused-owner.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-42 — a type predicate narrowing a union to an intersection

> **Found by:** T-P6-41's implementer (wf37-impl-T-P6-41, 2026-12-03), filed at the request of T-P6-41's reviewer
> (wf37-rev-T-P6-41, PROTOCOL §6 step 5). Pre-existing on `main` (be9bc410), outside T-P6-41's path: the narrowed type
> is a merged record (an intersection), not a variant record, so `variantNarrowing` never sees it.

## Goal

A value of a discriminated union narrowed by a user type predicate to an intersection of one of its members with an
extra record (`u is Extract<U, { _tag: "Ok" }> & Extra`) never reaches Lean as a projection on the union value. Either
the declaration is refused with a named TSL-E5xx detail (the Lean union value holds no field of `Extra`), or, where the
read is a field of the member itself, it is emitted through the union's `tsAs_<tag>`; the module elaborates either way.

## Why

Probe (scratch fixture on T-P6-41's branch tree and on `main`'s `expr.ts`, both the same):

```ts
export type OutAlt = { _tag: "Ok"; data: number } | { _tag: "Bad"; code: number }
export type Extra = { extra: number }
export function isRich(u: OutAlt): u is Extract<OutAlt, { _tag: "Ok" }> & Extra { return u._tag === "Ok" }
export function rich(u: OutAlt): number { return isRich(u) ? u.extra + u.data : 0 }
```

All three functions are extracted. The narrowed `u` is typed at a merged record `Merged_tagDataExtra` (canonical shape
`Shape_tag_data_extra_…`); the translator emits `TsLean.JsNum.add u.extra u.data` on `u : Union_OutAlt`, and Lean
rejects the module: `Invalid field 'extra' … Union_OutAlt.extra` and `Invalid field 'data' … Union_OutAlt.data`. The
declaration is emitted, not refused, so every function of the module is lost when its Lean is compiled (corpus build
or a DRT oracle build), the same crash class T-P6-41 removed for shared variant members. Note that the predicate is a
claim the checker trusts: at run time the value may lack `extra`, and the Lean `Union_OutAlt` value has no such field
at all, so a read of `extra` has no sound emission today.

## Read first
- `packages/translate/src/expr.ts` `narrow`, `variantNarrowing` (T-P6-41), and the field-read path that projects on
  the receiver's Lean type
- `packages/front/src/types.ts` how an intersection narrowing is typed (the `Merged_*` record)
- `packages/translate/test/variant-shape-collision.test.ts` (the real-Lean `#guard` probe pattern and its refusal test)

## Instructions
1. Find where a field read on a value whose DECLARED type is a union is emitted when the use type is a record that is
   no variant of that union (here a merged record). Decide: refuse (TSL-E500 with a detail naming the union and the
   predicate's narrowed type) for any field not held by the member, and, if principled under D-02 (a narrowing converts
   nothing), read fields of the member itself through `tsAs_<tag>`. Record why.
2. Fixture `packages/front/test/fixtures/predicate-intersection-narrowing/` (with a `fixtures/README.md` provenance row
   if the convention requires it; amend `touches` per §6.3): the probe above, a read of a member field only
   (`isRich(u) ? u.data : 0`), a string- and a boolean-tagged union, and a control function on the same union that is
   emitted unchanged.
3. Test through the real Lean compiler: the module elaborates; the refused declarations carry the named detail; the
   emitted ones agree with Node as `#guard` rows.

## Acceptance criteria
- [x] The fixture's module elaborates in real Lean, refused declarations carry their code and detail, every emitted
      function's Node rows hold as `#guard`s — `npx vitest run packages/translate/test/predicate-intersection-narrowing.test.ts` → exit 0
- [x] Mutation: removing the new refusal/narrowing makes that test fail with the Lean `Invalid field` error — recorded in the handoff
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- D-02 Decision 8c: one conversion point (`emitExpr`); `conversion-point-guard.test.ts` rejects a conversion added at
  a narrowing (T-P6-41's first attempt).
- New spawning tests must be classified in `SPAWNING_TESTS` (`tests/vitest-projects.test.ts` rule (d)).

## Out of scope
- Shared variant members (T-P6-41). Schema structs in two `Schema.Union`s and `Extract<P,…> | Extract<Q,…>` (noted,
  not probed, by T-P6-41).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13T13:40Z · wf54-impl-T-P6-42 · in-progress → review
- Did: `packages/translate/src/expr.ts` `memberNarrowing` / `memberFieldReceiver` / `refuseMemberWhole`. A value declared at
  a union (a local, or a field stored at the union) and typed at a record that holds one of the union's tags but is no
  variant record and no class narrowing (the front's `Merged_*` record of `u is Extract<U, …> & Extra`) is narrowed as
  follows: its tag read is the member's literal; a read of a field the member itself holds, at the same optionality and
  Lean type, is the read on the union's own variant through `tsAs_<tag>` (`(tsAs_Ok u).getDM (failModel …)`, a wrong
  predicate a model failure exactly as for every other narrowing); a read of any other field is refused TSL-E500
  ("`.extra` of a value of the union `OutAlt` narrowed to `Merged_tagDataExtra-…` (an intersection of its `Ok` member
  with a record the union does not hold, as a type predicate narrows it) has no emission: … the member holds no field
  `extra` of the narrowed record's optionality and type"); a read of the narrowed value whole (passed on, returned, an
  optional-chain read, or declared optional: `U | undefined` local or optional field) is refused TSL-E500 ("… has no
  emission as a value: only the `Ok` member's own fields are read from it"). Why the member read is principled under
  D-02: it converts nothing (it is the same `tsAs_<tag>` extraction `variantNarrowing` emits, no record is rebuilt, no
  site is read; `conversion-point-guard.test.ts` green); the extra fields have no sound emission (the Lean union value
  holds none of them, and at run time the value may lack them since the checker trusts the predicate); the whole value
  has no Lean value of the merged record to build.
- Fixture `packages/front/test/fixtures/predicate-intersection-narrowing/` (input.ts + tsconfig.json; no
  `fixtures/README.md` row: the sibling translate fixtures, e.g. `variant-shape-collision`, have none, so the convention
  does not require one): the task's probe (`rich`), a member-field read (`richData`), the tag read (`richTag`), a
  `kind`-tagged and a boolean-tagged (`success`) union, a holder path, the value whole (`richBack`, `richWhole`,
  `holderWhole`), an optional-chain read, a member field of another optionality (`optV`), the optional-declared cases,
  and tag-narrowing controls on each union (`altControl`, `shapeControl`, `resControl`) emitted unchanged.
- Scope amendment (§6.3): `packages/translate/test/refused-owner.test.ts` added to touches. Its T-P2-54 guard "rebuilds
  the narrowed value only as a record that is the variant's fields plus the tag" asserted that a tag-holding record that
  is not exactly the variant's fields stays a projection `e.n` on the union value (the very shape that does not elaborate,
  this task's crash class). Under this task those rows are read through `tsAs_Boom` (class has an extra field; variant
  has an extra field) or refused TSL-E500 (field of another type / optionality / name); the record is still never
  rebuilt, and a record holding no tag of the union still stays a projection. The guard now asserts exactly that. No
  active task touches the file (checked on main at d2d5e392). `vitest.config.ts`: one `SPAWNING_TESTS` entry only (§8,
  membership-only; counts as inside touches).
- Acceptance:
  - `npx vitest run packages/translate/test/predicate-intersection-narrowing.test.ts` → exit 0, 4 passed (module
    elaborates in real Lean; 9 refused declarations with code and detail; 31 Node rows hold as `#guard`s; control guard
    rejected)
  - Mutation M0 (the whole change removed: field interception and the three whole-value refusals) → the test fails, 3
    of 4, with Lean `Invalid field` errors (`_tag`, `data`, `extra`, `label`, `meta`, `r`, `v` on `Union_*`)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile,
    lakefile, toolchain or schema change; `vitest.config.ts` change is `SPAWNING_TESTS` membership only)
- Implementer mutations (mutation → killing test; targeted run of predicate-intersection-narrowing + refused-owner):
  - M1 field interception removed → predicate-intersection-narrowing (3 tests), refused-owner "rebuilds … plus the tag"
  - M2 `narrow` whole refusal removed → predicate-intersection-narrowing ×3 (Lean `Invalid field`)
  - M3 field-path whole refusal removed → predicate-intersection-narrowing ×3 (Lean `Invalid field`)
  - M4 `Option U` local whole refusal removed → predicate-intersection-narrowing ×3 (Lean `Invalid field`)
  - M5 tag-read branch removed → predicate-intersection-narrowing ×3
  - M6 `own === undefined` removed → predicate-intersection-narrowing ×4
  - M7 `typed === undefined` removed → refused-owner "rebuilds … plus the tag" (field of another name row)
  - M8 optionality check removed → predicate-intersection-narrowing ×3 (`optV`), refused-owner
  - M9 Lean-type check removed → refused-owner "rebuilds … plus the tag" (field of another type row)
  - M10 `expr.optionalChain` guard removed → predicate-intersection-narrowing ×3 (`richChain`, Lean `Invalid field`)
  - M13 `variantNarrowing` precheck removed → refused-owner "rebuilds … plus the tag" (class record intercepted)
  - M14 `variant === undefined` guard removed → predicate-intersection-narrowing ×4, refused-owner ×2
  - M16 field-path branch inverted → predicate-intersection-narrowing ×3
  - Survivors resolved: M11 (`!obj.optionalChain` on the receiver link) and M12 (`variantOf` precheck) were equivalent
    on every reachable input (a chained receiver link over an optional holder has no record holder, so `fieldTypeOf`
    is already undefined; a variant record is `variantNarrowing`'s: defined, refused, or the same failed tag lookup) and
    were deleted (commit "drop two guards"). M15 (`record?.k !== "record" || variantRecord?.k !== "record"`) survives
    and is kept as a type narrowing: `heldTag` is defined only on a record declaration and a union's variant is always a
    record declaration, so it is equivalent on every reachable input.
- Pre-review gate:
  - `npx vitest run packages/translate` → exit 0, 177 files, 3197 passed
  - `npx vitest run packages/front` → exit 0, 136 files, 8237 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/predicate-intersection-narrowing.test.ts` →
    exit 0, 11 passed
  - check-steps (one module at a time, `node --input-type=module -e … ./scripts/check-steps/<NN>.mjs`):
    74-corpus-lean exit 0 (148 corpus files byte-identical); 71-census-freshness exit 0 (qadi census fresh);
    88-census-generality-fresh exit 0 (generality census unchanged); 75-lake-corpus exit 0 (TsLeanCorpus builds,
    axioms clean). No regenerated artifact changes (corpus byte-identical, censuses fresh).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok;
  `node scripts/check-plan.mjs` → exit 0 (688 tasks valid; tracker-stale warning only, by design on a branch).
- `git diff --stat main...HEAD`: the task file, the fixture dir, `expr.ts`, the new test, `refused-owner.test.ts`
  (amended touches), `vitest.config.ts` (SPAWNING_TESTS entry). No tracker edits.
- Load: /proc/loadavg 9–17 throughout; no flake seen.
- Open: none. Noted, not done: a member-field read of a value declared optional (`U | undefined`) narrowed to an
  intersection could be emitted (unwrap, then `tsAs_<tag>`); it is refused today (conservative).

### 2026-12-13T14:20Z · wf54-rev-T-P6-42 · review → in-progress (changes requested)
- Step 1: diff matches Deliverables (refuse extra fields / whole value, member fields through `tsAs_<tag>`, no conversion
  added: `conversion-point-guard.test.ts` green); Out of scope respected; `git diff --name-only main...HEAD --
  .plan/TRACKER.md .tasks/TRACKER.md` empty. Deviations accepted: `refused-owner.test.ts` touches amendment (its old rows
  asserted the projection `e.n` on the union value, this task's crash class; the new rows keep "never rebuilt");
  `SPAWNING_TESTS` membership-only entry; no `fixtures/README.md` row (sibling translate fixtures have none); refusing
  the `U | undefined` member read (conservative, sound).
- Step 2: `npx vitest run packages/translate/test/predicate-intersection-narrowing.test.ts` → exit 0, 4 passed.
  Acceptance mutation (field interception removed, R1 below) → 4 tests fail with Lean `Invalid field` errors: confirmed.
- Step 3, reviewer mutations (run: predicate-intersection-narrowing + refused-owner):
  R1 `memberFieldReceiver` call removed → killed (4 tests); R2 tag-literal branch removed → killed (3); R3 `narrow`
  whole refusal removed → killed (Lean invalid field); R4 `Option U` whole refusal removed → killed; R5 path whole
  refusal removed → killed; R6 `expr.optionalChain` guard removed → killed; R7 optionality check removed → killed;
  R8 Lean-type check removed → killed (refused-owner); **R9 `holder.bindings` → `[]` in the field-path receiver
  (`memberFieldReceiver`, last line) → SURVIVES.**
- Throwaway probe (real Lean, untracked, deleted): R9 is reachable. `type Outer = { _tag: "A"; inner: OutAlt } | { _tag: "B" }`,
  `nested(x: Outer) = x._tag === "A" && isRich(x.inner) ? x.inner.data : 0` emits the holder `x` through its own
  narrowing binding (`let x_A_18 ← (Union_Outer.tsAs_A x).getDM …`, then `tsAs_Ok x_A_18.inner`); it elaborates and its
  `#guard`s hold (A/Ok 4 → 4, A/Bad → 0). Under R9 the binding is dropped and the module no longer elaborates
  (unbound `x_A_18`), the crash class this task removes, with no test failing. Also probed and fine: `if`-statement
  narrowing, a `const` local, a lambda capture, the negated predicate, a lying predicate (model failure
  `ModelError.unsupported`, as for every narrowing). Note (not a finding): `isRich(u) && u._tag === "Ok"` is refused
  TSL-E500 ("as a value"), the tag comparison reading `u` whole; on main it was emitted as `u._tag` and did not elaborate,
  so this is no regression.
- Step 4 cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok;
  `node scripts/check-plan.mjs` exit 0 (tracker-stale warning only, by design on a branch);
  `npx vitest run tests/vitest-projects.test.ts packages/translate/test/predicate-intersection-narrowing.test.ts
  packages/translate/test/conversion-point-guard.test.ts` → 19 passed. Also: 74-corpus-lean exit 0 (148 files
  byte-identical); `npx vitest run packages/translate` → 177 files, 3197 passed. Load 8–18.
- Findings (fix, then back to review):
  - [ ] F1: add to the fixture a field-path receiver whose holder carries a binding (e.g. the `Outer`/`nested` function
        above: a union narrowed by its tag, then its union field narrowed by the predicate), with Node rows as
        `#guard`s in `predicate-intersection-narrowing.test.ts` (at least A/Ok, A/Bad, B), and record that mutation R9
        (`holder.bindings` → `[]` in `memberFieldReceiver`) is now killed.

### 2026-12-13T12:31Z · wf54-impl-T-P6-42 · in-progress → review (F1 fixed)
- F1 fixed: fixture function `nested(x: Outer)` (`type Outer = { _tag: "A"; inner: OutAlt } | { _tag: "B" }`,
  `x._tag === "A" && isRich(x.inner) ? x.inner.data : 0`) added to
  `packages/front/test/fixtures/predicate-intersection-narrowing/input.ts`: a field-path receiver whose holder carries its
  own narrowing binding. `predicate-intersection-narrowing.test.ts`: `nested` in SIGNATURES (an `Outer` term case), 3
  Node rows as `#guard`s (A/Ok 4 → 4, A/Bad → 0, B → 0), and a text assertion that the holder binding
  `let x_A_N ← (…Union_Outer.tsAs_A x).getDM` precedes `let inner_Ok_N ← (…Union_OutAlt.tsAs_Ok x_A_N.inner).getDM`.
  Only the fixture and the test changed (inside touches); `expr.ts` unchanged.
- `npx vitest run packages/translate/test/predicate-intersection-narrowing.test.ts` → exit 0, 4 passed (34 Node rows as
  `#guard`s now).
- Mutation R9 (`holder.bindings` → `[]` in `memberFieldReceiver`, last line) → KILLED: 2 tests fail ("member-field reads
  are emitted through the union's `tsAs_<tag>` …": binding regex; "the module elaborates …": Lean
  `Unknown identifier x_A_33.inner`). Restored, `git diff packages/translate/src/expr.ts` empty.
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 177 files, 3197 passed; `npx vitest run packages/front`
  → exit 0, 136 files, 8237 passed; `npx vitest run tests/vitest-projects.test.ts` → 7 passed; check-steps one at a time:
  74-corpus-lean exit 0 (148 corpus files byte-identical), 71-census-freshness exit 0 (qadi fresh),
  88-census-generality-fresh exit 0. 75-lake-corpus not re-run: corpus byte-identical.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok;
  `node scripts/check-plan.mjs` → exit 0 (688 tasks valid; tracker-stale warning only, by design on a branch).
- `pnpm check` exits 0 → deferred to §9 step 5.
- Load: /proc/loadavg 15–24 (waited below 24 before each heavy run); no flake seen.
- Open: none.

### 2026-12-13T12:46Z · wf54-rev-T-P6-42 · review → review (approved (train))
- Re-review after F1 (§9: steps 1-4 for the new diff, finding-specific tests and mutations, pre-merge gate).
- Step 1: new diff since the change request is the fixture function `nested` (`Outer`) and its test entries only;
  `expr.ts` unchanged since the first review (whose step 1-3 results stand). `git diff --name-only main...HEAD --
  .plan/TRACKER.md .tasks/TRACKER.md` empty; `git diff --stat main...HEAD` inside touches (+ `SPAWNING_TESTS`
  membership-only hunk in `vitest.config.ts`). Deviation (handoff heading timestamps out of order) is cosmetic: accepted.
- F1: [x] fixed. Rebased onto main 6c0a16b0 (plan-only commit; clean).
- Step 2: `npx vitest run packages/translate/test/predicate-intersection-narrowing.test.ts` → exit 0, 4 passed.
- Step 3, reviewer mutations: R9 (`holder.bindings` → `[]` in `memberFieldReceiver`) → KILLED, 2 tests (binding regex;
  Lean `Unknown identifier x_A_33.inner`), restored. Test mutation T1 (the `Outer` term always encodes `B`) → KILLED
  (Lean `#guard` for the A/Ok row fails), restored: the new rows are live. No survivors.
- Step 4 / pre-merge gate (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok;
  `node scripts/check-plan.mjs` exit 0 (688 tasks valid; tracker-stale warning only, by design on a branch);
  `npx vitest run packages/translate` exit 0, 177 files, 3197 passed; `npx vitest run packages/front` exit 0, 136 files,
  8237 passed; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/conversion-point-guard.test.ts
  packages/translate/test/refused-owner.test.ts` 19 passed; check-steps one at a time: 74-corpus-lean exit 0 (148 files
  byte-identical), 71-census-freshness exit 0, 88-census-generality-fresh exit 0, 75-lake-corpus exit 0 (axioms clean).
- R4: no regenerated artifact in touches; corpus byte-identical, censuses fresh: nothing to regenerate.
- Not a solo exception (normal priority, no §7 (a)/(b) diff, not an exit task): full gate deferred to the merge train.
- Load: /proc/loadavg 10–16 (last 13.30 13.90 16.41); no flake seen.
train: ready

### 2026-12-13T13:22Z · wf54-train-10 · review → done (merge train)
- full gate: train wf54-train-10, pnpm check exit 0 (baseline-only: yes; 3 KNOWN-FAILURE evaluate-decision.differential
  tests only; Test Files 1 failed | 490 passed (491), Tests 3 failed | 16161 passed (16164); run-check: all steps passed)
  on stack top 69e7de9d9 (main 6c0a16b0b + T-P6-42), detached worktree ../tsl-train-wf54-10.
- R4: no regenerated artifact in touches; nothing regenerated. main did not move during the gate.
- Load: /proc/loadavg 10–21 during the gate; no flake.
