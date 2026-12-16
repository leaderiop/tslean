---
id: T-P6-48
title: "A class the lowering refuses is refused where another module names its type, not mapped structurally"
phase: P6
lane: front
status: done
owner: wf93-impl-T-P6-48
claimed_at: 2026-12-16T09:56:27Z
size: S
priority: normal
depends_on: [T-P6-05, T-P6-06, T-P6-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/fixtures/class-type-positions/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-48 — A class the lowering refuses is refused where another module names its type, not mapped structurally

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-05](T-P6-05-class-type-positions.md), [T-P6-06](T-P6-06-class-heritage.md)
> **Filed by:** T-P6-06 (wf77-impl-T-P6-06), found while probing class heritage across modules.

## Goal

T-P6-05's rule holds across modules: a class the class lowering refuses (`recordClassShape` returns a refusal) is refused TSL-E107 naming the lowering's code at every use of its type, also where another module imports the class and names its type.

## Why

T-P6-05 caches the class refusal under the class's NAME in the type mapper (`caches(ctx).aliases.set(entry.name, refusal)`, pass 4 of `collectTypeDeclsOnce`), so a use in the class's own module re-refuses. Probed on main `914d73d69` (2026-12-14): with `a.ts` declaring `export class Counter { count = 0 }` (refused TSL-E121, a mutable field) and `b.ts` declaring `import { Counter } from "./a.ts"; export function c(k: Counter): number { return k.count }`, the outcome of `v:b.ts#c` is `extracted`: the instance type is mapped structurally as the record `{ count }`. In the same module the same function is refused TSL-E107. An error class (T-P6-06) used as a type in another module is refused TSL-E101 there (its `cause: unknown` field), not TSL-E107. The verdict of a declaration then depends on which module names the class.

## Read first

- `packages/front/src/types.ts` pass 4 (`classRefusals`, `caches(ctx).aliases`) and how a type reference resolves to a class across modules
- [T-P6-05](T-P6-05-class-type-positions.md) and its tests `packages/front/test/class-type-positions.test.ts`

## Deliverables

- the class refusal is found by the class's declaration (symbol), not by its name in one module, so every module's use refuses with it
- a two-module fixture under `packages/front/test/fixtures/class-type-positions/` and its test

## Instructions

1. Reproduce with the two-module fixture above (a refused record class, and an error class of T-P6-06, used as a parameter type in another module).
2. Key the refusal by the declaration (or its symbol id), and look it up where a type reference resolves to a class declaration.
3. Regenerate the generality census if the outcomes move.

## Acceptance criteria

- [x] the cross-module use of a refused class is refused TSL-E107 naming the class's code — `pnpm vitest run packages/front/test/class-type-positions.test.ts` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `depends_on` += T-P6-47 (§8.1 rule 3: same-function overlap, ordered, not shared). Reason (judge): Unchanged list. Add `depends_on` T-P6-47: both decide the class verdict at the same `mapType` and class-refusal cache lookup (`caches(ctx).aliases`), a same-function overlap that §8.1 rule 3 orders and does not share.

