---
id: T-BLT-18
title: "A corpus module that builds a `pkg:` libCall expression, so `form: null` over `pkg:` is covered by a golden"
phase: BLT
lane: evidence
status: done
owner: T-BLT-18-impl
claimed_at: 2026-10-05T21:37Z
size: S
priority: normal
depends_on: [T-BLT-06, T-BLT-07]
human_gate: null
touches:
  - "fixtures/README.md"
  - "packages/front/test/effect-adapter-golden.test.ts"
  - "packages/tsir/test/fixtures/effect-adapter/**"
  - "packages/tsir/test/form-migration.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.6]
fulfils: []
relates: [T-BLT-06, T-BLT-07, T-BLT-08]
---

# T-BLT-18 — A corpus module that builds a `pkg:` libCall

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-06 implementer's deviation 8 and the T-BLT-06 review. T-BLT-06 is `done`.

## Goal
At least one committed golden TSIR module contains a `libCall` expression whose model is a `pkg:` adapter model (`pkg:effect/...`), so the `form: null` rule over `pkg:` calls is proved over real extracted output, not only by `schema.test.ts`, `version.test.ts` and the adapter tests.

## Why
`fixtures/golden/tsir/**` carries `pkg:effect/Effect#Effect` only as a `lib` TYPE node (`apps__class-service-port`, `apps__payment-port`, `apps__signature-history`), never as a `libCall` expression. `packages/tsir/test/form-migration.test.ts` case (b) asserts `form: null` "for any `pkg:` call" over the corpus and so asserts nothing about one. The T-BLT-06 reviewer's mutations M10 and M11 (adapter drops `form: null`) were killed only by the adapter-effect tests, not by any golden.

## Findings addressed
- C03.6 (part): the recorded `form` is proved for the `null` case over the corpus.

## Decision
- D-03 §6 / D-10 §5: ES calls carry a `FormId`, `pkg:` calls carry `null`. Not re-decided here.

## Read first
- `packages/tsir/test/form-migration.test.ts` case (b), and the T-BLT-06 handoff (deviation 8).
- `packages/front/src/adapters/effect.ts` and `packages/front/src/lower/gen.ts` (the five `form: null` sites), and `packages/front/test/fixtures/effect-adapter/**` (the smallest inputs that lower to a `pkg:` libCall).
- `fixtures/README.md` provenance rows (append-only) and the documented-refusal convention of `gen-tsir-goldens.mjs`.

## Deliverables
- One new module under `fixtures/apps/` (or an existing small one extended, whichever moves the fewest committed artifacts) whose body calls an Effect function the adapter lowers to a `pkg:` `libCall`. A `fixtures/README.md` provenance row for it (append-only; do not insert above the fixture-deviation row unless T-TRK-19 has landed, because the corpus report currently cites that row by line number).
- If the translator refuses a `pkg:` call (TSL-E500, ADR-EL-016), the module is a DOCUMENTED refusal in the goldens' manifest; state the new register row and prove the claims part of the digest (`verdict`, `steps`, `summary`, `register`, `theorems`) moves only by that row. If a cheaper route exists (a generator-produced golden outside the verified corpus), take it and justify it in the handoff; never hand-write a golden.
- `form-migration.test.ts` case (b) asserts that the corpus contains at least one `pkg:` libCall (non-vacuous) and that every one has `form === null`; a control mutates one to a string and expects refusal.
- Regenerated, in D-11 order, by generators only: `gen-tsir-goldens.mjs`, `gen-corpus-lean.mjs`, then `ts-lean verify --gate ... --digest`.

## Instructions
1. Pick the smallest input that lowers to a `pkg:` libCall (see Read first); extract it with `ts-lean` to see the node.
2. Add the module and the provenance row; regenerate in D-11 order; read every changed line of the diff.
3. Tighten case (b); mutate: make the front write `form: undefined` for `pkg:` and confirm the golden test (not only the adapter test) fails.

## Tests replaced (deleted / moved)
- **New at the interface:** `form-migration.test.ts` case (b) over a non-empty `pkg:` set.
- **Deleted:** none. **Kept unchanged:** `schema.test.ts`, `version.test.ts`, adapter-effect tests.

