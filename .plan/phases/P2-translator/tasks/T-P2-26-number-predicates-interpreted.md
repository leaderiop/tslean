---
id: T-P2-26
title: "Interpret Number.isInteger/isFinite/isNaN through the library instead of opaque externals, and drop the NumberGuardErasure hypotheses"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-11l, T-P2-22]
human_gate: null
touches:
  - "packages/front/src/registry/es.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/NumberGuardErasure.lean"
  - ".plan/reports/P2-proof-port/T-P2-26.md"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-011]
evidence: []
ccr: null
---

# T-P2-26 — `Number.is*` are library functions, not externals

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11l](T-P2-11l-proof-port-l.md), [T-P2-22](T-P2-22-rebase-proofs-array-facade.md) (the same treatment for array callbacks)

## Goal

`lean/TsLean/Num.lean` defines `JsNum.isInteger`, `isFinite`, `isNaN` (ECMA-262 §21.1.2.2/.4/.10), but `packages/front/src/registry/es.ts` registers `Number.isInteger/isNaN/...` as `opaque`, so the corpus calls `ext_es_NumberConstructor_isInteger_0da01d74` (and `isFinite`, `isNaN`) and every proof about `number-guard-erasure` carries the named hypotheses `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` (T-P2-11l, `proof/TsLeanProofs/NumberGuardErasure.lean`). Register the three (and `isSafeInteger` if a corpus site uses it) as interpreted library calls onto the `JsNum` predicates, regenerate the corpus, and delete the three hypotheses from the proofs (each theorem loses `hs : Specs`, exactly as T-P2-22 did for the array specs).

## Acceptance criteria

- [ ] `Number.isInteger/isFinite/isNaN` no longer produce `ext_es_NumberConstructor_*` in `lean/TsLeanCorpus/Apps/NumberGuardErasure.lean`; `External.lean` loses those constants when no other module uses them
- [ ] every T-P2-11l theorem is re-proved with no external hypothesis (`Specs`, `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` deleted)
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
