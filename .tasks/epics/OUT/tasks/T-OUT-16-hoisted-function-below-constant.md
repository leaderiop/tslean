---
id: T-OUT-16
title: "A constant that calls a hoisted `function` declared below it is refused although JavaScript runs it"
phase: OUT
lane: translate
status: in-progress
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
- [ ] The new test passes against real Lean and Node: `pnpm exec vitest run packages/translate/test/constant-initialiser-16.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 12: every hazard row killed (drop the TDZ rule for arrow consts; drop it for constants; drop the transitive reach through a hoisted callee; treat a missing `hoisted` as true; skip the rule for every function; front sets `hoisted` on arrows; front omits it on declarations; decoder accepts `hoisted: false`; decoder accepts it under `tsir/0.4`; version list drops 0.4; goldens not regenerated; spec row missing), plus the usual operator mutations.
- [ ] TSIR goldens regenerated in D-11 order; the diff is only `hoisted: true` on declarations and the manifest version; corpus and digest change justified (expected none in the claims part).
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and the other four `scripts/gen-*.mjs --check` exit 0; DRT `pr` then `nightly` last.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant is evaluated once at module load, in source order: a value Lean holds must be the value Node computes, or the refusal stays.

## Out of scope
- The order of constants and functions (T-OUT-13); the rule of T-OUT-15 for throwers, recursion, `while` loops and externals.
- Hoisting of `var`, class declarations, and function declarations nested in blocks (not hoisted here: only module-level `FunctionDeclaration`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