## Acceptance criteria
- [x] (AMENDED, handoff deviation 1: the golden lives under `packages/tsir/test/fixtures/effect-adapter/`, not `fixtures/golden/tsir`) a golden contains a `libCall` with `model` starting `pkg:` and `form: null` — `rg -c '"model": "pkg:' fixtures/golden/tsir` over a `libCall` node (state the exact `jq` used) → at least 1
- [x] case (b) is non-vacuous and mutation-killing — `pnpm vitest run packages/tsir/test/form-migration.test.ts` exit 0
- [x] (nothing to regenerate: corpus untouched, deviation 1) `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check && node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 after regeneration
- [x] (AMENDED, deviation 1) digest NOT regenerated because the corpus did not move; the claims-part diff is empty and `pnpm check` (which checks the digest) exit 0
- [x] `pnpm check` exit 0 (3 KNOWN-FAILURE lines only); `node scripts/check-plan.mjs` exit 0

## Pitfalls
- A new corpus module can move the Lean corpus, the corpus report and its digest; never hand-edit them.
- The corpus report cites the fixture-deviation row of `fixtures/README.md` by line (T-TRK-19 removes that); append below it.

## Out of scope
- Modelling Effect in Lean (ADR-EL-016). The constructor forms (T-BLT-08).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T00:15Z · T-BLT-18-impl · claimed → review
- Did: (1) the goal cannot be met in `fixtures/golden/tsir/**`: `effectComputationUse` (TSL-E400, `packages/front/src/lower/module.ts` 1125-1145, `adapters/effect.ts`) withholds EVERY declaration whose lowered IR holds a `pkg:effect/` libCall, so a module added to `fixtures/apps/` is a TSL-E400 refusal with NO libCall (tried `Effect.succeed(n)` in a function: manifest `refused` row, no libCall in the golden; also tried class static, object method, default param, local const, top-level statement: none leaks past the gate). It is not a translator TSL-E500 refusal as the task assumed. The only way to extract one is the TEST-ONLY `keepEffectComputations`, which `adapter-effect.test.ts` pins as set by no generator, script or CLI. So I committed generator-produced goldens OUTSIDE the verified corpus: `packages/tsir/test/fixtures/effect-adapter/` (`rows`, `services`, `data`, canonical TSIR tsir/0.3 of `packages/front/test/fixtures/effect-adapter/*.ts`; 31 `pkg:` libCalls over succeed, fail, sync, map, flatMap, catchTag, catch, result, option, all, gen, Context#Service, Context#Service.op, every `form: null`). Their generator is the new `packages/front/test/effect-adapter-golden.test.ts` (byte-compares a fresh extraction; `TSL_UPDATE_EFFECT_GOLDENS=1` rewrites; no script touched, so the pin is intact). (2) `form-migration.test.ts`: the old combined test is split; ES over the corpus now REQUIRES a builtin ref; new test asserts >= 30 `pkg:` libCalls, every row/model present, `form` present and `null`, and that the adapter goldens decode; case (b) gains an adapter variant (strip every form, decode as tsir/0.2, derived forms equal the recorded `null`, >= 30 pkg calls); new (e) controls: string form, missing form, undefined form all refuse. (3) `fixtures/README.md` provenance row appended after the tsir-0.2 row (below the fixture-deviation row). (4) touches amended to the files above (the corpus/digest/Lean paths dropped: nothing there moves); `adapter-effect.test.ts` NOT touched (T-PIPE-06 and T-CHK-13 hold it, V8: the first version of this branch did and check-plan refused it).
- Acceptance: `pnpm vitest run packages/tsir/test/form-migration.test.ts packages/front/test/effect-adapter-golden.test.ts` exit 0 (31 tests); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 goldens byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129 files); `gen-loop-examples.mjs --check` exit 0; `gen-lean-grids.mjs --check` exit 0; `gen-lean-tokens.mjs --check` exit 0; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 after rebase onto 203ce6e9 (one pre-rebase run showed 3 errors: 2 were mine, V8 on adapter-effect.test.ts, fixed; the T-CHK-24 vs T-P2-59 V10 error was main's and was gone after main's 2ac9bdc1); full `pnpm check` on the final tree exit 0, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), its vitest run 245 files, 3 failed (those) / 8055 passed, which covers the translate, front, tsir, smt, drt and cli suites. jq for the AC: `jq -s '[.[]|..|objects|select(.k=="libCall" and (.model|startswith("pkg:")))]|length' packages/tsir/test/fixtures/effect-adapter/*.json` = 31, and the same with `and .form==null` = 31.
- Tree: HEAD of branch tsl/T-BLT-18-pkg-libcall-corpus-fixture (see report); base 203ce6e9.
- Baseline-only: yes (3 known failures only).
- Probes: `form: undefined` in the front at effect.ts:716, :806, :837, :913 and lower/gen.ts:82 each: the golden test (effect-adapter-golden) fails 2/2 (byte compare + form null); all 5 killed. Committed golden tampered (`succeed` form -> "Set.has"): 4 form-migration tests fail, killed. Adapter goldens removed (empty set): 5 fail (non-vacuous), killed. Survivors: none.
- Regenerated artifacts: unchanged for goldens/Lean corpus/digest/DRT (claims-part diff empty: no corpus module added). New: the three adapter goldens, produced by the test generator.
- Flakes: none.
- Evidence: commits on the branch.
- Deviations: 1. Goal relocated from `fixtures/golden/tsir` to `packages/tsir/test/fixtures/effect-adapter` and the corpus/digest/Lean regeneration steps are N/A, because the TSL-E400 gate makes a `pkg:` libCall in the verified corpus impossible (above); the task's "documented refusal TSL-E500" premise was wrong (it is TSL-E400, no libCall). The "cheaper route" of the task's own text. 2. The generator is a test (update-mode), not a `scripts/gen-*.mjs`, to keep `keepEffectComputations` out of scripts (pin). 3. Census, DRT pr/nightly were not run: no src, corpus, translator or report input changed.
- Open: when T-P5-03b lifts the TSL-E400 gate the `pkg:` calls can enter the corpus; then these goldens should move or be superseded (note for T-P5-03b). Not filed as a task.
- Next: reviewer re-run `TSL_UPDATE_EFFECT_GOLDENS=1 pnpm vitest run packages/front/test/effect-adapter-golden.test.ts` should leave `git status` clean.

### 2026-10-06T00:50Z · reviewer · review → done
- Verdict: approve. Impossibility confirmed by independent probes on `extractProgram` with default options (no `keepEffectComputations`): `Effect.succeed` in a class static/instance method/getter/field/ctor param, object method/field, array const, default param, nested arrow, local const, top-level statement, `export default`, const type position, Service class, `Layer`/`Option` uses, and spec positions (`//@ requires/ensures`) yield 0 `pkg:` libCalls (TSL-E400 / E121 / E214 / E230 / E401 / E402 / E403, or E262 because the spec wrapper file cannot name `Effect`); the same probe with the test-only option yields 5. Only `pkg:effect/*` libCalls exist (adapters/effect.ts, lower/gen.ts); package members of other adapters are `extCall` (`x:` ids) and ES members need `origin.k === "lib"`.
- Substitute judged to meet the intent: committed generator-produced goldens (byte-identical to a fresh extraction on clean main 203ce6e9), form-migration (b)/(e) non-vacuous. Mutations: `form: undefined` at effect.ts 716/806/837/913 and lower/gen.ts 82 all killed (effect-adapter-golden 2 failures each); golden tampered (form -> "Set.has"; form deleted) killed (5 failures each). Survivors: none.
- Gates on the rebased tree (main unchanged, 203ce6e9): five gen-*.mjs --check exit 0, typecheck:packages 0, check-front-hygiene 0, check-plan 0, `pnpm check` exit 0 with exactly 3 KNOWN-FAILURE (evaluate-decision), 8055 passed.
- Gap: when T-P5-03b lifts the TSL-E400 gate, move/supersede these goldens into the corpus (not filed).