### 2026-12-16T10:09Z · wf93-impl-T-P6-48 · todo → claimed → in-progress → review
- Claim: plan(claim) c4b37e2ba (hub packages/front/src/types.ts shared 1/2: no other active task lists it); plan(amend) 371d7298c touches +fixtures/README.md (provenance row, §8 append-only).
- Did: probed on main 874e3fa46 first: T-P6-47 (merged) already keys an imported class by its declaration (`importedClassType` in `packages/front/src/types.ts`, called from `mapType` before the name caches), so the reproduction of this task's *Why* (`b.ts` naming `Counter` of `a.ts`) is refused TSL-E107 naming TSL-E121, and an imported error class TSL-E107 naming the error class (not TSL-E101). No change to `types.ts` was needed; this task delivers its own two-module fixture and test, as T-P6-47's handoff left open. Files: `packages/front/test/fixtures/class-type-positions/errors.ts` (new: error class `Fault` + its own-module use `faultMessage`), `.../cross-module.ts` (new: `Counter` at a parameter, a return and an interface field; `Point3` (heritage); `Fault`; control `Point`), `.../tsconfig.json` (+2 files), `packages/front/test/class-type-positions.test.ts` (+1 describe, 4 tests: each cross-module verdict equals the own-module verdict, the TSL-E107 message names the class's own code at its line, no structural record of `count` is synthesized, the admitted control is `t:input.ts#Point`), `fixtures/README.md` (+1 provenance row).
- Acceptance:
  - `pnpm vitest run packages/front/test/class-type-positions.test.ts` (npx vitest run) → exit 0, 28/28 (4 new).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (no src change: outcomes unmoved).
  - `pnpm check` exits 0 → deferred to §9 step 5 (reviewer / merge train).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (0 errors); `node scripts/check-plan.mjs --touches-diff T-P6-48` exit 0 (6 paths, all inside touches on main); `npx tsc -p packages/front/test/fixtures/class-type-positions/tsconfig.json` exit 0.
- Pre-review gate: `npx vitest run packages/front` exit 0, 158 files / 8667 tests passed. Extra (the fixture program grew): `npx vitest run packages/cli/test/drt-class-type-positions.test.ts` exit 0, 2/2 (it builds oracles of input.ts and methods.ts only). Check-steps 71-74: no input changed (no src, no corpus, no TSIR golden input); step 88 run above.
- Tree: b3c1547c5b10871d9c85d1103cab6886ca897fe4; base 371d7298c (main).
- Baseline-only: n/a (implementer runs no full check, §7).
- Probes (mutations of the T-P6-47 code the new tests guard; this diff adds no guard of its own): (1) `if (imported !== undefined) return imported` removed in `mapType` → all 4 new tests fail (countAcross etc. extracted / control no longer the record ref); (2) `isErrorClassShape(shape)` branch of `importedClassType` disabled → "an error class (T-P6-06) of another module" fails; (3) `isRecordClassRefusal(shape)` branch disabled → the Counter and Point3 tests fail. 3/3 killed, 0 survivors. types.ts restored (git checkout), branch diff has no src change.
- Hub: packages/front/src/types.ts not edited by this diff; no co-holder branch exists (T-P6-66 todo, no branch): `hub packages/front/src/types.ts: clean`.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: (1) types.ts listed in touches but not edited (the fix landed with T-P6-47); accepted. (2) The class-type-positions fixture dir had no fixtures/README.md row (T-P6-05); the new row covers only this task's two files.
- Open: none.
- Next: reviewer: re-run the acceptance file and re-apply probes (1)-(3) if wanted; the full gate is the train's.

### 2026-12-16T11:25Z · wf93-rev-T-P6-48 · review → review (approved (train))
- §9 step 1: diff vs Deliverables: the declaration-keyed lookup is T-P6-47's `importedClassType` (types.ts, called from `mapType` before the name caches), already on main; this branch adds no src. Deliverable 2 (two-module fixture + test) is present. Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-48` → exit 0 (6 paths inside touches on main). Deviations judged: (1) types.ts unedited: accepted, reproduced (the new tests pass on main's src, and removing the imported-class lookup in `mapType` makes all 4 fail, so the fix they guard is the one on main); (2) fixtures/README.md row via plan(amend) 371d7298c: correct per §8/§6.3, append-only; (3) the shared test file is listed by name in touches (§5.1): accepted. Hub `packages/front/src/types.ts`: not edited, clean.
- §9 step 2 (acceptance, re-run): `npx vitest run packages/front/test/class-type-positions.test.ts` → exit 0, 28/28; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 68/525, unmoved).
- §9 step 3 (independent probes, types.ts `importedClassType`/`mapType`, restored after each): M1 record-refusal message drops `${shape.code}` → Counter and Point3 tests fail (killed); M2 `isRecordClassRefusal` branch deleted → Counter, Point3 fail (killed); M3 error-class branch returns `undefined` (structural fallthrough) → error-class test fails (killed); M4 admitted record `{k:"ref"}` → refused → control test fails (killed); M5 `if (imported !== undefined) return imported` disabled → all 4 fail, and with the outcome/message assertions also neutralised the "no structural `count` record" assertion alone still fails (not vacuous); T1 fixture mutation `readonly counter: Counter` → `number` → Counter test fails (field position exercised). 6/6 killed, 0 survivors.
- §9 step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (stale-tracker warning only, expected on a branch); `npx tsc -p packages/front/test/fixtures/class-type-positions/tsconfig.json` exit 0.
- §9 step 5 (pre-merge gate, train): branch already on main 371d7298c (no rebase needed); R4: no regenerated artifact listed or changed. `npx vitest run packages/front` → 158 files / 8667 tests passed; `npx vitest run packages/cli/test/drt-class-type-positions.test.ts` → 2/2 (the fixture program grew); check-step 82-lean-seam exit 0; check-steps 71-76 have no changed input (no src, corpus or golden input). Load at gate start 23.03.
- Full gate: not run (merge train, §9.1); `pnpm check` acceptance line left for the train.
- Nit (not blocking): the body's `> **Status:** \`todo\`` line is stale prose; the front matter is the source of truth.
- Verdict: approved (train)
train: ready

### 2026-12-16T12:56Z · wf93-train-1 · review → done
- full gate: train wf93-train-1, `pnpm check` exit 0 on the stack top `cee9f6f00` (main `b28c3bc54` + T-P6-48 + T-P6-49): 17000 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline); run-check: all steps passed; baseline-only: yes. Main moved during the gate by 4 plan-only commits (task files of T-P6-45/T-P6-64 and both trackers, `d29094934`); nothing they change is an input of this stack, so the stack was replayed onto it without a re-run (§9.1 step 6).
- Status: done (merged by train wf93-train-1, PROTOCOL §9.1 step 4).
