---
id: T-CHK-38
title: "A service port typed by an infinite literal is refused TSL-E218 by name; it does not end the extraction of the project"
phase: CHK
lane: adapters
status: done
owner: wf8-impl-T-CHK-38
claimed_at: "2026-11-30T02:45:08Z"
size: S
priority: normal
depends_on: [T-CHK-13, T-CHK-25, T-CHK-26, T-CHK-28, T-CHK-29, T-CHK-30, T-CHK-35]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/service-port-infinite-literal.test.ts"
  - "packages/front/test/fixtures/service-port-infinite-literal/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.39]
fulfils: []
relates: [T-CHK-13, T-CHK-35, T-CHK-37]
---

# T-CHK-38 — A service port typed by an infinite literal

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-CHK-35 reviewer's report (a gap reviewers found and did not file). **Checked first:** `rg "Context.Service<1e999>|serviceTable" .tasks .plan` finds only T-CHK-13 (C09.37, "any other contained checker panic in `collectTypeDecls`"), whose acceptance is the generic `certain` panic and the sweep; it was amended with C09.37 for the generic case and is being implemented by another agent. This task is the NATURAL trigger for that crash and has its own fix (a per-declaration guard in the adapter's service table and a correct `progress.current`); it `depends_on` T-CHK-13 so that it builds on the T-CHK-13 result (V8 on `types.ts`, `adapters/effect.ts`) and can be closed by it if T-CHK-13 already covers the three inputs (then this task is a test-only task: say so in the handoff).

## Goal
A project that spells a service port type with an infinite literal (`Context.Service<1e999>("k")`, `Context.Service<typeof K>("k")` with `const K = 1e999`, the class form `class T extends Context.Service<T, 1e999>()("t") {}`) extracts every declaration the checker can answer for, and refuses the port declaration `TSL-E218` located at it and naming it. `extractProgram` never throws `InfiniteLiteralTypeError` and never ends in a whole-project throw.

## Why
**Crash (whole project).** Reproduced 2026-10-10 on main at 54e86f71 with `extractProgram` (throwaway scripts in the scratchpad, nothing committed), a module holding `import { Context } from "effect"` + `export const K = Context.Service<1e999>("k")` + `export const ok = 1`:

| source | today | wanted |
|---|---|---|
| `export const K = Context.Service<1e999>("k")` | `extractProgram` THROWS `InfiniteLiteralTypeError`: no outcome for `ok` or any declaration of any module | `K` refused `TSL-E218`, `ok` extracted |
| `const V = 1e999; export const K = Context.Service<typeof V>("k")` | same throw | same |
| `export class Tag extends Context.Service<Tag, 1e999>()("t") {}` | same throw | `Tag` refused `TSL-E218` |
| `export const K = Context.Service<{ n: number }>("k")` (control) | `K` refused `TSL-E403`, `ok` extracted | unchanged |

Cause. The adapter's `serviceTable` (`packages/front/src/adapters/effect.ts`, the const form at about lines 243-244: `adapter.typeAt(typeArgs[0])` / `typeArgs[1] ?? typeArgs[0]`; the class form at about 277-279: `typeAt(typeArgs[1])`) reads the TYPE of the port's type arguments through the checker. T-CHK-35's per-declaration syntactic guard (`firstNonFiniteLiteral`) is applied by `collectTypeDeclsOnce` to interfaces, enums, classes and aliases, and by the lowering to value declarations, but the service table runs OUTSIDE both: it throws `InfiniteLiteralTypeError` out of `collectTypeDecls`. The retry loop in `collectTypeDecls` (`types.ts` about 1860-1880) then sets a declaration aside on the strength of `progress.current`, which is STALE here (it still names the last declaration the loop reached before the service table was read, an innocent one), so each retry sets another innocent declaration aside (and refuses it `TSL-E218`) until `asideKeys.has(key)` is true and the loop rethrows: a whole-project throw. The panic sweep (`lower-panic.test.ts`) accepts the throw as "loud" (`threw`).

