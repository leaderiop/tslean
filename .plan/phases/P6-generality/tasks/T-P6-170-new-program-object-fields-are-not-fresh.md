---
id: T-P6-170
title: "A write through a field of a new program object changes a constant the model keeps"
phase: P6
lane: front
status: dropped
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-TRK-58]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/translate/test/fresh-object-fields.test.ts"
  - "packages/translate/test/fixtures/fresh-object-fields/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-170 — what a new program object holds is not fresh

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-impl-T-TRK-58`, found while deriving `CONTAINER_READS` from the catalogue.

## Goal
The module-state scan never takes the value of a field of `new C()`, with `C` a class of the program, for an object the code allocated.

## Why
A wrong value, not a refusal. On `main` `c9fe65706`:

```ts
const F: { A: number } = { A: 1 }
class K { x = F }
{ const k = new K(); k["x"].A = 90 }
export const f = (n: number): number => F.A + n
```

`F` and `f` are extracted; Node answers 90 for `f(0)`, the model reads the initializer, 1. Written `k.x.A = 90`, the same program is refused (`TSL-E244`).

`freshContents` takes `k["x"]` for an element of a container whose elements the code allocated, because `freshContainer` accepts every `new C()` without arguments that `newAllocates`. That holds for `new Map()`, which is empty. A program class fills its fields itself, here with module state.

T-TRK-58 closed the neighbouring case, a program class whose own `get()` was taken for the built-in one.

## Read first
- `freshOwned`, `freshContents`, `containerUse`, `freshContainer`, `newAllocates` in `packages/front/src/lower/module-init.ts`

## Instructions
1. Record the witness above red: extracted, Node 90.
2. A `new C()` is a fresh container only for a built-in constructor (`builtinAllocator`). `newAllocates` itself stays as it is for `freshOwned`: a write to a field of the new object is still a write to a fresh object.
3. Probe the object literal the same way: a shorthand, a spread and an accessor are already no fresh contents.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/fresh-object-fields.test.ts packages/translate/test/module-statements.test.ts packages/translate/test/container-reads.test.ts` → exit 0; the witness is refused, `k.x = {…}` on a new object stays accepted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The names of the members the scan knows (T-TRK-58).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:45Z · wf157-impl-T-TRK-58 · todo → dropped (delivered by T-TRK-58)
- T-TRK-58 carries this rule itself (its review, finding F1): the catalogue-derived `CONTAINER_READS` would have made more programs of this class accepted, so the rule could not wait for a later task. `freshContainer` takes `new C()` for an empty container only when `C` is a built-in constructor; `newAllocates` is unchanged for `freshOwned`.
- The witness above is refused (`witnessRead` in `packages/translate/test/container-reads.test.ts`), `k.x = {…}` on a new object stays accepted (`replacedRead`), and the mutant back to `newAllocates` is killed. The other rows are in the T-TRK-58 handoff.
- Dependents: T-P6-174 now waits for T-TRK-58, and T-P6-EXIT waits for T-P6-174 in place of this task.
