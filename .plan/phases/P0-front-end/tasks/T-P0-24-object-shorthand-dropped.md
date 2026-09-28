---
id: T-P0-24
title: "Front-end: object-literal shorthand properties and silently unlowered exports"
phase: P0
lane: front
status: done
owner: omp-front-p0-24
claimed_at: 2026-09-28T19:09Z
size: S
priority: critical-path
depends_on: [T-P0-14]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/expr.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".plan/reports/P2-corpus-frontier.md"
kpis: [TSL-S5, TSL-S1]
adrs: [ADR-EL-005]
evidence: []
---

# T-P0-24 — Front-end: object-literal shorthand properties and silently unlowered exports

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md)
> **Unblocks:** corpus modules `label-lattice`, `ledger-service`, `payment-service`, `policy-field-options`, `policy-history-options`, `policy-relationship-signature` (the residual failures of `lake build TsLeanCorpus` after T-P2-09-F1/F2/F3).

## Goal

1. `lowerObjectLiteral` lowers **shorthand property assignments** (`{ level, compartments }`, SyntaxKind 304). Today `property.kind !== 303` skips them without a diagnostic, so `return { level, compartments: … }` becomes an `object` with only `compartments`: the record is missing a required field and the translated program is not the source program.
2. An exported expression-bodied arrow whose body is a conditional over object literals is either lowered or **refused with a TSL diagnostic**. `apps/void-and-return-record.ts#fieldsKey` (`(fields) => (fields === undefined ? {} : { fields })`) is absent from its golden (`functions: []`, `diagnostics: undefined`) while three other modules call it (`v:apps/void-and-return-record.ts#fieldsKey`), i.e. a silent drop that turns into an unknown identifier in Lean.

## Why

Found by T-P2-09-F3/F2 while sweeping the corpus build: `Fields missing: level` (label-lattice), `Fields missing: account` (ledger-service), `Fields missing: paymentId, receipt` (payment-service) and `Unknown identifier …VoidAndReturnRecord.fieldsKey` (three modules). Silent omission is the worst failure mode of the front-end (KPI TSL-S1: refuse, never guess).

## Read first

- `packages/front/src/lower/expr.ts` `lowerObjectLiteral` (the `303` check) and `propertyNameText`
- `packages/front/src/lower/module.ts` (how exported `const f = (…) => expr` are collected)
- `fixtures/apps/{label-lattice,ledger-service,payment-service,void-and-return-record}.ts`

## Deliverables

- shorthand properties lowered as `{ name, value: var }`; a test per shape (`{ a }`, `{ a, b: 1 }`, `{ ...s, a }`);
- the `fieldsKey` shape lowered or refused with a registered code; a test that no exported declaration disappears without a diagnostic;
- goldens and corpus regenerated.

## Acceptance criteria

- [x] `lake build TsLeanCorpus.Apps.LabelLattice` no longer reports `Fields missing` (other classes may remain: see the frontier report)
- [x] every exported function of `fixtures/apps/*.ts` appears in its golden or has a diagnostic — a new check in `packages/front/test`
- [x] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0
- [x] `pnpm check` exits 0

## Out of scope

