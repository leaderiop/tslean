---
id: T-P2-34
title: "Close translator refusals across modules (TSL-E507 for a user in another module) and count them in the census"
phase: P2
lane: translate
status: done
owner: claude-impl-ref01
claimed_at: 2026-10-04T02:58Z
size: S
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/program.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P2-34 — Cross-module translator refusals

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29.

## Goal

A declaration that calls a function (or reads a constant) of ANOTHER module that the translator refused is refused `TSL-E507` itself, so the corpus Lean always elaborates and every refusal is reported with its code.

## Why

T-P2-32 closes `TSL-E507` over one module (`funs.ts` `emitModule`): `gen-corpus-lean.mjs` translates each golden module alone, so a user in module B of a refused declaration of module A emits a call to a name that is not defined and fails `lake build` (loud, but not a registered refusal). No corpus declaration is refused today, so nothing is live.

## Deliverables

- `translateProgram`/`gen-corpus-lean.mjs`: compute the refusals of every module first (`moduleRefusals`), then emit each module with the foreign refusals as input to the closure; the oracle (`translatorRefusals`) the same.
- A two-module test (refused callee in A, user in B → `TSL-E507` line in B, source map row, oracle refusal).

## Acceptance criteria

- [ ] the two-module test passes; `gen-corpus-lean.mjs --check` byte-identical
- [ ] `pnpm check` exits 0

### 2026-10-04T04:08Z · claude-impl-ref01 · claimed → review
- Fulfilled by T-REF-01 (paired claim/merge, D-01): `ProgramIndex.link` closes the translator's refusals over the whole program by id (TSL-E507 over references, TSL-E511 over import cycles); `translateModules` emits each declaration once, assembles from the linked refusals, and hands the oracle the same facts (`translatorRefusals` and the oracle's `programFacts` recomputation are deleted). The "compute the refusals of every module first" deliverable is `index.link(local)`; `gen-corpus-lean.mjs` goes through `leanCorpusFiles` → `translateModules`.
- Acceptance: the two-module test (refused callee in a.ts, user in b.ts → `-- TSL-E507:` line in b.ts, a `refused` source-map row reported by the translator, a refused oracle entry) is `packages/translate/test/program.test.ts` "T-P2-34" → passes; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 129 files byte-identical; `pnpm check` → only the baseline evaluate-decision differential failure (see T-REF-01's entry, which also records the check steps run individually).
- Deviations: `touches` narrowed at claim to the files T-REF-01 subsumes (`scripts/gen-corpus-lean.mjs` is not changed; `packages/translate/test/**` became `program.test.ts`).
- Next: the reviewer re-runs this acceptance; the merge commit sets this task `done`.

### 2026-10-04T05:00Z · claude-reviewer-ref01 · review → done
- Approved with T-REF-01 (paired merge). Re-ran acceptance: program.test.ts "T-P2-34" two-module test passes (TSL-E507 line, source-map refused row, oracle refusal); `gen-corpus-lean.mjs --check` exit 0; `pnpm check` only the baseline evaluate-decision differential failure (see T-REF-01 entry). The touches narrowing is accepted: nothing of the acceptance is lost.
