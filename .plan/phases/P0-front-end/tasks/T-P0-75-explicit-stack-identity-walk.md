---
id: T-P0-75
title: "An explicit-stack walk with an identity-keyed visited set (`while (stack.length > 0) { stack.pop() … }`) is refused TSL-E313: extract roleNames and flattenPermissions"
phase: P0
lane: front
status: done
owner: wf54-impl-T-P0-75
claimed_at: 2026-12-12T20:40:37Z
size: L
priority: normal
depends_on: [T-P0-31, T-P0-74, T-P0-79]
human_gate: null
touches:
  - "packages/front/src/lower/**"
  - "packages/front/src/ownership/**"
  - "packages/front/test/explicit-stack-walk.test.ts"
  - "packages/front/test/fixtures/explicit-stack-walk/**"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-304
---

# T-P0-75 — Explicit-stack walks (TSL-E313)

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Found by:** wf43-impl-T-P0-31 (2026-12-11), after T-P0-31 made `Role<string>` a declaration.

## Goal

`apps/iterative-role-names.ts#roleNames` (and `#flattenPermissions` once T-P0-74 lifts its TSL-E110) walk a role graph with `const stack: Array<Role> = [self]; while (stack.length > 0) { const current = stack.pop(); … stack.push(parent) }` and a `seen = new Set<Role>()` keyed on object identity. Since T-P0-31 the parameter maps (`Role__str`), and the body is refused TSL-E313 (`Array#pop` mutates its receiver, the local `stack`). Extract the idiom soundly, or refuse it with a code that names the exact gap, and record why.

## Why

The legacy pipeline extracted this exact idiom by a narrow recognizer (`iterativeRoleSetWalk` in the retired `src/extract.ts`, CCR-EL-083/084): the result is a `Set`, so the visiting order is unobservable and the identity-keyed `seen` set only skips redundant work. T-P2-24 (the 15 IterativeRoleNames theorems) waits on these functions. Under value semantics `seen.has(current)` compares structurally, not by identity: that the result is still the same needs its own argument (two distinct same-shaped roles are visited once instead of twice, which a `Set` result does not observe).

## Read first

- `fixtures/apps/iterative-role-names.ts` (its header comment); the TSL-E313 refusal (`packages/front/src/ownership/`), T-P3-05 backward functions; T-P0-31 handoff.

## Acceptance criteria

- [x] `apps/iterative-role-names.ts#roleNames` and `#flattenPermissions` absent from `refused` in `fixtures/golden/tsir/manifest.json`, with the soundness argument for the identity-keyed set recorded; or refused with a code that names the gap, with T-P2-24 re-planned
- [x] `packages/front/test/receiver-mutation.test.ts`'s corpus census updated
- [x] regenerated TSIR goldens → Lean corpus → digest (R3), qadi census (check-step 71) and DRT pin (check-step 80) in the same change
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T19:00Z · wf54-impl-T-P0-79 · todo → todo (re-plan note; depends_on += T-P0-79)
- T-P0-79 (branch `tsl/T-P0-79-unknown-stack-frame`, in review) implements the TAKING call of an owned local builder (`const x = b.pop()` / `b.shift()`, front `receiver-mutation.ts` `TAKING_MEMBERS`, translator `builders.ts` `TAKEN_ELEMENTS`, EL-COMP-007 §4a, CCR-EL-301), which T-P2-31 did not admit (statement form only).
- Measured on that branch: `apps/iterative-role-names.ts#roleNames` and `#flattenPermissions` move from TSL-E313 (`Array#pop` on the local `stack`) to TSL-E304 (the identity-keyed `seen = new Set<Role>()`). This task's pop/push part is therefore delivered by T-P0-79; what remains is the identity-keyed visited set (TSL-E304) and its soundness argument.
- Edge added: `depends_on` += T-P0-79 (same code paths, `packages/front/src/lower/**`). The planner should rewrite the Goal and acceptance once T-P0-79 is `done` (title and E313 wording are stale after it).