- Cross-module structural record identity (`label-lattice` → `security-label`): a translator slice (see the frontier report).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T21:45Z · omp-front-p0-24 · in-progress → review
- Did: (1) `lowerObjectLiteral` lowers shorthand properties (`{ a }`, `{ a, b: 1 }`, `{ ...s, a }`, source order kept); every other member form (accessor, method) and a second spread now REFUSE with TSL-E214 instead of being skipped (a second spread used to overwrite the first: silent drop). (2) Reality differs from the task text on `fieldsKey`: it was NOT absent without a diagnostic (the manifest carried TSL-E214 for `{}`: "object literal without a mapped record type"); the real defects were: (a) `{}` has no record type of its own, now taken from the contextual type (declared return type) when the literal fits it; (b) `c ? {} : { f }` typed as a non-discriminated union whose diagnostic was cast into the IR as a `type` (`typeAt` casts `mapType`'s diagnostic): conditionals now use the branches' common / contextual type, `[]` (typed `never[]`) uses its contextual type, an identifier whose narrowed type is unmappable (`T & {}`) keeps its declared type; (c) `declNames` is program-wide and last-writer-wins, so the LOCAL non-exported `fieldsKey` of policy-field-options/history-options/relationship-signature resolved to `void-and-return-record.ts#fieldsKey` (the "three modules call it"): each module's own top-level names now shadow the program-wide map. (3) Safety net `findEmbeddedDiagnostic` (context.ts): a lowered function or constant that still carries a diagnostic-shaped type is refused, never emitted. Evidence it was real: base `buildTails` (ownership-local fixture) had `let out: Array<string|number>` with an embedded TSL-E103 type (fixture changed to `Array<number>`; the shape it pins is unchanged) and the mono fixtures' `pick<T>` had embedded `T & {}` diagnostics (now resolved by the declared-type fallback, tests unchanged). (4) Translator (added to touches, no in-flight overlap): `o?.f` over an optional field emitted `Option.bind (fun ..) o`; Lean core is `Option.bind o f` (this masked the three policy-* modules). Test in translate expr.test.ts.
- Acceptance: `lake build TsLeanCorpus.Apps.LabelLattice` → Build completed, no `Fields missing`; `node scripts/gen-tsir-goldens.mjs --check` → 48 byte-identical (exit 0); `node scripts/gen-corpus-lean.mjs --check` → 49 byte-identical (exit 0); new test `packages/front/test/corpus-accounting.test.ts` (every exported decl of fixtures/apps has an outcome and a diagnostic if refused; no dangling `call` callee; no diagnostic-shaped type in any golden IR) + 3 expr tests (shorthand, refusals) + translator Option.bind test; `npx vitest run packages/front packages/translate` → 306 passed; per-module `lake build TsLeanCorpus.Apps.<M>` over 47 → 47/47 green (was 41 on main per reviewer); `lake build TsLeanCorpus` (root, 65 jobs) → success; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → 49 files, 1622 declarations, clean; `pnpm check` → exit 0 (run in the worktree, includes check-plan 164 valid, gen-corpus-lean --check identical).
- Open: `hasRelationship` and `hasSignature` (policy-relationship-signature) use TWO spreads (`...depthKey(..), ...fieldsKey(..)`) and are now REFUSED (TSL-E214, in the manifest), where they used to be extracted with the first spread silently dropped. Their module is green because they are absent, NOT because they translate. A faithful lowering needs a multi-source `spreadUpdate` (TSIR `bases`, Lean `{ s2, s1 with .. }`) plus a decision on optional-field override across spreads (Option `none` vs absent key): new work, proposed as T-P0-25. 47/47 green is a type-check result: modules with `ext_*` calls stay receiver-less until T-P0-23 (frontier report caveat unchanged); class 6 (cross-module record identity) did not reproduce after the callee-scoping fix (LabelLattice green), F4 may still be needed for other shapes. Step 75 (`lake build TsLeanCorpus`) now passes locally and could be flipped by the reviewer/owner.

### 2026-09-28T23:40Z · omp-reviewer · review → done
- Verdict: APPROVED, with one reviewer fix (below). Reviewed against Deliverables / Out of scope / touches (all diff paths are in `touches` or were added and justified in the implementer entry: `packages/translate/src/expr.ts`, `translate/test/expr.test.ts`).
- Acceptance re-run from the worktree (own `node_modules` / `.lake`): `node scripts/gen-tsir-goldens.mjs --check` twice → 48 byte-identical both times; `node scripts/gen-corpus-lean.mjs --check` twice → 49 byte-identical both times; `npx vitest run packages/front packages/translate packages/tsir` → 343 passed (37 files); `check-registries` 5 OK, `check-links` 176 OK, `check-ccr` 138/138 OK; `lake build TsLeanCorpus` → Build completed (65 jobs); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → 49 files, 1622 declarations, clean; per-module `lake build TsLeanCorpus.Apps.<M>` over all 47 → 47 / 47 green; `pnpm check` on the rebased tip → exit 0 (run twice: the first run failed the `70-front-hygiene` gate on a comment of mine naming a corpus function, fixed by rewording, gate untouched).
- Finding (a), fixture change `ownership-local` `Array<string | number>` → `Array<number>`: LEGITIMATE, not a regression. Base `buildTails` had a local whose declared type is not mappable (E103, untagged union); `typeAt` casts `mapType`'s diagnostic to a type, so the diagnostic-shaped object rode INTO the IR as a `type` and the function was reported extracted. The new net (`findEmbeddedDiagnostic` in `lowerFunctionLikeBound` / `lowerModuleConst`) refuses it, which is the language-subset contract (refuse, never guess). What the fixture pins (index-write ownership on a local array) is unchanged with `Array<number>`. Reviewer added the missing pin that the refusal itself is tested: expr fixture `mixedLocal` (`const out: Array<string | number> = []`) is asserted refused in `corpus-accounting.test.ts`. Golden accounting was measured independently: comparing every function/constant id of the 47 goldens on `main` vs the branch, the only differences are gains (`initialPaymentState`, the local `fieldsKey` x2, `depthKey`/`fieldsKey`, `void-and-return-record#fieldsKey`) and ONE loss, `policy-relationship-signature#hasRelationship` (the two-spread refusal, see (b)); `hasSignature` was already refused on `main` and now carries the two-spread TSL-E214 instead. No other declaration disappeared.
- Accounting test: not vacuous. It scans `fixtures/apps/*.ts` by regexp (`export (async )?(const|function)`), asserts > 50 exported declarations, and per declaration fails when there is no outcome (vanished), when a `refused` outcome has no code or a code absent from the program diagnostics, or when an `extracted` one is absent from its module; it also fails on any `call` callee without a lowered target and on any diagnostic-shaped object inside a function/constant. Limits: outcome status values other than extracted/refused are not asserted, and non-`export const|function` forms are outside its regexp (none in `fixtures/apps`).
- Reviewer fix (real silent-meaning bug in the touched function, pre-existing but newly reachable through shorthand): `({ a, ...s })` lowered to `spreadUpdate{ base: s, fields: [a] }` i.e. `{ s with a := a }`, but in JS the LATER spread overrides `a`. `lowerObjectLiteral` now refuses (TSL-E214) a property that precedes a spread whose record type may carry that key (unknown type: refused); a spread of a known record with disjoint keys keeps the corpus shape `{ _tag, role, ...optionsOf(x) }`, so no golden changed. Tests: `propBeforeSpread` refused (`corpus-accounting.test.ts`).
- Finding (b): `hasRelationship` / `hasSignature` are refused (TSL-E214, in the manifest) and the frontier report says so plainly ("the module is green without them", "green is still a type-check result"). policy-relationship-signature must not be counted as translated or proved. Follow-up T-P0-25 created on `main` (multi-source spreadUpdate and optional-field override semantics across spreads), `depends_on: [T-P0-24, T-P0-23]`.
- Minor, not blocking: the E214 manifest for `policy-relationship-signature` and the two E208 rows of the schema-widening fixtures appear twice per span (the same refusal is recorded once per lowering pass); harmless for accounting, noted for the next front-end cleanup.
- Open: F4 (class 6, cross-module record identity) did not reproduce after callee scoping; its task file is updated on `main` (what remains: step 75 flip, whole-library axiom gate). Frontier-report "Order of work" paragraph is stale after this merge (updated by the reviewer on `main`).