## Amendment (2026-10-10, T-CHK-13 reviewer): the guard is delivered; this task is test-only
T-CHK-13 (merged first, as `depends_on` says) delivers the behaviour this task asked for: `serviceTable` keeps a port's contained panic against that declaration (`PortsByDeclaration`, `adapters/effect.ts`: `get` and `has` throw it for that declaration only), `collectTypeDecls` clears `progress.current` before the table is read, and the three inputs (`Context.Service<1e999>`, `Context.Service<typeof K>`, the class form) refuse the port `TSL-E218` alone with every innocent declaration extracted (`panic-survivors.test.ts`, fixture `panic-collect/ports.ts`). So the "Deliverables" guard and the `progress.current` fix are NOT to be redone. What remains: `service-port-infinite-literal.test.ts` + its fixture (the three rows and the control, innocent declarations before and after each, exact outcome rows, no `TSL-E218` on an innocent one), and mutation proof as in Instructions step 3 against the T-CHK-13 code (remove the `PortsByDeclaration` throw, leave `progress.current` stale, make the guard const-form only). Edit `adapters/effect.ts` / `types.ts` only if a mutation shows the T-CHK-13 code misses one of the three inputs.

## Findings addressed
- C09.39: closed in full. C09.37 (T-CHK-13) is the generic twin; if T-CHK-13 lands first and makes these three inputs refuse, this task keeps only the test and the stale-`progress.current` fix.

## Decision
- D-09 (a contained checker failure refuses the one declaration, never anything else and never silently). T-CHK-35 gave the literal a name (`TSL-E218`); this task makes the one route that bypassed its guard use it.

## Read first
- T-CHK-35 handoff (the guard, `firstNonFiniteLiteral`, `refuseUnreadableDeclaration`), T-CHK-13 (C09.37, the amendment and its handoff when it exists).
- `packages/front/src/adapters/effect.ts` `serviceTable` and the two port readers; `packages/front/src/types.ts` `collectTypeDecls` / `collectTypeDeclsOnce` / `CollectProgress`.

## Deliverables
- A guard in the service table: before it asks the checker about a port's type arguments, the declaration that spells an infinite literal there, or names a constant/alias typed by one, is refused `TSL-E218` (located at the declaration, naming it), reusing T-CHK-35's mechanism; no other declaration is affected.
- `progress.current` is set (or cleared) at every read that can throw `InfiniteLiteralTypeError`, so a panic out of any pass names the declaration that caused it, or the loop rethrows at once: an innocent declaration is never set aside.
- `packages/front/test/service-port-infinite-literal.test.ts` + fixture: the three rows and the control, with innocent declarations before and after each, asserting the exact outcome rows (`TSL-E218` for the port, `extracted` for the others, no throw) and that no innocent declaration carries `TSL-E218`.

## Instructions
1. Re-run the table above; record the outcomes (and what T-CHK-13 changed, if it merged).
2. Red first on row 1; fix the guard; then rows 2 and 3.
3. Mutation: guard removed, `progress.current` left stale, port guard only on the const form, guard only on a literal spelled in place (not through `typeof V`): each fails a named test; report killed/survivors.
4. Front suite, five generators `--check`, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `service-port-infinite-literal.test.ts`.
- **Deleted (waste):** none expected.
- **Kept unchanged (regression guards):** `numeric-literal-range.test.ts`, `adapter-effect.test.ts`, the panic sweep.