### 2026-12-12T23:30Z · wf54-impl-T-P0-75 · in-progress → review
- Did: the identity-keyed visited set of a last-in-first-out explicit-stack walk is DROPPED by the lowering, so the walk extracts as written (option "extract soundly" of the Goal). New module `packages/front/src/lower/visited-set.ts` (`elideVisitedSets`, `findVisitedSetWalk`), called in `lower/module.ts` right after `desugarMapWriteBacks` (the T-P2-31 precedent for a TSIR rewrite before the receiver-mutation check and the passes), so `TSL-E304` (`ownership/integrate.ts`) never sees the `Set<Role>`. No translator or Lean library change: the remaining walk is the `TsLean.Loop.run` loop T-P0-79 already emits (the Lean `JsSet` model is primitive keys only, so a record-keyed set was not an option inside touches).
- The recognizer is exact (any deviation keeps the set, which stays `TSL-E304`): top-level `const seen = new Set<T>()` (T not primitive, read only by the guard and the mark, counted over the body text); top-level `const stack` array read only by the test, the pop and the pushes; unlabelled `while (stack.length > 0)` whose body is exactly `const current = stack.pop(); if (current === undefined) continue; if (seen.has(current)) continue; seen.add(current);` + a VISIT of three forms only: `out.add(e)` (out a top-level const `Set` of string/boolean elements), `stack.push(x)` (x a STRICT sub-value of current: a non-optional field chain from current or a for…of binding over one), `for (const b of e) <visit>`; every `e` reads only current, the visit's bindings and the parameters.
- Soundness argument (spec 007 §5a, CCR-EL-304, and the module's doc comment): on a finite acyclic graph (every model value), (1) without the set the walk observes no identity, so it computes on the graph what it computes on its unfolding, and terminates (pushes are strictly smaller); (2) with LIFO order and no cycle, when a node is popped again every node reachable from it was already visited, so the walk without the set = the walk with it plus redundant sub-walks that only re-add present elements (string/boolean `add` is a no-op in JS and `TsLean.JsSet`; number elements excluded because the model's frac comparison fails) and leave the stack as they found it: same elements, same insertion order, same first throw. Limit stated: a cyclic argument graph has no model value (no claim, no DRT input); JS terminates on it through the set. Run evidence: `explicit-stack-walk.test.ts` runs the JS walk with and without the set on 300 seeded random DAGs with shared nodes and shared names (insertion order compared), plus a diamond.
- Acceptance:
  - 1: `fixtures/golden/tsir/manifest.json` no longer lists `roleNames`, `flattenPermissions` (nor `flattenAll`, formerly TSL-E217) as refused (`git diff main...HEAD -- fixtures/golden/tsir/manifest.json`: three refused rows and two E304 diagnostics removed); argument recorded in spec 007 §5a. T-P2-24 needs no re-plan: its two blockers are gone.
  - 2: `receiver-mutation.test.ts` "T-P0-47 the corpus": the three functions extracted, no E304 on the file → `npx vitest run packages/front/test/receiver-mutation.test.ts` 53 passed.
  - 3: `gen-tsir-goldens` → `gen-corpus-lean` → `pnpm ts-lean verify --gate --report … --digest …` (exit 0, verdict pass); `node --experimental-strip-types scripts/tsl-census.mjs` (qadi); `ts-lean drt --profile pr` re-pin (PASS). Check-steps 71-census-freshness and 80-drt-pr exit 0.
  - 4: `pnpm check` exits 0: deferred to §9 step 5.
- Claims diff (digest `{verdict, steps, summary, register, theorems}` vs `main`): summary only: extracted/translated/built 316 → 319, extractionRefused 61 → 58. Verdict, steps, register and theorems unchanged (700/700 PROVEN).
  - qadi census: `Role.ts#roleNames` extracted (extractedTotal 68 → 69, refused 661 → 660, TSL-E304 1 → 0).
  - DRT pin: three new functions, 200 cases each, 0 divergences, 0 outside; iterative-role-names tsirHash; totals 117 → 120 functions. The run also rewrote `.reports/tsl/drt/divergences.json` (profile `nightly` → `pr` only); restored, outside touches.
