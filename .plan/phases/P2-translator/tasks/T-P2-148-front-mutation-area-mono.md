---
id: T-P2-148
title: "Front mutation area mono: mono.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (split of T-P2-127)"
phase: P2
lane: front
status: done
owner: wf75-impl-T-P2-148
claimed_at: 2026-12-14T14:08:25Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-mono*.test.ts"
  - "packages/front/test/fixtures/mutation-mono*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-148 — Front mutation area `mono`

> **Status:** `done` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed 2026-12-14 by the orchestrator, splitting T-P2-127 (dropped) with T-P2-149 along file lines; T-P2-64 depends on it.

## Goal

The area `packages/front/src/mono.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-127's cost projection (its handoff log, 2026-12-13, after T-P2-121's static reduction) put its whole area above the 100 machine-h stop line: the cost is the breadth of dynamic coverage (front code that nearly every front test reaches, at about 130 ms per test), not static mutants. Split along file lines, this area projects to about 39 machine-h (about 50 bound: 317,638 of the area's 1,216,928 mutant-test pairs) at T-P2-99's k = 0.78, under the 100 machine-h stop line. Read T-P2-127's handoff for the per-file and per-function breakdown.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).
- T-P2-127's handoff log (the projection this split is based on).

## Deliverables

- New in-process test files `packages/front/test/mutation-mono*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-mono*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/mono.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/mono.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 2 to 4 once at the new head.

## Acceptance criteria

> **Amended 2026-12-15 (§6.3, by the implementer applying [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md)'s T-P2-148 row).** `mono.ts` is front-rest (advisory) under D-16. The live agent run finished and is **progress evidence only**; the task becomes a **test-only landing** of its test diff; the score criterion is removed and no further Stryker run starts. The original criteria are kept struck through below.

- [x] the cold run that was live when D-16 landed is recorded as progress evidence: head, command, standard and strict scores, counts (Hit-limit vs time-based Timeouts), report path and sha256, byte-equality and enumeration checks (handoff 2026-12-15)
- [x] each survivor the new tests kill is listed as `mutation -> killing test`, each checked by hand-applying that mutant alone to `packages/front/src/mono.ts`, running `packages/front/test/mutation-mono.test.ts`, and restoring the source
- [x] `npx vitest run packages/front` green
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (the merge train §9.1): full gate, train wf75-train-3
- ~~the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256~~ (removed by D-16)
- ~~every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)~~ (removed by D-16 with the score criterion; reported for the progress run)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7). Line-range slices of a file are not an area (cut-spanning mutants, D-15 Findings).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10); more than 2 % registered equivalents in front stops for an owner decision. `// Stryker disable` stays forbidden.
- Without T-P2-120 the committed config's dry run fails (45 source-text tests); a run with a private `TSL_STRYKER_SKIP_FILE` is not acceptance evidence.
- New test files that spawn processes must be classified (`vitest.config.ts` `SPAWNING_TESTS`, `tests/vitest-projects.test.ts` rule (d)); prefer in-process tests.