## Acceptance criteria
- [x] The three rows produce the wanted outcomes and the control is unchanged; `extractProgram` does not throw.
- [x] No innocent declaration is refused `TSL-E218` (fixture with declarations before and after each row).
- [x] Mutations as in step 3 each fail a named test.
- [x] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The generic contained-panic path of `collectTypeDecls` (T-CHK-13, C09.37).
- Making `Context.Service<1e999>` extractable (an infinite literal as a port type has no model).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T03:20Z · wf8-impl-T-CHK-38 · in-progress → review
- Did: test-only, as the 2026-10-10 amendment says (T-CHK-13 delivered the guard, `PortsByDeclaration`, and the cleared `progress.current`). New `packages/front/test/service-port-infinite-literal.test.ts` (6 cases) + fixture `packages/front/test/fixtures/service-port-infinite-literal/` (`row1-const.ts` `Context.Service<1e999>`, `row2-typeof.ts` `Context.Service<typeof V>` with `const V = 1e999`, `row3-class.ts` `class Tag extends Context.Service<Tag, 1e999>()(...)`, `control.ts` `Context.Service<{ n: number }>`, `after.ts`; each row has innocent declarations before and after it). Step 1 re-run on this branch's base dcd3867f: row 1 `K` refused TSL-E218 (line 10, "in K"), `ok`/`before1` extracted; row 2 `KT` refused TSL-E218 (line 7, names KT) and `V` itself TSL-E218 (line 6, T-CHK-35's guard: the cause, not an innocent); row 3 `Tag` refused TSL-E218 (line 10, "in Tag"); control `KC` TSL-E403 unchanged; no throw. `adapters/effect.ts` / `types.ts` not edited (no mutation showed T-CHK-13 missing one of the three inputs).
- Acceptance:
  - [x] rows + control, no throw: `pnpm exec vitest run packages/front/test/service-port-infinite-literal.test.ts` exit 0, 6/6 (cases "row 1", "row 2", "row 3", "control", "extractProgram does not throw").
  - [x] no innocent TSL-E218: same file, case "the exact outcome rows of the project" (all 20 outcome rows exact; TSL-E218 only on K, V, KT, Tag; TSL-E218 diagnostics exactly row1:10, row2:6, row2:7, row3:10; no TSL-E241).
  - [x] mutations: see Probes.
  - [x] `node scripts/gen-tsir-goldens.mjs --check` exit 0 (50 byte-identical); `gen-corpus-lean --check` exit 0 (135); `gen-lean-grids --check` exit 0; `gen-lean-tokens --check` exit 0; `gen-loop-examples --check` exit 0; `node scripts/check-plan.mjs` exit 0 (526 valid; only the two branch-stale tracker warnings, PROTOCOL §5). Census: not run, see Deviations 2.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm exec vitest run packages/front` exit 0 (91 files, 5988 tests; includes the regression guards `numeric-literal-range.test.ts`, `adapter-effect.test.ts`, `lower-panic.test.ts`, `panic-survivors.test.ts`, unchanged). Full `pnpm check` not required (§7: no scripts/config/schema touched).
  - `git diff --stat main...HEAD`: 8 files, only `touches` (the test, the fixture) and this task file; no tracker edit.
- Tree: fc00b1b1c208 (before this commit); base dcd3867f.
- Baseline-only: n/a for the implementer (no full run; the reviewer's §9 run decides).
- Probes (scratch script, each restored by `git checkout`; run over this file + `panic-survivors.test.ts`): M1 `serviceTable`'s `collect` rethrows every panic (guard removed): KILLED, 6/6 named cases fail (InfiniteLiteralTypeError). M3 guard on the const form only (class form read outside `collect`): KILLED, 6/6 fail. M4 guard only on a literal spelled in place (a panic from a declaration whose text holds `typeof` rethrown): KILLED, 6/6 fail. M2 `progress.current = undefined` before `serviceTable` deleted (left stale), guard intact: SURVIVED, 38/38 pass. It is an equivalent mutant under the T-CHK-13 code: `collect` catches every `CheckerPanicError` of the table, so nothing reads `progress.current` while the table is built. The only way to observe it is a panic escaping the table, i.e. M1; M1+M2 together: KILLED, 6/6 fail. Killed 3 (+1 combined), survivors 1 (equivalent, justified).
- Regenerated artifacts: unchanged (all five `--check` byte-identical; no src change).
- Flakes: none (load 14.03 9.35 8.33 during the front suite).
- Evidence: commits 6ccf72f1, 706e76df on tsl/T-CHK-38-service-port-infinite-literal.
- Deviations: 1. Test-only task as the amendment says; Instructions step 2 ("red first") cannot be red on a base that already carries T-CHK-13's fix, so I proved the test bites by mutations M1/M3/M4 instead (each reproduces the pre-T-CHK-13 whole-project throw). 2. Census `cmp` not run: the diff changes no file under `packages/*/src` (only a new test and fixture outside the census input), so `.reports/tsl/census/qadi.json` cannot change, and a census run writes into `../qadi` (T-TRK-16). For the reviewer to accept or re-run. 3. M2 survivor is equivalent (see Probes); killing it would mean testing a state the T-CHK-13 guard makes unreachable.
- Open: none.
- Next: the reviewer re-runs the new file and the M1/M3/M4 mutations (sed lines: `adapters/effect.ts` 227 `collect`'s catch, 238 the class-form `collect`; `types.ts` 2185).


### 2026-11-30T05:10Z · wf8-rev-T-CHK-38 · review → done
- Review (§9.1): diff vs Deliverables/Out of scope/amendment: test-only as the 2026-10-10 amendment says; only the new test, its fixture and this task file changed (all in `touches`); `adapters/effect.ts` / `types.ts` untouched; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Front-test fixtures carry no `fixtures/README.md` row by practice (one exception, a TSIR golden), so none required.
- Acceptance re-run (§9.2, own run): `pnpm exec vitest run packages/front/test/service-port-infinite-literal.test.ts` exit 0, 6/6. Throwaway diagnostics probe (not committed): K row1:10 and Tag row3:10 are refused `TSL-E218` by T-CHK-35's syntactic guard ("`1e999` in K/Tag"); KT row2:7 is refused through the T-CHK-13 table panic ("KT: it involves a numeric literal type ..."); V row2:6 by T-CHK-35; KC `TSL-E403`; no other diagnostic.
- Reviewer mutations (§9.3, private script, each restored by `git checkout`): M1 `collect` rethrows → KILLED 6/6. M3 class form read outside `collect` → KILLED 6/6. M2 `progress.current = undefined` before `serviceTable` removed, alone → SURVIVED (38/38 with `panic-survivors.test.ts`). Confirmed equivalent: every checker call of `serviceTable` is inside `collect`, which catches every `CheckerPanicError`, so the retry loop never reads `progress.current` for the table. R6 = M1 + M2 → KILLED 6/6. R1 `PortsByDeclaration.get/has` never throw the kept panic → KILLED (row 2 + exact-rows cases). R2 const port keyed by the VariableStatement instead of the declaration → KILLED (row 2 + exact rows). Survivors off this path: R3 class shape read from `typeArgs[0]` (Tag is refused by T-CHK-35's syntactic guard anyway; port shape reading is `adapter-effect.test.ts`'s concern), R4 `refuseUnreadableDeclaration` label dropped (not the emitting path for these refusals), R5 a no-op rewrite of the shape fallback (equivalent). None is a weakness against this task's acceptance.
- Deviations judged: 1 (no red first; the base already carries T-CHK-13) accepted, since M1/M3 restore the whole-project throw and the test fails. 2 (census `cmp` not run) accepted: no file under `packages/*/src` changed. 3 (M2 equivalent) accepted, reproduced above. 4 (setup) has no effect on the tree.
- Cheap gates (§9.4, pre-rebase): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (526 valid, 2 branch-stale tracker warnings); `gen-tsir-goldens --check` exit 0 (50), `gen-corpus-lean --check` exit 0 (135), `gen-lean-grids --check` exit 0, `gen-lean-tokens --check` exit 0, `gen-loop-examples --check` exit 0.
- Rebase (§9.5): onto main e0d15160. main's new commits are plan commits only. R4: the task lists no regenerated artifact, so there was nothing to regenerate.
- Full `pnpm check` (once, rebased tree d8d3da0c): exit 1. Only the vitest step failed: 4 failed / 10950 passed. The failures were the 3 known `evaluate-decision.differential` (baseline) and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)", which got an empty `lake env lean --version` (the known fake-lake empty-output load flake, T-TRK-37). Re-run alone: 22/22 passed (loadavg 31.49 31.90 25.09). Every other step, 49 up included, reported ok.
- baseline-only: yes.
- main moved before the merge (99c35722, a plan-only filing of T-P5-09/T-P5-10 with no code, test or generator input). Rebased again. Re-ran only what it can affect, per §9.3: `node scripts/check-plan.mjs` exit 0 (529 valid), plus the new test file (6/6). The full gate was not re-run.