- Pre-review gate (TMPDIR=$PWD/.tmp, load 9–42 over the session):
  - `npx vitest run packages/front` → 131 files, 8114 passed (first run: 3 failures, all consequences of this change: a hygiene hit on the word "covers" in my comment, and the corpus censuses in `ownership-integration.test.ts` and `value-sources.test.ts`; fixed in 10ee65bfb, re-run green).
  - `npx vitest run packages/cli` → 31 files, 879 passed.
  - `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new test reaches no child-process API; not spawning, like its siblings).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 80-drt-pr all exit 0.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (warning: stale tracker, by design on a branch); `gen-tsir-goldens --check` 52 identical; `gen-corpus-lean --check` 148 identical (generated twice: byte-identical); `check-lean-axioms` TsLean, TsLeanCorpus, TsLeanProofs clean; spec `check-registries`, `check-links`, `check-ccr` OK; `git diff --stat main...HEAD` 22 files, all inside touches (no tracker).
- Implementer mutations (76 on `visited-set.ts`, M01–M76: 64 killed in the first round, 12 survivors handled below; + 1 on the wiring; runner `mutate.py` in the private scratch dir; each mutant runs `explicit-stack-walk.test.ts` + `receiver-mutation.test.ts`):
  - Killed: M01–M04, M06–M13, M15–M21, M23, M25–M34, M36–M38, M40, M41, M43, M44, M46–M50, M52–M55, M57–M68, M70–M76 by the `explicit-stack-walk.test.ts` rows (fixture refusals such as doWhileWalk, labelled, queueWalk, numberResult, pushesCurrent, and the synthetic table "finds no walk with …"); the wiring removed in `module.ts` → 6 failures ("names is extracted", corpus row, …).
  - First-round survivors now killed by added rows: M14 (`current && undefined`), M24 (a seen that is a list of records), M42 and M63 (the occurrence counts masked them when one extra read compensates: rows "… the stack read once more", "… seen read once more"; a real unsoundness the count alone did not cover), M45 (a visit loop over the result set).
  - Removed as redundant code (survivors M35, M51): `id !== seen && id !== stack` in the result-set filter, `local !== scope.current` in `isSubValue` (the types already exclude them).
  - Equivalent, justified: M05, M22, M39 (narrowing guards: `lets.get(undefined)` / `outputs.has(undefined)` already fail the next check); M56 (`cond.k !== "num"`: only a `num` node carries `op: "gt"`); M69 (`startsWith("l:")`: a module id is never in `lets` nor equal to an `l:` id).
- Regenerated artifacts: `fixtures/golden/tsir/apps__iterative-role-names.tsir.json`, `manifest.json`; `lean/TsLeanCorpus/Apps/IterativeRoleNames.lean`, `.sourcemap.json`, new `IterativeRoleNames/Oracle.lean`, `TsLeanCorpus/Oracle.lean`; digest, verify report, qadi census, DRT pin.
- Flakes: none. Baseline-only: n/a (no full check run, §7).
- Deviations:
  1. touches += `spec/components/007-ownership-tier1.md`, `spec/README.md` (§6.3): narrowing an ownership rule is normative (CCR-EL-304 reserved in the claim commit), and `packages/front/test/ownership-integration.test.ts`, `packages/front/test/value-sources.test.ts` (their corpus censuses pinned the E304 refusals). No active task lists any of the four.
  2. Overlap for the reviewer/train: T-P2-121 (blocked, branch `tsl/T-P2-121-front-static-mutants`) also edits `packages/front/test/receiver-mutation.test.ts`; its hunk turns the "T-P0-47 the corpus" `describe` from async to `beforeEach`, next to the `it` this task rewrote. Whichever lands second gets a small textual conflict (keep both: its setup, this census body).
  3. The task title and Goal still say TSL-E313 (stale since T-P0-79, as the re-plan note said); left as is (the planner's text).
- Open: none. Next: T-P2-24 (IterativeRoleNames theorems) is unblocked on the front-end side; its proofs reason over `TsLean.Loop.run` (`partial_fixpoint`), i.e. termination needs the measure of T-P2-35.


### 2026-12-12T21:52Z · wf54-rev-T-P0-75 · review → review (approved (train))
- Step 1 (diff vs Goal/Deliverables, §7): 22 files, all inside `touches` (incl. the four §6.3 amendments, recorded); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Read `lower/visited-set.ts` and the wiring against spec 007 §5a: the recognizer checks what §5a states (top-level `const seen = new Set<T>()` non-primitive T, exactly 3 occurrences; `const` array stack, 3 + pushes occurrences; exact take / undefined test / guard / mark; visit forms add-into-primitive-const-set, push-of-strict-sub-value, unlabelled for…of; `pure` admits only `current`, bindings, params). Re-derived the soundness argument independently: with LIFO order on an acyclic graph a second pop of a node can only happen after the first visit's pushes were all drained (a copy above them would need a cycle), so the set-free walk is the set walk plus redundant sub-walks that re-add present string/boolean elements and restore the stack; insertion order and first throw unchanged. Accepted.
- Deviations judged: (1) touches amendments justified (normative R-Identity narrowing, CCR-EL-304; two corpus censuses that pinned E304); (2) T-P2-121 textual overlap in `receiver-mutation.test.ts` noted for the train; (3) "extract soundly" chosen: sound per the argument above, and the cyclic-graph limit is stated in §5a; (4) `.reports/tsl/drt/divergences.json` restored: confirmed the tree stays clean after my 80-drt-pr run; (5) stale E313 in title/Goal: planner's text, left.
- Step 2 (acceptance, re-run in the worktree, TMPDIR=$PWD/.tmp): `gen-tsir-goldens --check` 52 identical; `gen-corpus-lean --check` 148 identical; `pnpm ts-lean verify --gate --report … --digest …` exit 0, verdict pass, report and digest byte-identical to the branch; claims part vs `main`: summary only (extracted/translated/built 316 → 319, extractionRefused 61 → 58), `steps`, `register`, `theorems` identical (700/700 PROVEN). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-lake-oracle, 80-drt-pr all exit 0 (qadi census and DRT pin fresh). `npx vitest run` of explicit-stack-walk, receiver-mutation, ownership-integration, value-sources: 346 passed (manifest: roleNames, flattenPermissions, flattenAll no longer refused; census updated).
- Step 3 (independent probes):
  - Mutations of `visited-set.ts` (23, own list R01–R23, runner `rev-mutate.py` in the private scratch dir, each runs explicit-stack-walk + receiver-mutation tests): 22 killed (seen-primitive check, stack count, sub-value field rule, binding sub-value rule both ways, `pure` local rule, yieldStar, continue-if arity and label, `> 0`, output `const`, number elements, loop label, `!==` test, mark kept, single elision, call arity, seeded seen, `let` stack, seen count, visit-loop label, pop arity); 1 survivor R23 (`lets` built from `[...before, loop]`) is equivalent: the loop statement is no `let`.
  - Mutations of the new tests (2): the set-free reference walk pushing successors reversed (T01) and taking with `shift` (T02) are both caught by the seeded-DAG and diamond rows, so the order comparison is not vacuous.
  - Throwaway fixtures through `extractProgram` (deleted): a shadowing `for (const current of [self])` in the visit gets id `l:current#2` and stays E304; an inner-block `const seen` gets `l:seen#2` and does not perturb the count; a class getter returning `this` (E118/E121), a call mutating its argument (E217/E313), a callback parameter (E309) and `current === other` (E303) are refused before or independently of the walk. Observation, pre-existing and not this task's: an opaque nondeterministic external (`Math.random()`, `Date.now()`) in an added value extracts (it already does outside a walk, e.g. two `Math.random()` adds), and dropping the set changes how often JS calls it; the model treats externals as functions of their arguments everywhere.
