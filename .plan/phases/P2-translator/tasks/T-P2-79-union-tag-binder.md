---
id: T-P2-79
title: "A union variant whose tag is `v` makes the emitted narrowing `| .v v => some v` fail to elaborate: the pattern variable `v` resolves to the constructor `v` of the union's own namespace"
phase: P2
lane: translate
status: done
owner: wf36-impl-T-P2-79
claimed_at: "2026-12-02T13:28:42Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/unions.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/fixtures/union-tag-binder/**"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-79 — A variant tag that spells the narrowing's binder breaks the union's Lean

## Goal

Every string tag a discriminated union may carry emits a union whose `tsAs_<tag>` narrowings elaborate; the binder of the narrowing pattern never coincides with a constructor name.

## Why

Found by T-P2-51 (wf30-impl-T-P2-51, 2026-12-01) while writing its Lean test: `type Bad = { readonly kind: "UP"; readonly z: number } | { readonly kind: "v"; readonly w: number }` emits (`packages/translate/src/unions.ts` l.87, `` `  | .${mangleIdent(v.tag)} v => some v` ``)

```lean
def Union_Bad.tsAs_v : Union_Bad → Option Record_BadV
  | .v v => some v
```

and Lean rejects the module: `Invalid pattern: Not enough arguments to 'v'; expected 1 explicit argument` (inside `Union_Bad.…` the name `v` resolves to the constructor `Union_Bad.v`). LOUD (the module does not elaborate), never silent; but any source union with a `v` tag fails the whole module.

## Read first

- `packages/translate/src/unions.ts`: `tsAs_` and the other generated matchers (l.80-90); how other emitted binders are made fresh.

## Deliverables

- `packages/translate/src/unions.ts`: a binder that no constructor can spell (e.g. a `ᵤ`-escaped or reserved name), in every generated match.
- A test: unions with tags `v`, `_`, and a tag equal to each binder the emitter uses elaborate, and narrowing rows agree with Node in real Lean.

## Instructions

1. Test first (red on `main`): the `Bad` union above with a narrowing reader.
2. Fix the binder; `gen-corpus-lean --check` must stay byte-identical unless the binder changes the corpus text, in which case list the corpus files in `touches` (§8 R1) and regenerate.

## Acceptance criteria

