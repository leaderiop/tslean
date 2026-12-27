---
id: T-P6-286
title: "`v?.k` and `v?.[k]` of an `unknown` value that a test leaves an object or a nil is a model failure where Node reads `undefined`"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-213, T-P13-03, T-P6-360, T-P6-361, T-P6-362]
human_gate: null
touches:
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/translate/src/expr/optional-chain.ts"
  - "packages/translate/src/expr/index-read.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/test/absent-unknown-receiver.test.ts"
  - "packages/translate/test/fixtures/absent-unknown-receiver/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-286 — an absent `unknown` receiver

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf184-impl-T-P6-213, from its probes. Sound: a model failure, never a wrong value.

## Goal
A property read through `?.` of an `unknown` value is `undefined` where the value is a nil.

## Why
```ts
type D = Record<string, unknown>
function isMaybe(v: unknown): v is D | undefined { return v === undefined || (typeof v === "object" && v !== null && !Array.isArray(v)) }
export function read(v: unknown): unknown { return isMaybe(v) ? v?.q : 0 }
```
`read(undefined)` is `undefined` in Node and a model failure in Lean (`TsLean.Unknown.getProp` of a value with no own properties). For a receiver with an option type the chain is known from that type (`emitIndex`, `chainOption`). The type of an `unknown` value says nothing, and the TSIR node `index` does not record that the read is a link of an optional chain, as `field` does (`optionalChain`). `v.q` of a nil throws a `TypeError` in Node (a false predicate gets there), so the translator cannot answer `undefined` for every nil.

## Read first
- `packages/tsir/src/schema.ts`: `field` (`optionalChain`) and `index`
- `packages/front/src/lower/expr.ts`: `lowerCarrierProperty`, `lowerElementAccess` (T-P6-213)
- `packages/translate/src/expr.ts`: `emitIndex`, its `unknown` arm

## Instructions
1. Red first, Node against Lean: a name, a literal key and a computed one; `undefined`, `null`, an object with and without the key; a key that throws, which is not evaluated for a nil; a second link (`v?.a.b`, `v?.a?.b`); `v.q` of a nil under a false predicate, which stays a model failure.
2. Record the link on the node. A TSIR form change follows D-19 §5.1 (iii): find each consumer of `index` with `grep -rln '"index"' packages/*/src` and narrow `touches` at the claim. If another representation needs no schema change and keeps the single evaluation of the receiver, say why it is cleaner.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/absent-unknown-receiver.test.ts` → exit 0, red before the fix, each row judged against Node in real Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A key the object does not have (T-P6-213).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361, T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/expr/field.ts`, `model-run/expr/index-read.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/optional-chain.ts`, `expr/index-read.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/field.ts`, `expr/index-read.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