- Step 4 (cheap gates): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (stale-tracker warning, by design on a branch); spec `check-registries`, `check-links`, `check-ccr` 0; `check-lean-axioms` TsLean, TsLeanCorpus, TsLeanProofs 0; `npx vitest run tests/vitest-projects.test.ts` 7 passed.
- Step 5 (pre-merge gate, merge train §9.1): branch already on `main` 246f9c4e2 (rebase a no-op); R4: generators re-run as in step 2 with no change, claims justified above. `npx vitest run packages/front` 131 files, 8114 passed; `npx vitest run packages/cli` 31 files, 879 passed; check-steps as in step 2; cheap gates as in step 4. Load 9–36 over the session; no flake. Not a solo exception (no §7 (a)/(b) path, not an exit, priority normal): full `pnpm check` left to the train; "`pnpm check` exits 0" stays unticked for it. baseline-only: n/a (no full run).
- Verdict: approved (train)
train: ready

### 2026-12-12T23:10Z · wf54-train-4 · review → in-progress (changes requested)
- Merge train wf54-train-4 (§9.1), carried T-P0-75 alone, stack = f58d6d220 on `main` 246f9c4e2 (rebase a no-op). R4 on the stack top: `gen-tsir-goldens`, `gen-corpus-lean`, `pnpm ts-lean verify --gate --report … --digest …` (exit 0, verdict pass): no change.
- full gate: train wf54-train-4, `pnpm check` exit 1. Only failing step: `83-builtin-ids` (every vitest suite and every other check-step ok; no baseline failure seen).
- Changes requested:
  - [x] `check-builtin-ids` reports 5 findings in `packages/front/src/lower/visited-set.ts:81-85`: the literals `x:es/Array#prototype.pop`, `x:es/Array#prototype.push`, `x:es/Set#prototype.has`, `x:es/Set#prototype.add`, `lib:es/undefined#value` (id-literal: ids are parsed and spelled only by `packages/tsir/src/builtins/ref.ts`: `builtinRef`, `builtinRefOfOrigin`, `constructorOriginName`, `constructorModelId`, `canonicalModelId`). Spell them through that module, then add `83-builtin-ids` to the pre-review gate run.