- [x] the union with a `v` tag elaborates and agrees with Node — `pnpm vitest run packages/translate/test/union-tag-binder.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0, or the regenerated corpus is justified
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A binder change in `unions.ts` changes every emitted union in the corpus text unless only the colliding case changes.

## Out of scope

- Synthesized declaration names (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-51 · created
- Probe: the T-P2-51 fixture `packages/front/test/fixtures/synthesized-names/schema.ts` with the tag `v` (the committed fixture uses `y` instead).

### 2026-12-02T15:05Z · wf36-impl-T-P2-79 · in-progress → review
- Did: `unionHelperLines` (`packages/translate/src/unions.ts`) spells the one-component names of the helpers past the union's own constructors through `helperScope`: inside `def Union_X.f` Lean opens the namespace `Union_X`, so a bare identifier that IS a constructor resolves to it. The narrowing binder is the first of `v`, `v'`, `v''`, … no constructor spells (was always `v`: the T-P2-51 probe `| .v v => some v`); `Option`, `some`, `none` become `_root_.Option`, `_root_.Option.some`, `_root_.Option.none` exactly when a constructor spells them. A union whose constructors shadow nothing keeps its text: the corpus is byte-identical (no regeneration, no touches amendment).
- Scope note for the reviewer (local deviation, Goal kept): the Deliverables suggest "a binder no constructor can spell" for every union. No plain Lean identifier is unspellable (`mangleIdent` is injective and any plain identifier is a valid tag), and a global rename would change every emitted union in the corpus (the Pitfall). So the binder is chosen per union, away from that union's constructors: the Goal's "never coincides with a constructor name" holds, and the corpus text does not move. While probing I found that tags `some`/`none`/`Option` break the same helpers by the same mechanism (`Type mismatch` in real Lean on `main`), so those are fixed here too, inside `unions.ts`. Dotted names whose head is a constructor (`TsLean.JsString`, the `TsLeanCorpus.…` references, tags `TsLean`/`TsLeanCorpus`) elaborate unchanged in real Lean, so they are left alone; the `Shadow` rows pin that.
- Filed: T-P2-93 (plan commit 38710884 on `main`): a tag spelling one of the union's own helper DECLARATIONS (`tsTag`, `tsAs_<other tag>`, Lean-derived inductive names) collides with it (`…Union_Probe.tsTag has already been declared` observed). A different class (declaration collision, not name capture), so it is out of this task.
- Test: `packages/translate/test/union-tag-binder.test.ts` + fixture `packages/translate/test/fixtures/union-tag-binder/` (unions `Bad` with tags `UP`/`v`, `Hole` with `_`/`x`, `Primes` with `v`/`v'`/`v''` (each fallback binder is a tag), `Opt` with `some`/`none`, `Shadow` with `Option`/`TsLean`/`TsLeanCorpus`). 3 tests: emitted text (fresh binder, rooted names, and an unshadowed union's text unchanged), 17 Node rows as `#guard`s in real Lean, and a control (a wrong guard is rejected). Red on `main`'s `unions.ts` (2 failed: text + rows; Lean `Invalid pattern: Not enough arguments to 'v'` and `Type mismatch` for `Opt`), green on the branch. Classified in `SPAWNING_TESTS` (membership-only, §8; `tests/vitest-projects.test.ts` green). No `fixtures/README.md` row: translate test fixtures carry none (convention of `lean-reserved-names`, `literal-tag-unions`).
- Acceptance:
  - `npx vitest run packages/translate/test/union-tag-binder.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the vitest config change is a `SPAWNING_TESTS` entry only)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (609 tasks valid, warnings only: stale tracker on the branch, an unrelated P6 overlap); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean.
- Pre-review gate: `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 117 files, 2063 passed (final tree); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → ok; `--step 75-lake-corpus` → ok. Steps 71/72/73/76 not affected (no TSIR, refusal-code, assumption or Lean library change). Load during the runs: 23 to 51 (shared machine).
- Implementer mutations (each run on the focused test; all killed):
  - binder loop removed (always `v`) → text test + rows test (Lean `Not enough arguments to 'v'`)
  - binder `while` → `if` (one prime at most) → text test (`Primes` wants `v'''`) + rows test
  - `rooted` never roots → text test + rows test (`Opt`, `Shadow` fail in Lean)
  - `rooted` always roots → text test (an unshadowed union must keep its text; also caught by `gen-corpus-lean --check`). Equivalent in Lean, killed on the text-preservation contract.
  - `some` never rooted → text + rows; `none` never rooted → text + rows; `Option` never rooted → text + rows
  - the arm ignores the computed binder (literal `v`) → text + rows
  - (first iteration, superseded) rooting the dotted names `TsLean.JsString`, the union and record references and the tag terms survived the rows test (real Lean resolves them globally), so that rooting was removed as unneeded rather than kept on a text-only test.
- Determinism: `gen-corpus-lean --check` byte-identical (generator unchanged in behaviour for the corpus).
- Diff: `git diff --stat main...HEAD` → the task file, `packages/translate/src/unions.ts`, `packages/translate/test/union-tag-binder.test.ts`, `packages/translate/test/fixtures/union-tag-binder/{input.ts,tsconfig.json}`, and the one `SPAWNING_TESTS` line of `vitest.config.ts` (§8: counts as inside). No tracker edits on the branch.
- Open: none. Next: T-P2-93.

### 2026-12-02T15:40Z · wf36-rev-T-P2-79 · review → review (approved (train))
- Verdict: approved (train). Not a solo exception: no §7 (a)/(b) path (the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry, §8), not an exit task, `priority: normal`.
- Step 1 (diff): `unions.ts` `helperScope` + `unionHelperLines`, new test + fixture, one `SPAWNING_TESTS` line; inside touches. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations judged: per-union binder accepted (no plain identifier is unspellable; a global rename would move every corpus union, the Pitfall; the Goal "never coincides with a constructor name" holds, verified with `v`/`v'`/`v''`); rooting `Option`/`some`/`none` accepted (same mechanism, same function, reproduced as `Type mismatch` on `main`'s `unions.ts`); T-P2-93 filing is a distinct class (declaration collision); no `fixtures/README.md` row matches the convention (0 of 69 translate test fixture dirs have one).
- Step 2 (acceptance, re-run by the reviewer): `npx vitest run packages/translate/test/union-tag-binder.test.ts` → exit 0, 3 passed; with `main`'s `unions.ts` swapped in → 2 failed (text; rows: Lean `Invalid pattern: Not enough arguments to 'v'` ×5, `Type mismatch` ×2), restored. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical. `pnpm check` → the merge train (§9.1).
- Step 3 (independent mutations, all killed; focused test): binder loop disabled → text + rows; `none` rooted to `_root_.Option.some` → text + rows; arm builds bare `some` → text + rows; pattern binds literal `v` → text + rows; fallback arm bare `none` → text + rows; narrowing type bare `Option` → text + rows; ctor set built from `tsAs_<tag>` names → text + rows; test: control asserts the true value (7) → control fails; test: `Primes` rows dropped → rows test (count 17). Survivors: none.
- Step 3 (throwaway probes, deleted): a union with tags `v`/`some`/`Option`/`none` together (binder `v'`, all three rooted), a boolean-tag union (text unchanged), a union with tags `_root_`/`v` → module elaborates, 6 Node rows agree in real Lean (`Tests 2 passed`).
- Rebased onto `main` 38710884 (plan commits only; clean). R4: the task lists no regenerated artifact; `gen-tsir-goldens --check` → 51 byte-identical, `gen-corpus-lean --check` → 138 byte-identical.
- Pre-merge gate (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (warnings: stale tracker on the branch, T-P6-21/T-P6-37 overlap, unrelated); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean; `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 117 files, 2063 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed. Load 1-min 37-46 during the runs (shared machine), no flakes.
- baseline-only: n/a (full gate deferred to the train).
train: ready

### 2026-12-02T15:07Z · wf36-train-1 · review → done
- full gate: train wf36-train-1, pnpm check exit 0 on the stack top d850fd8c (main 38710884 + T-P2-79 + T-P0-36), run-check: all steps passed; vitest 3 failed | 13789 passed, the 3 failures being the baseline KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only); load 1-min 24 to 67 during the run
- Merged by the train in stack order (1 of 2); R4: no regenerated artifact listed by either carried task, nothing regenerated.
