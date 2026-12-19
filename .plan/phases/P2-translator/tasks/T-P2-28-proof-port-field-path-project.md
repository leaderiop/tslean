---
id: T-P2-28
title: "Proof port follow-up: FieldPathProject project / projectRec once open records over unknown are extracted"
phase: P2
lane: translate
status: done
owner: wf115-impl-T-P2-28
claimed_at: 2026-12-13T17:27:36Z
size: M
priority: normal
depends_on: [T-P2-11m, T-P2-25, T-P2-31, T-P0-46, T-P6-45, T-P6-46, T-P6-74]
human_gate: null
touches:
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".plan/reports/P2-proof-port/T-P2-28.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/verify.test.ts"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-28 — FieldPathProject: `project` over the emitted definitions

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11m](T-P2-11m-proof-port-m.md) (the blocked-theorem table), [T-P2-25](T-P2-25-record-unknown-widening-model.md) (`Record<string, unknown>` model: `isPlainObject`, `projectRec`, `project`), [T-P2-31](T-P2-31-local-builder-rebinding.md) (`groupByHead`, called by `projectRec`, is refused TSL-E313 until local builders extract as rebindings)

## Goal

In `apps/field-path-project.ts`, `isPlainObject` (type predicate to `Record<string, unknown>`, TSL-E101), `projectRec` and `project` (TSL-E106) and, since T-P0-47, `groupByHead` (TSL-E313) are refused; T-P2-11m proved the one extracted helper (`grantsWhole`, closed form) but the single legacy theorem `project_empty_specs` (`project (Json.obj [("a", Json.str "x")]) [] = Json.obj []`) has nothing to be stated over. When the open-record model of T-P2-25 (and the `Object.entries` / `Object.fromEntries` rows) and the local-builder rebinding of T-P2-31 extract them, state `project_empty_specs` over the emitted `project` (a `JsResult`; `specs = []` gives `Object.fromEntries([])`), plus the structural facts the differential tests leave open: the branch order `childTails === undefined` -> `grantsWhole` -> non-object -> recurse. `projectRec` goes through `groupByHead`: its grouping theorems are re-ported by T-P2-31 (the pre-T-P0-47 emission returned only the empty map, T-P2-11m historical evidence), and a projection result must be stated over the faithful emission only.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [x] `pnpm check` exits 0
- [x] `project_empty_specs` (and each further legacy/new theorem) listed in `.plan/reports/P2-proof-port/T-P2-28.md`; or the task closed `dropped` if the module stays refused by design
- [x] (R2, regenerated artifact) `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` regenerates the digest; its gate `packages/cli/test/verify.test.ts` passes; the claims-part diff against `main` is listed in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf73-impl-T-P2-28 · claimed → blocked
- Did: claimed (plan commit on main); no worktree, branch or code change. Re-measured the module against main 01b83a29c before stating anything (T-P2-25, T-P2-31 and T-P2-11m are done).
- Evidence (`fixtures/golden/tsir/manifest.json` on main): `field-path-project#projectRec` is refused `TSL-E230` (offset 5517, line 102 col 48), `#project` `TSL-E116` (offset 6778, the `[]` of `Object.fromEntries([])`); `isPlainObject` and `groupByHead` extract. The proof module's docstring table still names the pre-T-P2-25 codes (E101/E106); refresh it when this task resumes.
- Probe (throwaway copies of the fixture under the agent's private scratch dir, `extractTypeValid` from `packages/cli/src/pipeline/extract.ts`, the corpus tsconfig), each probe lifting the previous blocker by a source rewrite to find the next one:
  1. the fixture as it is → `TSL-E230` "a destructuring lambda parameter binds several names" at `([key, child])` (`lower/expr.ts#lowerLambda`); `project` `TSL-E116`.
  2. `([key, child])` rewritten `(kv) => { const key = kv[0]; const child = kv[1]; … }` → both refused `TSL-E116` "`never` is unresolvable in v0" at the `Object.fromEntries([])` literals (checker type `never[]`).
  3. `Object.fromEntries([])` rewritten over a typed empty constant → `TSL-E101` "the parameter `value` / `data` holds an `unknown` value inside a map type": the passthrough of `Record<string, unknown>` that T-P2-25 recorded as refused by the current design of T-P0-45's `unknown` model, decided by T-P0-46.
  4. Not reached by the probe but certain from the catalogue: `Object.entries` / `Object.fromEntries` have no translator form (`packages/tsir/src/builtins/es/object.ts`), and T-P2-143 records the front end refusing `Object.entries` on a Record-sourced map (TSL-E305) and DRT decoding a `map` to a JS `Map`. The Goal's premise "the `Object.entries` / `Object.fromEntries` rows" of T-P2-25 does not hold: T-P2-25 added none.
- Filed (PROTOCOL §6 step 5, plan commit on main): **T-P6-45** (destructuring parameters through T-P6-19's pattern binding and T-P6-31's head binding) and **T-P6-46** (`Object.entries`/`Object.fromEntries` over a Record-sourced map with the ECMA own-key order, and the `never[]` empty literal typed from the call; depends on T-P2-143).
- depends_on amended: + T-P0-46, T-P6-45, T-P6-46 (T-P2-143 through T-P6-46).
- **Blocked** (§10). `project_empty_specs` has nothing to be stated over until `project` extracts. Not `dropped`: the refusal is not final (T-P0-46 is open, and blockers 1, 2 and 4 are missing lowering/catalogue work, not decisions). Unblocking condition: T-P0-46, T-P6-45 and T-P6-46 are `done` and the regenerated manifest no longer lists `#projectRec` or `#project` under `refused`; if T-P0-46 keeps the passthrough refusal as final, drop this task with that reason (as T-P2-142).
- Acceptance: none ticked. Cheap gates: `node scripts/check-plan.mjs --check-trackers` → exit 0 after the plan commits (recorded in the commit script output).

### 2026-12-18 · wf113-impl-T-P2-28 · blocked → blocked (re-measured after T-P0-46, T-P6-45, T-P6-46; filed T-P6-74)
- Did: no worktree, branch or code change (nothing to port over a refused declaration). Re-measured `apps/field-path-project.ts` on `main` be31a894b, where T-P0-46, T-P6-45 and T-P6-46 are `done`. The manifest still lists `#projectRec` (`TSL-E116`, line 106 col 109) and `#project` (`TSL-E101`, line 132 col 31) under `refused`.
- Diagnosis. Probe script `wf113-p2-28-probe.mjs` (private scratch dir `wf113-impl-T-P2-28-fix`): `packages/front/src/extract.ts#extractTypeValid` over a copy of the fixture with `fixtures/tsconfig.json`, then throwaway copies, each lifting the previous blocker:
  1. The fixture as it is: `projectRec` TSL-E116 "`never` is unresolvable in v0" at `Object.fromEntries([])` in the `unknown` slot of the tuple `[key, … ? Object.fromEntries([]) : child]` (line 106; then line 118 once 106 is lifted). `expr.ts#fromEntriesLiteralType` (T-P6-46) types the empty literal only when the call's result is a plain `map` of a fixed `V`. `project` TSL-E101 "an `unknown` value used as an argument of the library call `lib:es/ObjectConstructor#fromEntries`" at `return Object.fromEntries([])` (line 132): T-P6-46 types the literal as `[string, unknown]` pairs, and `unknown-uses.ts` (T-P0-46) admits library calls only for the `:unknown` inspection forms (`INSPECTING_FORMS`).
  2. The three `Object.fromEntries([])` rewritten to `child`/`data`: `projectRec` TSL-E101 at the `.filter(…)` call, "argument of the library call `lib:es/Array#prototype.filter`"; `project` TSL-E217 (depends on `projectRec`).
  3. Isolated probes of each construct of the file (`probe.ts`): refused TSL-E101: `Object.entries(v: Record<string, unknown>)`, `.map` over it with a destructuring or `kv[0]`/`kv[1]` callback returning `Pair | undefined`, `.filter((e): e is Pair => e !== undefined)` over `Pair | undefined`, `Object.fromEntries(xs: Pair[])`, `Object.fromEntries([])` at `Record<string, unknown>`, and the tuple literals `[k, c]` / `[k, v]` ("an element of an array literal (a stored `unknown` value)", `unknown-uses.ts` line 394). Refused TSL-E116: `(): unknown => Object.fromEntries([])`. Extracted: `isPlainObject` and passing the narrowed value to a `Record<string, unknown>` parameter, `Record<string, unknown>` returned, widened to `unknown`, or `| undefined`, `Map#get` over the tails map, inline `typeof`/`!== null`/`!Array.isArray`, `filter` with a type predicate over `number | undefined`, `groupByHead`, `grantsWhole`.
- Not a final refusal, so not dropped (unlike T-P2-142): T-P0-46 admits the `Record<string, unknown>` passthrough (its handoff: "For T-P2-28, the `Record<string, unknown>` passthrough is admitted"). Spec 008 `TSL-E101` lists the array literal of bare `unknown` values and a library call that does not inspect the value as uses not yet modelled, with no design reason (as `===` has, R-Identity). The Lean side is generic (`TsLean.JsMap.ownEntries`/`fromEntries` over any `α`; `TsLean.Unknown.obj`). The blockers are missing front lowering work.
- Filed (PROTOCOL §6 step 5, plan commit on `main`): **T-P6-74**, which admits `unknown`-valued records through the T-P6-46 forms, `map`/`filter` over `[string, unknown]` pairs and a passthrough tuple literal, and types `Object.fromEntries([])` from an `unknown` context. Its acceptance requires both declarations to leave `refused`.
- `depends_on` += T-P6-74.
- **Blocked** (§10). Unblocking condition: T-P6-74 is `done` and the regenerated `fixtures/golden/tsir/manifest.json` no longer lists `v:apps/field-path-project.ts#projectRec` or `#project` under `refused`. When resuming, also refresh the refusal table in `proof/TsLeanProofs/FieldPathProject.lean`'s docstring, which still names E101/E106.
- Acceptance: none ticked. Gates: `node scripts/check-plan.mjs --check-trackers` → exit 0 after the plan commit (in the commit script's output).

### 2026-12-18T22:05Z · wf115-impl-T-P2-28 · blocked → in-progress → review
- Did: unblocked per §10 by plan commit `ca86e04d5` on `main` (T-P6-74 `done`; `fixtures/golden/tsir/manifest.json` lists nothing of `apps/field-path-project.ts` under `refused`; `projectRec` is emitted as a `partial_fixpoint`, `project` as its wrapper), owner wf115-impl-T-P2-28; touches amended on `main` before each edit: + `packages/cli/test/golden/corpus.report.digest.json` (R1/R3), + `.reports/tsl/verify/report.json` (`a7be3d059`, written by the digest generator), + `packages/cli/test/verify.test.ts` (`e0628cc64`, it pins the theorems under external hypotheses). Worktree `../tsl-T-P2-28`, branch `tsl/T-P2-28-proof-port-field-path-project`.
  - `proof/TsLeanProofs/FieldPathProject.lean`: 21 theorems over the emitted `projectRec`/`project` through the `TsLean` facade only (14 → 35 `^theorem`). Legacy `project_empty_specs` ported (`project ⟨[(.str "a", .str "x")]⟩ [] = pure JsMap.empty`), generalised by `project_nil` (every object) and `project_nil_empty_data` (no hypothesis). Branch order of `projectRec` (`grantsWhole(tails)` → `childTails === undefined` → `grantsWhole(childTails)` → non-object → recurse): `projectRec_of_grantsWhole`, `project_starstar` (no hypothesis), `project_drops_unrequested`, `project_star`, `project_grant_before_object`, `project_non_object_dropped`, `project_recurse`, plus the general `projectRec_one_segment` and `projectRec_nil`. One new named hypothesis, `ReadonlyMapGetSpec` (the opaque `ReadonlyMap#get` external is `JsMap.get`), satisfiable (`readonlyMapGetSpec_satisfiable`). The docstring's stale refusal table (E101/E106) is replaced by the extraction status and the branch-to-theorem table.
  - `.plan/reports/P2-proof-port/T-P2-28.md`: legacy table, new-theorem table, the assumption, proof technique, Node values, digest claims diff.
  - `packages/cli/test/verify.test.ts`: the external-hypothesis list gains the 9 new names; each external theorem's `h:` assumptions are pinned exactly (`ReadonlyMapGetSpec` only for `projectRec_nil`/`project_nil`/`project_empty_specs`, both for the other `project*` theorems, `MapGetSpec` for the `groupByHead` ones), and the register must contain both ids.
- Acceptance:
  - `~/.elan/bin/lake build TsLeanProofs` → exit 0 (119 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (9701 declarations).
  - `pnpm check` → deferred to §9 step 5 (§7; the diff matches neither exception (a) nor (b)).
  - every theorem listed in `.plan/reports/P2-proof-port/T-P2-28.md` → yes (1 legacy ported, 21 added).
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass; a second run is byte-identical (digest and report `cmp` equal).
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 41 files, 927 passed (an earlier run before the test update failed only `verify.test.ts` on the pinned list, which this task fixes); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No TSIR, corpus or census input changed (steps 71-75 and 88 are not affected).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (759 valid, 19 pre-existing warnings); `node scripts/check-plan.mjs --touches-diff T-P2-28` → exit 0 (5 paths, all inside touches on `main`).
- Tree: `a7420e56dc04b649242d6e107b277a719911cc90` (code commit `61f47c9db`), base `main` `e0628cc64`.
- Baseline-only: n/a (no full run; §7).
- Probes (implementer mutations, each applied to a copy and compiled with `lake env lean`, or rebuilt for the test): changed claimed results: `project_star` without `c` → killed (`rfl`); `project_recurse` keeping `c` → killed; `project_non_object_dropped` keeping `a` → killed; `project_drops_unrequested` keeping `b` → killed; `project_grant_before_object` with the child projected to `{}` → killed; `projectRec_one_segment` with `!=` → killed; `projectRec_nil` = `some value` → killed; `project_empty_specs` non-empty → killed; `project_starstar` = empty → killed; `projectRec_of_grantsWhole` from `pure false` → killed; `h1` / `h2` dropped from the proof of `projectRec_one_segment` → killed (both); `project_starstar` given a needless `ReadonlyMapGetSpec` binder → killed by `packages/cli/test/verify.test.ts` (1 failed). 13 killed out of 13, none survived.
- Node cross-check: `node --experimental-strip-types` on `fixtures/apps/field-path-project.ts` gives each value a theorem states (in the report).
- Regenerated artifacts: digest changed by additions only: register + `h:TsLeanProofs.FieldPathProject.ReadonlyMapGetSpec`; summary `theorems`/`proven` 937 → 958, `theoremsAboutNoDeclaration` 176 → 184, `theoremsWithExternalHypotheses` 6 → 15, `declarationsWithProvenTheorems` 253 → 255; `theorems` + 21 `TsLeanProofs.FieldPathProject.*` entries, all PROVEN; verdict and steps unchanged; no theorem left PROVEN; no register id removed. `.reports/tsl/verify/report.json` was also stale on `main` after T-P6-74 (it showed `project` refused); it is regenerated here.
- Flakes: none.
- Evidence: `.plan/reports/P2-proof-port/T-P2-28.md`.
- Deviations: (1) the first acceptance line is split into the Lean line (ticked) and `pnpm check exits 0` (the reviewer's, §7). Accepted: the meaning is the same. (2) R2 acceptance line added for the digest (§8 R2). Accepted. (3) The touches amendments add 3 paths, no `src` file and no new package, so this is not an estimate miss.
- Open: none.
- Next: the reviewer runs §9 with R4 (no TSIR or corpus input changed; re-run the digest generator after the rebase and compare the claims part).

### 2026-12-18T23:00Z · wf115-rev-T-P2-28 · review → review (approved (train))
- Verdict: **approved (train)**. Reviewed per §9 steps 1-5 from `../tsl-T-P2-28` at `4a430383d`, on `main` `e0628cc64` (already rebased: `git merge-base --is-ancestor main HEAD`; `main` did not move during the review).
- Step 1 (diff): the 6 changed paths match Deliverables (port of `project_empty_specs` over the emitted `project`, branch order of `projectRec`, report, stale docstring table refreshed); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P2-28` → exit 0 (6 paths, all inside touches on `main`). No `spec/` change (no CCR needed), no new test file (no `SPAWNING_TESTS` classification), no §8.1 hub. `ReadonlyMapGetSpec` is a hypothesis about `TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786`, which is an `opaque` in `lean/TsLeanCorpus/External.lean` (checked), same pattern as T-P2-31's `MapGetSpec`. Deviations judged: (1) acceptance line split, `pnpm check` left to the train: consistent with §7/§9.1, accepted; (2) R2 digest line: §8 requires the generator in acceptance, accepted; (3) three touches amendments on `main` (`ca86e04d5`, `a7be3d059`, `e0628cc64`) precede the edits, no `src` file, not an estimate miss, accepted.
- Step 2 (acceptance, re-run): `~/.elan/bin/lake build TsLeanProofs` → exit 0 (119 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (9701 declarations); report lists `project_empty_specs` and the 21 theorems → yes; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, `git status` clean afterwards (byte-identical to the committed digest and report). Digest claims part vs `main` (`jq -S '{verdict,steps,summary,register,theorems}'` diff): additions only, + register `h:TsLeanProofs.FieldPathProject.ReadonlyMapGetSpec`, summary 937→958 theorems/proven, 176→184 about no declaration, 6→15 external, 253→255 declarations with proven theorems, + 21 `FieldPathProject.*` PROVEN; matches the implementer's justification. `pnpm check` exits 0 → train (§9.1).
- Independent Node cross-check (own script): 9 inputs incl. `project({a:1,b:2,a2:3}, ["a"])` → `{"a":1}`; every value a theorem states agrees.
- Step 3 (reviewer mutations, independent of the implementer's list; each on a copy compiled with `lake env lean`): M1 `project_drops_unrequested` result keeps `b` → killed (rfl); M2 `project_star` keeps `a` unemptied → killed; M3 `projectRec_one_segment` empty case `some JsMap.empty` → killed; M4 `ReadonlyMapGetSpec` with `get = pure none` → killed (`projectRec_nil` type mismatch; the hypothesis is used, not vacuous); M5 `project_grant_before_object` child projected to `{}` → killed; M6 `project_recurse` keeps key `c` → killed; M7 `project_starstar` = empty → killed; M8 `project_non_object_dropped` keeps `a` → killed; M9 `projectRec_nil_empty_data` over a non-empty object with no hypothesis → killed. Test mutations (`npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"`): T1 rename `project_nil` in the pinned list → killed (1 failed); T2 expect `[ReadonlyMapGetSpec]` only for the both-hypothesis theorems → killed (`projectRec_one_segment` mismatch). 11 run, 11 killed, 0 survivors.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (759 valid, 20 warnings: pre-existing D-19 V11 globs + the branch's stale tracker, by design).
- Step 5 (pre-merge gate, rebased tree = `main` `e0628cc64` + branch): R4: no TSIR or corpus input changed (goldens/corpus generators not affected); digest generator re-run → no change. `npx vitest run packages/cli` → exit 0, 41 files, 927 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0 (load 30.79 at start).
- Nit (not blocking): the per-entry branches `projected === undefined` (→ `starOne ? {} : drop`) and a non-object child under `*` with deeper tails are not pinned by a concrete theorem; the Goal's four-branch order is covered.
- Baseline-only: n/a (no full run; the train runs it).
- Flakes: none.
train: ready

### 2026-12-19T02:40Z · wf115-train-1 · review → done
- Merge train wf115-train-1 (§9.1), carrying T-P2-28 then T-P6-56 on `main` `096f10f97`. T-P2-28 cherry-picked cleanly (stack head `8cd822538`; this branch moved to it).
- R4 on the stack top: TSIR goldens and Lean corpus generators → no change; digest regenerated on T-P6-56's branch (`56de34362`); its claims part equals this branch's (additions only vs `main`, as justified above).
- full gate: train wf115-train-1, `pnpm check` exit 0 on the stack top `56de34362` ("run-check: all steps passed"; Test Files 1 failed | 598 passed, Tests 3 failed | 17501 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`, baseline-only). Load at start 12.21.
- Note: `.reports/tsl/verify/report.json` (this task's path) still shows `tsir/0.14` after T-P6-56 moves TSIR to `tsir/0.15`; it is not a §8 regenerated artifact and no gate reads it, so the train did not commit it on T-P6-56's branch (outside its touches). A later task listing it can regenerate it.