- Bisect: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 83-builtin-ids` on `main` 246f9c4e2 → all steps passed; on f58d6d220 → FAILED (deterministic, not a flake; load 28.8).

### 2026-12-12T23:40Z · wf54-impl-T-P0-75 · in-progress → review
- Finding (train wf54-train-4, `83-builtin-ids`, 5 id-literals in `packages/front/src/lower/visited-set.ts:81-85`): fixed. The five id string constants are gone; `POP`, `PUSH`, `SET_HAS`, `SET_ADD`, `UNDEFINED` are now `{ owner, member, placement }` records matched by a local `names(id, m)` that parses the id with `builtinRef` from `@ts-lean/tsir/builtins` (the only parser, D-03 §2; the same import `lower/receiver-mutation.ts` uses) and compares `spelledOwner`, `member` and `placement`. Equivalent to the old exact string comparison on every reachable input: the `x:`/`lib:` prefix is fixed by the schema types (`ExternalId` = `x:…` for `extCall.ext`, `LibModelId` = `lib:…`/`pkg:…` for `libConst.model`, and `builtinRef` rejects `pkg:`), and spelled owner + member + placement determine the rest of the id.
- Commands and results (worktree, `TMPDIR=$PWD/.tmp`):
  - `node --input-type=module -e '…m.run()…' ./scripts/check-steps/83-builtin-ids.mjs` → `check-builtin-ids: ok`, exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 83-builtin-ids` → all steps passed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 72-tsir-goldens` → passed; `--step 71-tsir-determinism` → passed (TSIR byte-identical, so the Lean corpus, digest and censuses are unchanged).
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (stale-tracker warning only, by design on a branch).
  - `npx vitest run packages/front/test/explicit-stack-walk.test.ts` 107 passed; `npx vitest run packages/front` 131 files, 8117 passed; `npx vitest run packages/cli` 31 files, 879 passed.
- Implementer mutations of `names` (each applied alone, `explicit-stack-walk.test.ts`):
  - `names` always true → killed by "finds no walk with a `shift`", "… an undefined test against null", "… a guard on `includes`", queueWalk;
  - member comparison removed → killed by "… a `shift`", "… a mark that deletes", "… a delete from the result", queueWalk;
  - spelled-owner comparison removed → survived at first; new rows "finds no walk with an undefined test against NaN" (`lib:es/NaN#value`) and "… a guard on `Map.has`" (`x:es/Map#prototype.has`) kill it;
  - placement comparison removed → survived at first; new row "finds no walk with a static `Array.pop`" (`x:es/Array#pop`) kills it.
