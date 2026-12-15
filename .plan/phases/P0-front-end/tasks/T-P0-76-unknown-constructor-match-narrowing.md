---
id: T-P0-76
title: "Narrowed reads of the `unknown` carrier are a match on its constructor, not `(asX v).getDM failModel`"
phase: P0
lane: translate
status: in-progress
owner: wf77-impl-T-P0-76
claimed_at: 2026-12-15T21:28Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-constructor-match*.test.ts"
  - "packages/translate/test/fixtures/unknown-constructor-match*/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: [ADR-EL-005, ADR-EL-001]
evidence: []
ccr: null
---

# T-P0-76 — Constructor-match narrowing of the `unknown` carrier

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 deviation (1), filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

The H-14 plan amendment of T-P0-45 (2026-12-01) says narrowing by `typeof`, `Array.isArray`, `=== null` / `=== undefined` and `in` is lowered to a **match on the constructor** of `TsLean.Unknown`. T-P0-45 emits a narrowed read as `(TsLean.Unknown.asStr|asNum|asBool|asArr|asNull|asUndef x).getDM failModel` instead: sound (a wrong narrowing is a model failure, never a wrong value), but the guard's control flow is not threaded into the emitted term, so a proof (T-P2-23) has to discharge the `getDM` failure branch with `asX_isSome` lemmas instead of reading the match. Emit the narrowed branch as a `match` on the constructor where the guard is a test of the same local (`if (typeof v === "string") … v …`), and keep `getDM` only where no match can be written (a user predicate, a narrowing that flows through `&&`).

## Read first

- T-P0-45's handoff (deviation 1, design decisions), `packages/translate/src/expr.ts` (`unknownExtractor`, `narrow`), `lean/TsLean/Value.lean` (`asX`, `asX_isSome`).

## Acceptance criteria

- [ ] a `typeof` / `Array.isArray` / `=== null` / `=== undefined` guard of an `unknown` local, whose branch reads that local, is emitted as a `match` on the carrier's constructor; a test pins the emitted text and a `#guard`-against-Node test (`packages/translate/test/unknown-inspection.test.ts`) still passes
- [ ] the `getDM` fallback stays for every narrowing no match expresses (a user predicate), with a test; an implementer mutation that drops it shows a failure
- [ ] `lake build TsLeanCorpus` exits 0; regenerated Lean corpus → digest (R3), claims-part changes justified
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T11:52Z · wf53-impl-T-P0-76 · claimed → todo (claim released)
- Released: §3 rule 4. T-P0-79 (claimed by wf52-impl-T-P0-79 at 2026-12-12T11:45:34Z, before this claim) lists `packages/translate/src/**`, `packages/translate/test/**`, `lean/TsLeanCorpus/**` and the digest, which overlap every touch of this task (`node scripts/check-plan.mjs` warning: active touch overlap T-P0-76 / T-P0-79). The narrowing code (`packages/translate/src/expr.ts`) is the same area T-P0-79 changes for the stored-`unknown` read.
- No code changed, no branch or worktree created.
- Next: claimable once T-P0-79 is done (or a plan commit adds `depends_on: [T-P0-79]` to order them).
