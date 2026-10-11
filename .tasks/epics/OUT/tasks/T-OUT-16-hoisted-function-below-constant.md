---
id: T-OUT-16
title: "A constant that calls a hoisted `function` declared below it is refused although JavaScript runs it"
phase: OUT
lane: translate
status: done
owner: impl-out16
claimed_at: 2026-10-11T03:12Z
size: M
priority: normal
depends_on: [T-OUT-15, T-OUT-17, T-OUT-18, T-CHK-14, T-CHK-16, T-CHK-15, T-P3-13]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/fixtures/constant-initialiser-16/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/front/src/lower/module.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  # amended at implementation under PROTOCOL §6.3 (see the handoff, Deviations 1-2): files the version step and the rule change reach
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/refused/input.ts"
  - "packages/translate/test/fixtures/constant-calls-function/dead-deferred/input.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-230
decision: [D-05, D-11]
findings: [C10.13]
fulfils: []
relates: [T-OUT-15, T-OUT-13]
---

# T-OUT-16 — A constant that calls a hoisted `function` declared below it is refused although JavaScript runs it

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-15 implementation (`[impl-out15]`). Coverage, not soundness: the refusal below is conservative and located.

## Goal
`export const X = later(1); export function later(n) {{ return n + 1 }}` (valid JavaScript: a function declaration is hoisted) elaborates and agrees with Node, while `const later = (n) => n + 1` declared below stays refused (temporal dead zone).