- Touches: unchanged (`packages/front/src/lower/**`, `packages/front/test/explicit-stack-walk.test.ts`). "`pnpm check` exits 0": deferred to §9 step 5 (the train). Load 22–50 during the runs; no flake.

### 2026-12-12T23:50Z · wf54-rev-T-P0-75 · review → review (approved (train))
- Re-review after the change request of train wf54-train-4 (§9 step 5: steps 1–4 for the new diff, finding-specific tests and mutations, pre-merge gate).
- Step 1: new diff 221fc28ef touches `packages/front/src/lower/visited-set.ts`, `packages/front/test/explicit-stack-walk.test.ts` and this file, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. The five id literals are replaced by `{ owner, member, placement }` records compared through `builtinRef` (`@ts-lean/tsir/builtins`, D-03 §2). Read `ref.ts`: the grammar accepts `lib:es/…` and `x:es/…` and rejects `pkg:`/`x:<pkg>/`; with the schema types (`extCall.ext` is `x:…`, `libConst.model` is `lib:…`/`pkg:…`) the match equals the old exact string comparison. No deviation claimed; none found.
- Step 2: `node --input-type=module -e '…' ./scripts/check-steps/83-builtin-ids.mjs` → `check-builtin-ids: ok`, exit 0 (the train finding is resolved); `npx vitest run packages/front/test/explicit-stack-walk.test.ts` → 107 passed.
- Step 3 (independent mutations of `names` and its call sites, own list S01–S12, runner `rev2-mutate.py` in the private scratch dir, each runs explicit-stack-walk + receiver-mutation tests): 11 killed (member/placement disjunction S02 by "static `Array.pop`", "`shift`", queueWalk; each of the five records retargeted S03–S07 by "names is extracted" et al.; each of the five call-site checks removed S08–S12 by the "undefined test against null/NaN", "guard on `includes`/`Map.has`", "delete from the result", "add into the stack", "`shift`" rows). 1 survivor S01 (`ref.spelledOwner` → `ref.owner`), equivalent for soundness: it only differs for `Readonly*`/`*Constructor` spellings; `ReadonlyArray` has no `pop`/`push`, `ReadonlySet` no `add`, `*Constructor` ids are static placement, and a `ReadonlySet#prototype.has` guard on a `new Set` local would be the same `has`. Recorded, not a bounce.
- Step 4 (cheap gates): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (stale-tracker warning, by design on a branch); `gen-tsir-goldens --check` 52 byte-identical; `gen-corpus-lean --check` 148 byte-identical; spec `check-registries`, `check-links`, `check-ccr` 0; `npx vitest run tests/vitest-projects.test.ts` 7 passed.
- Step 5 (pre-merge gate, merge train §9.1): branch on `main` 246f9c4e2 (rebase a no-op). R4: TSIR goldens and Lean corpus byte-identical (`--check` above), so the digest is unchanged (cli `verify.test.ts` green below). `npx vitest run packages/front` 131 files, 8117 passed; `npx vitest run packages/cli` 31 files, 879 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 83-builtin-ids, 71-tsir-determinism, 72-tsir-goldens, 71-census-freshness, 73-assumptions, 74-corpus-lean all passed. Load 31–52 over the session; no flake. Not a solo exception (no §7 (a)/(b) path, not an exit, priority normal): full `pnpm check` left to the train; "`pnpm check` exits 0" stays unticked for it. baseline-only: n/a (no full run).
- Verdict: approved (train)
train: ready