## Out of scope

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64). The sibling split T-P2-149.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- Split from T-P2-127 (above the 100 machine-h stop line). Area: `packages/front/src/mono.ts`. Projection: about 39 machine-h (about 50 bound: 317,638 of the area's 1,216,928 mutant-test pairs). Stop line: about 100 machine-h.

### 2026-12-15T01:30Z · wf75-impl-T-P2-148 · in-progress → review
- Did: claimed on main (`f27cd7877`, 1-minute load 22.48 after waiting about 6 h from 35 to 54); worktree `../tsl-T-P2-148`, branch `tsl/T-P2-148-front-mutation-area-mono`. New in-process test file `packages/front/test/mutation-mono.test.ts` (60 tests, no spawned process; the checker runs in-process through `withProject`) and fixture `packages/front/test/fixtures/mutation-mono/` (`tsconfig.json`, `input.ts`, `other.ts`, `unify.ts`, `context.ts`; `npx tsc -p packages/front/test/fixtures/mutation-mono/tsconfig.json` → exit 0). The tests assert: the exact instance key of every `TsirType` form and the percent-escaping of key atoms (`encodeTypeInstance`); the planner (`planMonomorphization`, with the mapper `lower/module.ts` gives it) on one generic per rule: instance order, ids and bindings, the cap boundary and its exact refusal, arrow / function-expression / imported generics, the clash refusal for a class, an enum and a pattern binding (first clash named), polymorphic recursion versus nested and cross-generic calls, explicit prefixes and dependent defaults (`under`), the no-candidate reason, `this` parameters, non-generic callees, the 16-level depth bound, record and union formals, the contextual-default check with widened literals and its exact refusal; `mergeCandidates` through a mapper that keeps literal types; `planMonomorphizationSafe` (full plan, empty plan on a checker panic, a defect thrown). Commits `10a569cdb`, `f97318ca0`, `eb4738683`.
- **D-16 landed during the run** (plan commit `77a8bb623`, 2026-12-14): `mono.ts` is front-rest (advisory); its row for T-P2-148 says the live run may finish as progress evidence only, the task becomes a test-only landing, the score criterion is removed and no further Stryker run starts. I applied that row to this task file's acceptance (a §6.3 amendment, struck-through originals kept); the orchestrator should confirm. No Stryker-class process was started after `77a8bb623`.
- Instruction 1 (projection): first enumeration at `10a569cdb` found **576 static** mutants (220.6 machine-h bound), because the test file planned the fixture at collection time (covered by no test, so Stryker counted those lines as static). Fixed in `f97318ca0` (plans inside the tests) and re-enumerated: `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/mono.ts --json --timing` at `f97318ca0` → exit 0; dry run 7,372 tests in 15 min 25 s; **947 mutants**, 5 static (5 hybrid, 0 only-static); `netTime` 49.2 machine-h bound, **38.4 machine-h at k = 0.78**, under the 100 machine-h stop line. Output `.tmp/enum1/enumeration.json`, sha256 `f0a06c5d944208d25de2a23ddf9711b4a8dc22974af0a9ce3d19a123bf53baba` (the static one kept as `.tmp/enum0-static/`, sha256 `80c964f6…93d8`). Both enumerations ran with fewer than 2 Stryker-class processes live (ps of `npm exec stryker run` and the runner's workers) and load ≤ 24 at the check.
- Instruction 2 (cold run, **progress evidence only** under D-16): `env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/mono.ts npx stryker run stryker.config.mjs` at `f97318ca0c66b6cb670232c378bcd737dfaea345`, detached (nohup, exit file, `timeout 540` polls); `.reports/tmp/stryker/front/` empty before (no `incremental.json`); started 2026-12-14T17:10:42Z with 1 other Stryker run live (slot check load 23.84; 24.34 when the start was recorded); done in 351 min 37 s, exit 1 (Stryker's own `break` threshold 80 against its standard score). Load ranged 13 to 72 during the run. Report `.tmp/run1/mutation.json` in the worktree, sha256 `6fa0dac33112335b48b4c8481c1a4bada46d915e277a01302699432f47efba45`; log `.tmp/run1/log.txt`.
- Instruction 3 (on that run): every `files[*].source` and `testFiles[*].source` equals `git show f97318ca0:<path>` → **123/123** (1 file, 122 test files). Mutant set by `mutantKey`: report 947 = enumeration 947, only-in-report 0, only-in-enumeration 0. Script `.tmp/score.mjs`.
- Instruction 4 (on that run): `fullDenominatorScore` with the committed register (0 entries) → **standard 74.55, strict 73.60** (697/947). Killed 697, Survived 181, NoCoverage 60, Timeout 9 (Hit-limit 0, time-based 9, none re-confirmed: D-16 forbids a further run), RuntimeError 0, CompileError 0, missing 0, extra 0, equivalent 0. Below 80 mostly because the `f97318ca0` tests shared one cached plan across tests: Stryker ran each mutant only against the test that computed the plan, so the other tests' assertions never saw it. `eb4738683` plans in every test.
- Instruction 5 (kills, by hand under D-16, no second run): each of the run's 250 undetected mutants was applied alone to `packages/front/src/mono.ts` (location and replacement from the report), `npx vitest run packages/front/test/mutation-mono.test.ts` was run, and the source was restored (`.tmp/handapply.mjs`; `git diff HEAD -- packages/front/src` empty afterwards). At `eb4738683`, **97 are killed** (41 NoCoverage, 51 Survived, 5 Timeout); the rest survive the new file. That puts an *estimate*, not a measurement, of 794/947 = 83.8 % strict, if the suite kills nothing else. Results `.tmp/hand4.tsv`, sha256 `71083cff737fd93c98c8adc7dd4cd77727bd7f2940a8dfedbe4e519a03f578d1`. `mutation -> killing test` (first failing test; `+n` = n more failing tests):
  - k1: a literal candidate merges into the primitive candidate it widens to, and the primitive is the binding
  - k2: a string literal widens to str and merges with a str candidate
  - k3: distinct literals alone, or candidates that widen to different primitives, resolve no tuple
  - k4: a boolean literal widens to bool and merges with a bool candidate
  - k5: the primitive is kept whichever argument brings it
  - k6: a type parameter nested 16 type arguments deep is bound; one level more exceeds the walk's depth bound and no tuple resolves
  - k7: the generic declaration ids are exactly those of the generics with instances
  - k8: equal literal candidates are one candidate: the literal is the binding
  - k9: an argument the mapper cannot map resolves no tuple
  - k10: an arrow and a function expression bound to a const are generics named by the const
  - k11: a parameter with no candidate and no default names itself; nothing is instantiated
  - k12: an instance named like a class, an enum or a pattern binding of the module refuses the generic, naming the clash
  - k13: a self-call whose tuple names the type parameter is polymorphic recursion; the same call from a nested function is not
  - k14: self-calls from a nested function declaration or function expression are no recursion refusal
  - k15: a context that names another type refuses the default, naming the defaulted parameter
  - k16: a literal the context gives agrees with the default's primitive, at top level and below it
  - kills: 119:49 BlockStatement "{}" (NoCoverage) -> k1+3; 120:7 ConditionalExpression "true" (NoCoverage) -> k1+3; 120:7 ConditionalExpression "false" (NoCoverage) -> k1+3; 120:7 EqualityOperator "type.k !== \"lit\"" (NoCoverage) -> k1+4; 120:18 StringLiteral "\"\"" (NoCoverage) -> k1+3; 120:25 BlockStatement "{}" (NoCoverage) -> k1+3; 121:9 ConditionalExpression "true" (NoCoverage) -> k1+3; 121:9 ConditionalExpression "false" (NoCoverage) -> k2; 121:9 EqualityOperator "typeof type.value !== \"str…" (NoCoverage) -> k1+4; 121:31 StringLiteral "\"\"" (NoCoverage) -> k2; 121:48 ObjectLiteral "{}" (NoCoverage) -> k2; 121:53 StringLiteral "\"\"" (NoCoverage) -> k2; 122:9 ConditionalExpression "true" (NoCoverage) -> k3+1; 122:9 ConditionalExpression "false" (NoCoverage) -> k1+1; 122:9 EqualityOperator "typeof type.value !== \"num…" (NoCoverage) -> k1+3; 122:31 StringLiteral "\"\"" (NoCoverage) -> k1+1; 122:48 ObjectLiteral "{}" (NoCoverage) -> k1+1; 122:53 StringLiteral "\"\"" (NoCoverage) -> k1+1; 123:12 ObjectLiteral "{}" (NoCoverage) -> k4; 123:17 StringLiteral "\"\"" (NoCoverage) -> k4; 142:34 ArrowFunction "() => undefined" (NoCoverage) -> k1+3; 144:9 ConditionalExpression "true" (NoCoverage) -> k1+3; 144:9 EqualityOperator "first !== undefined" (NoCoverage) -> k1+3; 148:34 ArrowFunction "() => undefined" (NoCoverage) -> k1+3; 148:46 ConditionalExpression "true" (NoCoverage) -> k5+2; 148:46 ConditionalExpression "false" (NoCoverage) -> k1+3; 148:46 EqualityOperator "record.encoded.k === \"lit\"" (NoCoverage) -> k1+4; 148:67 StringLiteral "\"\"" (NoCoverage) -> k5+2; 149:9 ConditionalExpression "true" (NoCoverage) -> k3; 149:9 ConditionalExpression "false" (NoCoverage) -> k1+3; 149:9 LogicalOperator "widest !== undefined || wid…" (NoCoverage) -> k3; 149:9 EqualityOperator "widest === undefined" (NoCoverage) -> k1+3; 149:33 MethodExpression "widened.some(w => JSON.stri…" (NoCoverage) -> k3; 149:47 ArrowFunction "() => undefined" (NoCoverage) -> k1+3; 149:54 ConditionalExpression "true" (NoCoverage) -> k3; 149:54 ConditionalExpression "false" (NoCoverage) -> k1+3; 149:54 EqualityOperator "JSON.stringify(w) !== JSON.…" (NoCoverage) -> k1+3; 149:100 BlockStatement "{}" (NoCoverage) -> k1+3; 150:7 CallExpression ";" (NoCoverage) -> k1+3; 178:39 BooleanLiteral "true" (NoCoverage) -> k6; 772:127 StringLiteral "\"\"" (NoCoverage) -> k7+1; 133:11 ConditionalExpression "true" (Survived) -> k8; 133:26 ArrowFunction "() => undefined" (Survived) -> k8; 133:33 ConditionalExpression "true" (Survived) -> k5+2; 133:33 ConditionalExpression "false" (Survived) -> k8; 133:33 EqualityOperator "JSON.stringify(d.encoded) !…" (Survived) -> k5+3; 136:9 ConditionalExpression "true" (Survived) -> k5+2; 178:7 ConditionalExpression "false" (Survived) -> k7+1; 178:7 EqualityOperator "depth >= UNIFY_MAX_DEPTH" (Survived) -> k7+1; 187:33 BooleanLiteral "true" (Survived) -> k9; 195:32 ConditionalExpression "true" (Survived) -> k7+3; 199:80 ArithmeticOperator "depth - 1" (Survived) -> k7+1; 213:34 BlockStatement "{}" (Survived) -> k7+3; 218:44 BlockStatement "{}" (Survived) -> k7+3; 213:7 ConditionalExpression "false" (Survived) -> k7+3; 220:7 CallExpression ";" (Survived) -> k7+3; 221:18 ConditionalExpression "true" (Survived) -> k7+3; 221:18 ConditionalExpression "false" (Survived) -> k7+3; 221:18 LogicalOperator "constituent !== undefined |…" (Survived) -> k7+3; 221:18 EqualityOperator "constituent === undefined" (Survived) -> k7+3; 222:11 BooleanLiteral "ok" (Survived) -> k7+3; 222:11 ConditionalExpression "true" (Survived) -> k7+3; 228:12 BooleanLiteral "false" (Survived) -> k7+3; 430:53 ConditionalExpression "false" (Survived) -> k10+2; 560:44 ConditionalExpression "true" (Survived) -> k11+1; 572:19 ConditionalExpression "true" (Survived) -> k12+1; 592:10 ConditionalExpression "false" (Timeout) -> k13+1; 592:38 LogicalOperator "(node.kind === SyntaxKind.F…" (Survived) -> k13+1; 592:38 ConditionalExpression "false" (Survived) -> k13+1; 592:38 LogicalOperator "node.kind === SyntaxKind.Fu…" (Timeout) -> k13+1; 592:38 ConditionalExpression "false" (Timeout) -> k14; 592:10 EqualityOperator "enclosing === undefined" (Survived) -> k13+1; 592:86 ConditionalExpression "false" (Survived) -> k13; 592:128 ConditionalExpression "false" (Survived) -> k14; 601:9 ConditionalExpression "false" (Survived) -> k7+2; 683:7 ConditionalExpression "false" (Survived) -> k3; 720:73 ArrayDeclaration "[]" (Survived) -> k15; 746:42 ConditionalExpression "true" (Timeout) -> k7+1; 746:42 EqualityOperator "argument.kind !== SyntaxKin…" (Timeout) -> k7+1; 770:7 ConditionalExpression "false" (Survived) -> k7+1; 770:7 EqualityOperator "value === null" (Survived) -> k7+1; 770:25 EqualityOperator "typeof value !== \"object\"" (Survived) -> k7+1; 770:42 StringLiteral "\"\"" (Survived) -> k7+1; 770:52 BlockStatement "{}" (Survived) -> k7+1; 772:9 ConditionalExpression "false" (Survived) -> k7+1; 772:22 StringLiteral "\"\"" (Survived) -> k7+1; 772:36 ObjectLiteral "{}" (Survived) -> k7+1; 772:41 ConditionalExpression "false" (Survived) -> k7+1; 772:84 ConditionalExpression "true" (Survived) -> k7+1; 772:84 ConditionalExpression "false" (Survived) -> k7+1; 772:84 EqualityOperator "typeof record.value !== \"n…" (Survived) -> k7+1; 772:108 StringLiteral "\"\"" (Survived) -> k7+1; 772:119 StringLiteral "\"\"" (Survived) -> k7+1; 772:65 StringLiteral "\"\"" (Survived) -> k7+1; 772:76 StringLiteral "\"\"" (Survived) -> k7+1; 802:10 LogicalOperator "theirs !== null || ours !==…" (Survived) -> k7+1; 837:63 ConditionalExpression "false" (Survived) -> k16+1
- Acceptance (as amended by D-16):
  - [x] progress run recorded: above (head `f97318ca0`, command, standard 74.55 / strict 73.60, counts, Timeouts 0 hit-limit / 9 time-based, report sha256 `6fa0dac3…efba45`, 123/123 byte-equal, 947 = 947)
  - [x] kills listed as `mutation -> killing test`, each hand-applied alone and restored: 97, above
  - [x] `npx vitest run packages/front` at `eb4738683` → exit 0, 139/139 files, 8,325/8,325 tests (334 s, load about 5 to 12)
  - [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty (0 bytes)
  - [ ] `pnpm check` exits 0 → deferred to §9 step 5 (the merge train)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (702 tasks valid, 8 warnings: the stale tracker on a branch by design, and active overlaps including T-P2-148/T-P2-64's umbrella glob, expected). `npx vitest run tests/vitest-projects.test.ts` → 7/7 (the new file spawns nothing, so it needs no `SPAWNING_TESTS` entry). Check-steps 71 to 76: none run, a test-only diff changes none of their inputs. No generator output can change. `git diff --stat main...HEAD`: the task file and the 6 test/fixture files, all inside `touches`; no tracker change.
- Implementer mutations (before the run, against the new file): cap `>` → `>=` → killed (3 tests); instance `sort` removed → killed; nested-function enclosing reset removed → killed; `;` dropped from the key-atom escapes → killed; `toUpperCase` dropped → killed; `rotup` → `tup` → killed; clash check off → killed (2); class / enum not reserved → killed (2 each); import alias not followed → killed (3); `this` not filtered → killed (2); `planMonomorphizationSafe` catching every error → killed; `under` omitted → killed; `fnr` → `fn` → killed; the `;` before `lib` args dropped → killed. Survivors: `padStart(2)` → `padStart(1)` (equivalent: every escaped code point is ≥ 0x23, two hex digits), and the explicit too-many-type-arguments guard (only reachable through a TypeScript error, which the fixture does not carry).
- Deviations: 1. Tests written before the first run (as T-P2-147). 2. The static-coverage mistake cost one extra enumeration (15 min). 3. The run's head `f97318ca0` is not the final head; under D-16 it is progress evidence, and the kills at `eb4738683` are by hand. 4. The §6.3 acceptance amendment from D-16's row was applied here by the implementer, not by the orchestrator (the row says the orchestrator applies it when the session ends). 5. The prompt's Stryker cap of 3 was out of date: PROTOCOL §14 was 2 at claim time, and I used 2.
- Flakes: none. Regenerated artifacts: unchanged.
- Open: none. Next: reviewer (§9), then the merge train.

### 2026-12-15T00:30Z · wf75-rev-T-P2-148 · review (approved (train))
- §9.1: diff = `packages/front/test/mutation-mono.test.ts`, the fixture `packages/front/test/fixtures/mutation-mono/` (5 files) and the task file; all inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No `src`, `spec/`, `scripts/`, `vitest.config.*` or Stryker config change: no §7 exception (a)/(b). The test file spawns nothing (`withProject` runs the checker in-process; no `spawn`/`child_process` in `project.ts`/`tsapi.ts`), so no `SPAWNING_TESTS` entry is needed. D-16 (`.tasks/decisions/D-16-mutation-gate-scope.md`, T-P2-148 row): "the live run may finish as progress evidence only; §6.3 amendment to a test-only landing …; remove the score criterion; no further Stryker run". The transition text says the orchestrator delivers it "a §6.3 amendment in the owner's worktree, checked present by the §9 reviewer": checked present, and it matches the row (score criterion and the enumeration/byte-equality criteria struck, test-only acceptance as for T-P2-128). Deviation 1 (implementer applied the amendment): accepted, that is the route D-16 names. Deviation 2 (Stryker cap 2, not the prompt's 3): accepted, §14 says 2. Deviations 3 to 6: accepted (progress evidence only under D-16; no Stryker run by me either). Nit, not a bounce: the title still says "≥ 80"; D-16 does not retitle T-P2-128/148.
- §9.2 acceptance (re-run, not trusted): `npx tsc -p packages/front/test/fixtures/mutation-mono/tsconfig.json` → exit 0. `npx vitest run packages/front` (pre-rebase head `e6f6b1ac2`) → exit 0, 139 files, 8,325 passed. `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 bytes. Progress-run record: report `.tmp/run1/mutation.json` read directly; its mutant statuses match the handoff's counts as far as I read them (e.g. the 802:10 and 181 rows below).
- §9.3 reviewer probes (independent; each applied alone to the worktree, `npx vitest run packages/front/test/mutation-mono.test.ts`, source restored, `git diff HEAD` empty afterwards; script in my private scratch dir):
  - P2 `unifyAgainst` type-argument arity check dropped → killed (2 failed)
  - P4 `unifyAgainstFormalUnion` never prefers the binding member (`if (bindsNew)` → `if (false)`) → killed (2)
  - P6 instance sort reversed → killed (1)
  - P7 clash map overwritten (last clash named, not first) → killed (2)
  - P8 depth bound `> UNIFY_MAX_DEPTH + 1` → killed (2)
  - P9 `memberSeen.delete(formalId)` dropped → killed (2)
  - P1 `seen.has(formalId)` returns false → survives the new file (the cold run's 181:34 BooleanLiteral mutant: Killed there by the rest of the suite)
  - P3 `reduced === "nothing"` returns false → survives the new file
  - P5 `leafSuccess ??= attempt` dropped → survives the new file
  - P10 `only === undefined` returns `undefined` → survives the new file
  - test/fixture probes: T1 third `wide` tuple removed → killed (3); T2 capped plan at cap 3 → killed (1); T3 the `ds__bool` pattern-binding clash removed → killed (2); T4 `useCr` context agrees with the default → killed (2)
  - Survivors P3/P5/P10 are not in the implementer's kill list (no disagreement); under D-16 there is no score criterion, so they are advisory (front-rest).
- **Hand-kill list audit (correction):** spot-checks 601:9 ConditionalExpression `false` → killed (3) and 720:73 ArrayDeclaration `[]` → killed (1), as listed. **802:10 LogicalOperator `theirs !== null || ours !== null` is NOT killed**: `.tmp/handapply.mjs` splices the report's replacement text without parentheses, so at 802 (followed by ` && JSON.stringify(…)`) it applied `theirs !== null || (ours !== null && …)`, a different mutant from Stryker's AST mutant `(theirs !== null || ours !== null) && …`. Applied with the AST's grouping it survives the new file (60/60 pass). I checked every LogicalOperator undetected mutant of the report for the same precedence hazard: only 802:10 is in the kill list and affected (756:11's second variant is affected but is not listed as killed; 592:38's `&&` variant before `||` keeps its grouping). Every other mutator kind in the list (ConditionalExpression to a literal, EqualityOperator, ArithmeticOperator, StringLiteral, BlockStatement, ArrowFunction, MethodExpression, BooleanLiteral, ObjectLiteral, ArrayDeclaration, CallExpression) splices without a precedence change. Corrected figures: **96 kills (41 NoCoverage, 50 Survived, 5 Timeout)**, estimate 793/947 = **83.7 %** strict (still an estimate, not a measurement). The 802:10 LogicalOperator line of the implementer's list stands corrected by this entry (the log is append-only).
- §9.4 cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 707 tasks valid (1 warning: the stale tracker, by design on a branch).
- §9.5 rebased onto main `2732c4162` (clean, 124 commits incl. `packages/front/src/types.ts`, the mapper the tests use; `mono.ts` unchanged). R4: no regenerated artifact listed, nothing to regenerate. Pre-merge gate: `npx vitest run packages/front tests/vitest-projects.test.ts` → exit 0, 152 files, 8,483 passed (361 s, load about 7 to 12). Check-steps 71 to 76: not run, a test-only diff under `packages/front/test/` changes none of their inputs (no refusal code, extraction outcome, TSIR, translator output or Lean). Tree `85ca6ddba984418036e278c1c5e9fb130282a8a1` (before this commit).
- Baseline-only: n/a until the train's full gate. Regenerated artifacts: unchanged. Flakes: none.
- Full gate: deferred to the merge train (§9.1); "`pnpm check` exits 0" stays unticked until the train's line.
- Verdict: approved (train).
train: ready

### 2026-12-15T02:30Z · wf75-train-3 · review → done
- Merge train §9.1, train `wf75-train-3`, carried alone: T-P2-148 (handoff ended `train: ready`, verified). Boarded at branch head `9123b0eb4` on main `2732c4162`; stack = a detached worktree at main, fast-forwarded to `9123b0eb4` (clean, no rebase needed). R4: no regenerated artifact listed, nothing regenerated.
- full gate: train wf75-train-3, `pnpm check` exit 0 on `9123b0eb4` ("run-check: all steps passed"; vitest 513 files, 16,532 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests, ratchet OK, 0 unexpected; 1,455 s vitest, load 7 to 55 during the run). Baseline-only.
- Main did not move during the gate (`2732c4162` before and after). Status done; "`pnpm check` exits 0" ticked from this line.
