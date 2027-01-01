---
id: T-P6-346
title: "A literal whose tag a conditional spread decides after a property that may fail (`{ n: f(m), ...(x ? { k: \"a\" } : { k: \"b\" }) }`) is refused TSL-E214"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T20:40Z
size: M
priority: normal
depends_on: [T-P6-287, T-P6-360, T-P6-361, T-P6-362]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts"
  - "packages/translate/test/tag-decided-in-order.test.ts"
  - "packages/translate/test/fixtures/tag-decided-in-order/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-799.md"
  - "packages/tsir/src/union-merge.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/test/support/answers-as-node.ts"
  - "scripts/check-fixture-provenance.mjs"
  - "scripts/check-steps/12-fixture-provenance.mjs"
  - "scripts/fixtures-without-provenance.json"
  - "scripts/lib/gate-rules.mjs"
  - "tests/check-fixture-provenance.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "fixtures/README.md"
  - "packages/front/test/literal-at-a-union.test.ts"
  - "packages/translate/test/literal-at-a-union.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-union/**"
  - "spec/process/definitions-of-done.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-799                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-346 — a tag decided after a property that may fail

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf190-impl-T-P6-287`, from its own limit. Loud: a located refusal.

## Goal
An object literal at a tagged union is translated whatever its properties do before the conditional spread that gives its tag.

## Why
```ts
type V = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
export const v = (m: number, x: boolean): V => ({ n: positive(m), ...(x ? { k: "a" } : { k: "b" }) })
```
T-P6-287 lowers such a literal as `x ? { n, k: "a" } : { n, k: "b" }`, which evaluates the test first. That is JavaScript only when nobody can tell (`isPureSource`), so a property before the conditional that may fail or throw is refused. TSIR has no binding inside an expression, and `spreadMerge` has one record as its type.

## Read first
- `splitLiteral` and `tagConditional` in `packages/front/src/lower/expr.ts`; `emitSpreadMerge` in `packages/translate/src/expr.ts`, which already splits the rest of a literal at each conditional with the bindings in the order of JavaScript; the `spreadMerge` case of `packages/translate/src/model-run.ts`

## Instructions
1. Red first: the `mayFail…` functions of `packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts`, with two properties that throw different errors, and a test that throws.
2. Let a `spreadMerge` be typed by a tagged union: each path through its conditionals builds the variant its tag names. List every reader of the node's type first (exactness, flows, the reference run) and amend `touches`. Then `splitLiteral` has no more reason to exist: delete it with its purity condition.
3. T-P6-274 changes the same function: order the two.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tag-decided-in-order.test.ts packages/front/test/conditional-spread-of-literals.test.ts` → exit 0, red before the change, with Node-vs-Lean rows for the value and for which error is thrown
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361, T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/expr/spread-merge.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/spread-merge.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/spread-merge.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T20:40Z · obj-O5 · claimed
- One stack with T-P6-347, branch `tsl/T-P6-346` on T-P6-338 and T-P6-790, by order of the coordinator. Neither of the two serves this task: the literal needs a merge whose type is the union.
- `literalAtUnion` stays for literals of plain sources: it writes only the conditional that gives the tag twice, and `many-conditional-spreads` has such a literal with 256 ways. The merge takes what it leaves.
- `exact.ts` is shared with T-P6-786 and `object.ts` with T-P6-330. Their changes are in other functions; the second to land merges.

### 2026-12-31T21:04Z · obj-O5 · touches: where the ways of a merge are read, and the check of the provenance files
- The ways of a merge at a union are read in one place, `packages/tsir/src/union-merge.ts`, by the front end, the translator and the model.
- By the coordinator's word a quick check comes with this slice: every new fixture folder has its file in `fixtures/provenance/`, and the sources that such a file names are there. The folders that are older stand in one list, which only gets shorter.

### 2026-12-31T23:01Z · obj-O5 · touches: the seven refused literals of T-P6-462 that this task admits
- `literal-at-a-union/refused.ts` held seven literals with a call in a source. The front end takes them now, so they move to `input.ts`, where the test compares them with Node.