### 2026-12-13T00:50Z · wf54-train-5 · review → in-progress (changes requested)
- Merge train wf54-train-5 (§9.1), carried T-P0-75 alone, stack = a9d272db7 on `main` 246f9c4e2 (rebase a no-op). R4 on the stack top: `gen-tsir-goldens` (52), `gen-corpus-lean` (148), `pnpm ts-lean verify --gate --report … --digest …` (exit 0, verdict pass, TSL-C3 218/320 = 68.13 %): no change.
- full gate: train wf54-train-5, `pnpm check` exit 1. Only failing step: `vitest` (ratchet: 15954 tests, 1 unexpected failure, 3 known failures = the evaluate-decision.differential baseline). Every other check-step ok (83-builtin-ids now passes).
- Changes requested:
  - [x] `packages/translate/test/sourcemap.test.ts` > "corpus source maps (51 modules) > totals: 139 functions …" fails: `expected { functions: 142, …, refusedFront: 58 } to deeply equal { functions: 139, …, refusedFront: 61 }` (line ~254). The three newly extracted walks (roleNames, flattenPermissions, flattenAll) raise the corpus source-map totals; update the pinned totals to 142 functions / 58 front refusals with a T-P0-75 comment and test-name clause, as earlier tasks did (T-P0-74, T-P0-32). The file is outside `touches`: amend touches per §6.3 (`packages/translate/test/sourcemap.test.ts`) and add `npx vitest run packages/translate` to the pre-review gate (the translate package reads the corpus the task changes).
- Bisect: `npx vitest run packages/translate/test/sourcemap.test.ts` on the stack a9d272db7 → 1 failed / 23 passed (deterministic, rerun alone, load 5.8); on `main` 246f9c4e2 → 24 passed. Not a flake.

### 2026-12-13T01:30Z · wf54-impl-T-P0-75 · in-progress → review
- Finding (train wf54-train-5, `packages/translate/test/sourcemap.test.ts` totals): fixed. Pinned totals now `functions: 142`, `refusedFront: 58` (was 139 / 61); a `T-P0-75` comment (+3 functions roleNames, flattenPermissions, flattenAll of apps/iterative-role-names.ts, were TSL-E304, TSL-E304, TSL-E217 in the `main` manifest; 3 fewer front refusals) and a test-name clause, in the style of T-P0-74 / T-P0-32. Constants and types unchanged (7, 170).
- Touches (§6.3 amendment): += `packages/translate/test/sourcemap.test.ts`. Reason: the corpus source-map census pins the extraction totals this task changes. No claimed, in-progress or in-review task lists that file or `packages/translate/**` (grep over `.plan/phases` and `.tasks/epics` on `main`).
- Commands and results (worktree, `TMPDIR=$PWD/.tmp`, load 5.0):
  - `npx vitest run packages/translate` → 173 files, 3180 passed (added to the pre-review gate per the train).
  - `npx vitest run packages/translate/test/sourcemap.test.ts` → 24 passed.
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (stale-tracker warning only, by design on a branch).
  - No source, TSIR, Lean corpus or digest change in this fix (test-only), so the generator `--check` results and the front/cli suites of the previous entry stand.
- Mutation: totals reverted to `functions: 139` → killed by "corpus source maps (51 modules) > totals: 142 functions …" (1 failed / 23 passed); restored → 24 passed.
- "`pnpm check` exits 0": deferred to §9 step 5 (the train).