## Why
T-OUT-15 refuses a constant whose initialiser reaches a same-module declaration that starts after it, because the TSIR does not tell a hoisted `function` declaration from an arrow `const` (both are `functions` with a span): `refused/HOISTED` in `constant-calls-function`. The front end knows the syntax kind; the fact has to reach the translator (a TSIR field, or the span's first token) or stay refused with the detail it has.

## Findings addressed
- **C10.13**: closed by Deliverables.

## Decision
- **D-05, D-11:** the schema route is decided here (see Design); an implementer analysed the task and found no correct fix without a TSIR fact: for a `function` declaration the front gives the `TsirFunction` the span of the whole declaration, and the translator's `evaluationBlocker` sees only TSIR, so nothing tells a hoisted declaration from `const f = () => …`. Span heuristics (first token) are rejected: they read source text the translator does not have.

## Design (decided in the plan, scope amendment of PROTOCOL §6.3)
1. **Schema, the version after the one T-P3-13 lands (`tsir/0.4`, so this task takes `tsir/0.5`; T-P3-13 is in `depends_on`)** (additive key, so a minor bump per `version.ts`): `TsirFunction.hoisted?: true`, written ONLY for a `FunctionDeclaration` (absent = arrow or function-expression `const`). `SCHEMA_VERSION` becomes `tsir/0.5`; `ACCEPTED_SCHEMA_VERSIONS` gains `tsir/0.4` (newest first). A `tsir/0.4` (or older) document decodes with no `hoisted`, i.e. NOT hoisted: conservative, the constant stays refused. A `tsir/0.4` consumer refuses the new key (strict decode), as for every additive bump. The decoder rejects `hoisted: false` (only `true` or absent) and `hoisted` in a document declaring `tsir/0.4` or older.
2. **Front:** `lowerFunctionDeclaration` in `packages/front/src/lower/module.ts` sets `hoisted: true`; arrow and function-expression consts never set it.
3. **Translator** (`evaluationBlocker`, `packages/translate/src/funs.ts`): the declared-after (TDZ) rule stays for constants and non-hoisted functions and is skipped ONLY when the target is a hoisted function. Hazards that stay refused (each a ReferenceError at load in Node): an arrow/expression `const` below the constant; a constant below the constant; a hoisted function reached from the constant whose body reaches a later arrow const or a later constant (the call runs at load, before that binding is initialised). The reach is transitive through hoisted callees; one non-hoisted or constant target below the use refuses.
4. **CCR-EL-230** (reserved at claim; verify the registry: latest used is CCR-EL-229 at filing): spec 005 §8 gains the `tsir/0.5` text (`hoisted`, accepted range, 0.4 read rule), `spec/README.md` history row (append-only); the `tsir/0.3` example in spec 013 §1.3 is left as is (it is illustrative, no check reads it; T-TRK-19 and T-CLAIM-09 own that file, and ordering against them would delay this task for no data reason). If a gate does read it, amend under §6.3 and order by a plan commit.
5. **Regeneration (D-11), in this order:** `scripts/gen-tsir-goldens.mjs` (nearly all 48 goldens containing a function declaration change, plus `fixtures/golden/tsir/manifest.json` version) -> `scripts/gen-corpus-lean.mjs` (corpus, if it changes) -> the verify digest; DRT `pr` then `nightly` LAST. The reviewer justifies every digest claims-part change (`verdict`, `steps`, `summary`, `register`, `theorems`); expected: none, the translator output differs only for a constant calling a hoisted function below it.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker`, `#emitConstant`; the handoff of T-OUT-15; `packages/translate/test/constant-calls-function.test.ts`.

## Deliverables
1. Schema: `hoisted` on `TsirFunction`, `tsir/0.4`, version handling and the 0.3 read rule, with tests in `schema.test.ts`, `version.test.ts` (`form-migration.test.ts` reads `SCHEMA_VERSION`, so it follows; only its stale title text may stay). 2. Front: `lowerFunctionDeclaration` sets it. 3. Translator: the rule of Design item 3. 4. Spec 005 §8, `spec/README.md` row under CCR-EL-230. 5. Regenerate in D-11 order. 6. Test `constant-initialiser-16.test.ts`, Node vs real Lean: hoisted callee below the constant (elaborates, same value); a hoisted callee below that calls another hoisted function; and each hazard row refused with the located diagnostic: arrow const below, constant below, hoisted function reaching a later arrow const, hoisted function reaching a later constant; a `tsir/0.4` document with a function below stays refused.

## Acceptance criteria
- [x] The new test passes against real Lean and Node: `pnpm exec vitest run packages/translate/test/constant-initialiser-16.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 12: every hazard row killed (drop the TDZ rule for arrow consts; drop it for constants; drop the transitive reach through a hoisted callee; treat a missing `hoisted` as true; skip the rule for every function; front sets `hoisted` on arrows; front omits it on declarations; decoder accepts `hoisted: false`; decoder accepts it under `tsir/0.4`; version list drops 0.4; goldens not regenerated; spec row missing), plus the usual operator mutations.
- [x] TSIR goldens regenerated in D-11 order; the diff is only `hoisted: true` on declarations and the manifest version; corpus and digest change justified (expected none in the claims part).
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and the other four `scripts/gen-*.mjs --check` exit 0; DRT `pr` then `nightly` last.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant is evaluated once at module load, in source order: a value Lean holds must be the value Node computes, or the refusal stays.

## Out of scope
- The order of constants and functions (T-OUT-13); the rule of T-OUT-15 for throwers, recursion, `while` loops and externals.
- Hoisting of `var`, class declarations, and function declarations nested in blocks (not hoisted here: only module-level `FunctionDeclaration`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T06:50Z · impl-out16 · in-progress → review
- Did: `TsirFunction.hoisted?: true` (`tsir/0.5`, CCR-EL-230): `packages/tsir/src/version.ts` (`SCHEMA_VERSION`, `TSIR_0_4`, accepted range newest first), `schema.ts` (the optional key `Schema.optionalKey(Schema.Literal(true))`, `validateHoisted` for `decodeTsirProgram` and `decodeTsirModule`, `tsir/0.4` joins the form-carrying versions and the `exact` versions); `packages/front/src/lower/module.ts` (`hoisted()` wraps the result of `lowerFunctionDeclaration`, plain and every instance of a generic one; arrow and expression consts never set it); `packages/translate/src/funs.ts` (`evaluationBlocker` skips the declared-after test only for a target with `hoisted`; `deadZoneBlocker` gains the same test for a non-hoisted FUNCTION, see Deviations 3); spec 005 rev 1.21 (§2, §8.1 row, §8.2 read rule), spec 008 rev 1.45 (`TSL-E502` text), `spec/README.md` 1.236; new test `packages/translate/test/constant-initialiser-16.test.ts` (25 tests, 20 fixtures under `fixtures/constant-initialiser-16/`); `version.test.ts`, `schema.test.ts`, `form-migration.test.ts`, `sample.tsir.json` (+ `generate-sample.mjs`) follow the version; `constant-calls-function.test.ts` (HOISTED is a value now; `late-function` names `later` through `viaLater`); `vitest.config.ts` lists the new real-Lean test in SPAWNING_TESTS (rule (d)).
- Acceptance (final tree `eb146e16f39d`, after rebase onto main `1252d796`):
  - `pnpm exec vitest run packages/translate/test/constant-initialiser-16.test.ts` exit 0, 25 passed (Node vs real Lean for the accepted rows, fresh Node for every refused row).
  - `pnpm check` exit 0 (`run-check: all steps passed`), Test Files 1 failed | 294 passed, Tests 3 failed | 10090 passed: the 3 failures are exactly the 3 `KNOWN-FAILURE` evaluate-decision lines (§11.10 tolerated: no other failure, no load-only timeout in this run). An earlier run on the pre-rebase tree hit ENOSPC (the disk fell to 0 because of other processes; `analyze.test.ts` failed there and passed alone, 51/51) and a second one failed on the new gates of main (`check-step 85`, `tests/vitest-projects.test.ts` rule (d)); both were fixed (Deviations 4, 5) and the run above is the one that counts. Load average 33 to 50, disk 60 GiB free.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-lean-grids.mjs --check`, `gen-lean-tokens.mjs --check`, `gen-loop-examples.mjs --check`: all exit 0 (pre-rebase; the regenerators were re-run after the rebase and changed nothing; check-steps 72, 74, 49, 53 in the full run).
  - DRT `pnpm ts-lean drt --profile pr`: PASS, 16603 cases, exit 0; then `--profile nightly`: PASS, 1000070 cases, divergences 0, flaky 0, harness 0 (run LAST, pre-rebase); check-step 80-drt-pr in the full run passed on the final tree.
  - `node scripts/check-plan.mjs` exit 0 (only the two stale-tracker warnings a task branch has by design); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (232 CCRs); `pnpm typecheck:packages` and `node scripts/check-front-hygiene.mjs` exit 0.
  - Census: `node scripts/tsl-census.mjs` on this branch vs a fresh clean-main worktree at the claim commit: `cmp` identical (neither run's `qadi.json` committed; the committed file is stale, T-TRK-29).
- Tree: `82cffa813a44442f07c71b2c4ea654b2cfaab050`; base `1252d796` (main, T-TRK-14 plan commit); branch HEAD before this entry `eb146e16`.
- Baseline-only: yes (the only failing tests are the 3 known evaluate-decision ones).
- Probes: 22 mutations, 20 killed, 2 survivors that are redundant by construction. KILLED: (1) `deadZoneBlocker` drops the rule for constants, (2) drops the walk through callees (no transitive reach), (3) a function is never in a dead zone for a value read, (4) the front sets `hoisted` on every function, (5) the front omits it on declarations, (6) the decoder accepts `hoisted: false`, (7) accepts `hoisted` under `tsir/0.4`, (8) the version list drops `tsir/0.4`, (9) the golden manifest not regenerated, (10) generic instances not hoisted, (11) `decodeTsirModule` skips the check, (12) `decodeTsirProgram` skips it, (13) `evaluationBlocker` same-module test dropped, (14) function comparison flipped in `deadZoneBlocker`, (15) `tsir/0.4` not form-carrying, (16) `tsir/0.4` refuses `exact`, (17) both rules skip every function (M01 + M05), (18) both rules treat a missing `hoisted` as true, (19) the spec CCR row missing (`check-ccr.mjs` exit 1), (20) `evaluationBlocker` `>` flipped to `<`. SURVIVED: skipping the rule for every function in `evaluationBlocker` ALONE, and "a missing `hoisted` counts as true" in `evaluationBlocker` ALONE: `deadZoneBlocker` (which runs first for every constant) refuses the same arrow-below programs, so each rule alone is covered by the other; both together are killed (17, 18). The `evaluationBlocker` test is T-OUT-15's older, coarser rule (it also refuses a dead branch `true ? 1 : later(1)`); kept as defence in depth, not removed.
- Regenerated artifacts: TSIR goldens changed by the manifest `schemaVersion` ONLY (`tsir/0.4` to `tsir/0.5`): the corpus declares no `function` declaration (every function in `fixtures/apps` is an arrow `const`), so the plan's "nearly all 48 goldens change" does not happen. Lean corpus: unchanged. Digest: only `report.sha256` (`ca62d2a2...` to `676a84f3...`, bytes unchanged at 1101690, because the report embeds the TSIR schema version); claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) unchanged.
- Flakes: none in the final run. (`analyze.test.ts` 2 failures in the ENOSPC run: passed alone 51/51, load 30.)
- Evidence: commits on `tsl/T-OUT-16-hoisted-function-below-constant`; Node-vs-Lean outcomes are asserted in the test, not stored.
- Deviations: (1) touches amended under §6.3: `spec/components/008-tsl-diagnostics.md` (the `TSL-E502` wording said "declared after the constant"; it is now "an arrow or function-expression `const`"), `fixtures/README.md` (the golden row names the version), `packages/tsir/test/{form-migration.test.ts,generate-sample.mjs,sample.tsir.json}` (the version step; same files T-P3-13 touched), `packages/translate/test/constant-calls-function.test.ts` and two fixtures (HOISTED is a value now), `vitest.config.ts`. Accepted. (2) `vitest.config.ts` overlapped the open tasks T-TRK-14, T-TRK-16, T-BLT-21 (and T-TRK-29 through them): ordered by two plan commits on main (`7286fb02`, `1252d796`) that make T-TRK-14, T-TRK-16 and T-BLT-21 depend on T-OUT-16; `check-plan` is clean on the branch. (3) Scope addition inside the task's rule: `deadZoneBlocker` (T-OUT-18) judged only a LATER CONSTANT, so a function VALUE read of an arrow const below (`export const R = later; export const later = (n) => n + 1`) was emitted although Node throws a ReferenceError at load (T-OUT-18 hole, found by the probe of this task's hazard rows). It now refuses a non-hoisted function declared below as well (detail: `reads a constant declared after it (temporal dead zone): it reaches \`later\`...`); same-statement `export const C = f(1), f = (n) => n + 1` too. Covered by `value-arrow-below` and `same-statement`. (4) `scripts/check-steps/85-extract-callers.mjs` (T-PIPE-07, landed on main during this task): the test extracts through `extractTypeValid`, so the fixtures that read a binding before its declaration carry `// @ts-ignore TS2448` (the extraction is type-valid; Node still fails to load them); no allowlist entry added. (5) Full-run ENOSPC episode: the volume hit 0 bytes free while other agents' jobs ran; not caused by this task (its worktree is 1 GB); rerun when 60 GiB were free. Gap not filed: none new beyond (3), which this task closes.
- Open: none filed. Note for the reviewer: `fixtures/golden/tsir/**` carries no `hoisted` key (the corpus has no `function` declaration), so the golden-side evidence of the front's `hoisted` is the test, not a golden; `sample.tsir.json` states `hoisted: true`.
- Next: reviewer: rebase, re-run the generators (goldens, corpus, digest) per R4, the full run once, then merge under the lock. T-OUT-19/20/21 can follow. The `@ts-ignore` fixtures are the only way to reach a read-before-declaration through the type-valid door.

### 2026-10-11T08:20Z · rev-out16 · review → done
- Verdict: approved, merged. No defects found; no gap filed. Diff read against Deliverables, Out of scope and Pitfalls; no tracker file on the branch.
- Own probes (Node fresh process vs translator, plus real Lean for the accepted numeric constants): hoisted function reading a constant declared between (refused, Node ReferenceError); self-reference through a hoisted function (refused); a hoisted function passed as an argument to a higher-order function (emitted, Lean value equals Node's); the same with an arrow const below (refused); a hoisted function with an eager library callback reaching a later constant (refused); constants read by hoisted functions from above (emitted, Lean equals Node's, several chained); a parameter and a local `const` shadowing a later constant's name (emitted, Lean equals Node's); a function value read then called (emitted); a hoisted function in another module reading that module's constant (emitted); overloaded declarations, an anonymous `export default function` and `for` loops stay refused by the front end or T-OUT-15 (unchanged behaviour, no wrong value). Conservative only: a dead branch `n > 5 ? L : n` reaching a later constant stays refused (T-OUT-15 coarseness, not a soundness issue). Probe files removed.
- Mutations (own, beyond the implementer's 22): 18 run. KILLED 15: deadZoneBlocker walked-guard dropped; `hoisted` schema literal widened to Boolean; front sets `hoisted` only when exported; evaluationBlocker hoisted test inverted; lambda walk flipped; call callee not walked deep; literal-conditional branch flipped; accepted-version order swapped; libCall 0.4 branch dropped; evaluationBlocker module guard dropped; deadZoneBlocker module guard dropped; constant branch of the rule disabled; same-statement tie-break dropped; validateHoisted skips 0.4; constants not walked. SURVIVED 3, all equivalent by construction: `>` to `>=` on span.start (a function cannot start where a constant does), `seen` guard in evaluationBlocker (a recursive function returns before it is queued), `span.end` instead of `span.start` (same order for non-nested declarations).
- Control: `funs.ts` from main with the new test: 11 of 25 fail (non-Lean rows); restored.
- Rebase onto main 7831932d (only plan commits since the base): CCR-EL-230 unique (232 registered, 232 cited); goldens, corpus, grids, tokens, loop examples `--check` all exit 0; `pnpm ts-lean verify --gate` digest regenerated with no diff. Full `pnpm check`: `run-check: all steps passed`, Tests 3 failed | 10090 passed, exactly 3 KNOWN-FAILURE evaluate-decision lines, no load-only timeout; load 30 to 39. (A first run failed on `check-source-maps` because I had deleted the tracked `.reports/` files with an `rm -rf`; restored from git, tree clean, rerun green.) DRT `pr` PASS 16603 cases, then `nightly` PASS 1000070 cases, run last.
- Second rebase (main moved to 38fb799a: T-RUN-09 CCR-EL-234, T-FLOW-22 CCR-EL-237, T-BLT-23): `spec/README.md` conflicted; both history rows kept, this task's row is revision 1.238 (was 1.236); specs 005 rev 1.21 and 008 rev 1.45 unchanged; `check-ccr` 234 registered, 234 cited (CCR-EL-230 unique). Generators `--check` (five) exit 0, digest regenerated with no diff. Full `pnpm check` rerun on this tree: `run-check: all steps passed`, Tests 3 failed | 10221 passed, exactly the 3 KNOWN-FAILURE lines, no load-only timeout; DRT `pr` PASS 16603, `nightly` PASS 1000070 (last).