### 2026-12-13T01:20Z · wf54-rev-T-P0-75 · review → review (approved (train))
- Re-review after the change request of train wf54-train-5 (§9 step 5: steps 1–4 for the new diff, finding-specific tests and mutations, pre-merge gate).
- Step 1: new diff de7fefb84 touches `packages/translate/test/sourcemap.test.ts` (pinned totals 139 → 142 functions, 61 → 58 front refusals, T-P0-75 comment and test-name clause) and this file. The §6.3 touches amendment (+= `packages/translate/test/sourcemap.test.ts`) is justified: the test pins the corpus extraction totals the task changes; no claimed, in-progress or in-review task on `main` lists that file or `packages/translate/**` (grep over `.plan/phases`, `.tasks/epics`). Deviation "roleNames was TSL-E304, not TSL-E313" confirmed against `git show main:fixtures/golden/tsir/manifest.json` (roleNames TSL-E304, flattenPermissions TSL-E304, flattenAll TSL-E217), so the comment is correct. Whole diff `main...HEAD`: 23 files, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty.
- Step 2: `npx vitest run packages/translate/test/sourcemap.test.ts` → 24 passed (the train finding is resolved); `npx vitest run packages/translate` → 173 files, 3180 passed.
- Step 3 (independent mutations of the new pin): `refusedFront: 58` → 59 killed (1 failed / 23 passed); `functions: 142` → 141 killed (1 failed / 23 passed); restored → 24 passed. No implementation change in this fix, so the earlier S/R probes stand.
- Step 4 (cheap gates): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (stale-tracker warning, by design on a branch); spec `check-registries`, `check-links`, `check-ccr` 0; `gen-tsir-goldens --check` 52 byte-identical; `gen-corpus-lean --check` 148 byte-identical; `npx vitest run tests/vitest-projects.test.ts` 7 passed.
- Step 5 (pre-merge gate, merge train §9.1): branch on `main` 246f9c4e2 (rebase a no-op). R4: TSIR goldens and Lean corpus byte-identical (`--check` above), digest unchanged (no source change; cli suite green). `npx vitest run packages/front` 131 files, 8117 passed; `npx vitest run packages/cli` 31 files, 879 passed; `npx vitest run packages/translate` 173 files, 3180 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 83-builtin-ids, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 79-source-maps all exit 0. Load 7–12; no flake. Not a solo exception (no §7 (a)/(b) path, not an exit, priority normal): full `pnpm check` left to the train; "`pnpm check` exits 0" stays unticked for it. baseline-only: n/a (no full run).
- Verdict: approved (train)
train: ready

### 2026-12-13T01:20Z · wf54-train-6 · review → done
- Merge train wf54-train-6 (§9.1), carried T-P0-75 alone, stack = 627779a8b on `main` 246f9c4e2 (rebase a no-op). R4 on the stack top: `gen-tsir-goldens` (52), `gen-corpus-lean` (148), `pnpm ts-lean verify --gate --report … --digest …` (exit 0, verdict pass, 319 extracted/translated/built, 700 PROVEN, TSL-C3 218/320 = 68.13 %): no change.
- full gate: train wf54-train-6, `pnpm check` exit 1, baseline-only: yes. Every check-step ok (incl. 83-builtin-ids, 79-source-maps, 90-report-claims); vitest ratchet 15954 tests, 3 known failures (the evaluate-decision.differential baseline) and 1 load flake: `packages/front/test/scale-sweep.test.ts` > "10,000 interfaces, each with an object literal of its record, are extracted in time linear in n (and within 20 s)" took 33113 ms in the full run (bound 20 s). §11 rule 10: re-run alone on the stack → passed (9.90 s, load 7.20 9.03 10.39). Not the task's: timed alone twice on `main` 246f9c4e2 (10.17 s, 10.14 s) and on the stack (9.81 s, 10.03 s) at load 6.5–6.9, identical; the same test took 19.5 s in an unrelated full check (T-P2-141 worktree), so it sits near its bound under full-check load.
- "`pnpm check` exits 0" ticked from this run (baseline-only). Status done; merged `--ff-only` from the primary checkout under the §5 lock.
