---
id: T-P4-02
title: "Lean oracle generation"
phase: P4
lane: drt
status: review
owner: omp-drt-p402
claimed_at: 2026-09-29T19:25:03Z
size: L
priority: critical-path
depends_on: [T-P4-01, T-P2-09]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "lean/TsLeanCorpus/**/Oracle.lean"
  - "lakefile.toml"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/support/node-oracle.d.ts"
  - "packages/translate/test/fixtures/oracle/**"
  - "packages/translate/package.json"
  - "pnpm-lock.yaml"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/check-steps/80-lake-oracle.mjs"
  - "spec/components/009-drt-encoding.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-153
---

# T-P4-02 — Lean oracle generation

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P4-01](T-P4-01-value-encoding.md), [T-P2-09](../../P2-translator/tasks/T-P2-09-corpus-lean.md)
> **Unblocks:** [T-P4-05](T-P4-05-drt-gate.md)

## Goal

For each translated module, the translator emits `Oracle.lean` with a `main` that reads JSON lines `{fn, args}` on stdin and writes `{ok: v} | {throw: v} | {fail: reason}` (plus flushes), and `lakefile.toml` gets an executable target that links all module oracles into one dispatch binary.

## Why

The oracle is the Lean side of every DRT comparison. It must run the **same** definitions the proofs are about (no `implemented_by` substitutes).

## Read first

- `packages/translate` emit entry
- Lake executables (`[[lean_exe]]`)

## Deliverables

- `oracle.ts` (dispatch table + per-type ToTslValue/FromTslValue instances)
- the lake exe target `[[lean_exe]] name = "tsl-oracle"` with an explicit `root` (review minor)
- tests: the oracle answers a hand-written request for a corpus function

## Instructions

1. Divergence (`none`) can't be observed by running, because the process hangs. The DRT runner applies a timeout per call and classifies it `div?` (out-of-model, reported separately).
2. Keep the oracle process alive across requests (don't spawn per case).

## Acceptance criteria

- [x] `~/.elan/bin/lake build tsl-oracle` exits 0
- [x] `echo '{"fn":"…","args":[…]}' | .lake/build/bin/tsl-oracle` prints the expected line
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `partial_fixpoint` definitions compile to executable code. Verify one runs (and a known-divergent one times out) in the test.

## Out of scope

- The comparison (T-P4-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T20:10Z · omp-drt-p402 · in-progress → review
- Did: `packages/translate/src/oracle.ts` generates, per corpus module with a function/constant, `lean/TsLeanCorpus/<Module>/Oracle.lean` (per-DECLARATION tsl-value/0 codecs in one `mutual` block of `partial def`s + one dispatch entry per function/constant keyed by the TSIR decl id `v:<path>#<name>`, running the generated definition itself; `ε`-generic functions run at `ε := Empty`) and the exe root `lean/TsLeanCorpus/Oracle.lean` (`main := TsLean.Oracle.serve`). Hand-written runtime `lean/TsLean/Oracle.lean` (carrier codecs, strict decoding: declared fields only, enum/literal membership, distinct Map/Set keys; `observe` classifies `JsResult` into distinct outcomes `ok`/`throw`/`fail:<ModelError>`/`none:external|divergence`/`error`; long-lived line loop, flush per line) + 45 `#guard`s in `lean/TsLean/Tests/Oracle.lean`. `lakefile.toml`: `[[lean_lib]] TsLeanCorpus.Oracle` (so the axiom audit covers every oracle decl) + `[[lean_exe]] tsl-oracle` (explicit root). Hooked into `scripts/gen-corpus-lean.mjs` (so `--check`, regeneration and the T-P2-14 determinism gate cover the oracle files; its orphan walk is now recursive). Check-step `80-lake-oracle.mjs` (build + `check-lean-axioms TsLeanCorpus.Oracle` + a protocol smoke) = DoD merge-gate 34. Spec: EL-COMP-009 rev 1.1 §7 (protocol, outcomes, codecs, model boundaries), DoD rev 1.97, README 1.154, CCR-EL-153.
- Acceptance: `lake build tsl-oracle` → exit 0 (cold ≈10 s after the corpus is built, warm ≈1 s; binary 104 MB); `printf '{"fn":"v:apps/predicate-tree.ts#evalTree","args":[{"rec":[["tag","compare"],["op","Gte"],["bound",{"int":"3"}],["children",{"arr":[]}]]},{"int":"5"}]}\n' | .lake/build/bin/tsl-oracle` → `{"ok":true}` (check-step 80); `pnpm vitest run packages/translate/test/oracle.test.ts` → 10 passed (≈10 s); `pnpm check` → exit 0 (3m27s, load avg ≈9 from other agents; vitest 3614 tests, 21 check-steps, DoD table 34 rows); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → exit 0; `check-lean-axioms` TsLean/TsLean.Examples/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → all clean; `gen-corpus-lean --check` ×2 → 128 files byte-identical; `check-determinism --lean` (+ self-test, which hit Oracle.lean) → OK; spec `check-registries`/`check-links`/`check-ccr`/`check-dod-table` → OK; `pnpm tsc -p packages/tsconfig.json` → exit 0; `check-plan` → valid; `git diff --stat main...HEAD` inside touches.
- Evidence (Node vs Lean, seed 0x5eed4020, 24 cases per exported corpus function, half T-P4-03 `arbitraryFor`, half a literal-pool generator; 1780 compared cases): agree 1424, outside:fail:nonIntegral 182, outside:fail:unsafeNumber 22, outside:none:external 152 (NumberGuardErasure ×4, FieldPathShape compare*, VisibleFields: the compiled default of an `opaque` external is `none`), **disagree 0**, Lean request errors 0. Recursive `partial_fixpoint` functions (DecisionFold, PredicateTree ×3, RolePermissions ×2, SimplifyPolicy mutual, RulePolicyMutual unions) agree natively. Fixture `packages/translate/test/fixtures/oracle` compiled to a NATIVE exe (throwaway Lake package requiring the repo): thrown record agrees with the T-P4-04 runner's capture; `-0` divisor; `1.5` vs `frac`; NaN paths; `sumTo(1e5)` = 5000050000 in Lean while Node overflows its stack (outside); `spin` (known-divergent partial_fixpoint) times out and the process stays alive.
- Disagreements found: (1) translator bug — TSIR `loop` (while/for(;;)/do-while) is emitted as a comment, `emitLoop` is never called: `sumBelow(4)` Lean 0 vs Node 6, `forever(1)` Lean 1 vs Node timeout → filed **T-P2-32** (critical-path, added to T-P2-EXIT depends_on; the test pins both rows until it lands). (2) T-P4-03 deriver emits `undefined` for a `ref` at its depth bound (95 ill-typed samples; the oracle rejects them as malformed, Node runs them) → filed **T-P4-10** (added to T-P4-05 depends_on); the test type-checks every sample (`inhabits`) and skips/counts those. (3) `throw "lit"` in a `TslValue`-thrower emits ill-typed Lean — already T-P0-36 item 2, not re-filed; removed from the fixture. No corpus golden contains a loop or a thrown literal, so no merged proof is affected.
- Deviations: codecs are named per TSIR declaration, not `ToTslValue`/`FromTslValue` instances (canonical Shapes make one Lean type serve declarations with different field orders); the per-module oracle namespace is `TsLeanCorpus.Oracle.<Path>` (so one lib audit covers all); touches extended (listed in front matter): runtime + tests in lean/TsLean, gen-corpus-lean hook, check-step 80, DoD/spec rows, fixture, a node-builtin stub, and `fast-check` as a devDependency of `@ts-lean/translate` (lockfile importer entry added by hand; `pnpm install --offline --frozen-lockfile` accepts it).
- Open: optional-field absent vs `undefined` and `frac` magnitude are documented comparator equivalences (§7.4) for T-P4-05; `value.ts` `toJson` of a `{k:"str"}` holding a lone surrogate would emit code points, not units (unreached — `encodeString` never builds that form). Overlap note: T-P5-02 (in flight) touches `lean/TsLeanCorpus/**`; oracle files regenerate from `gen-corpus-lean.mjs` on rebase.
- Next: T-P4-05 consumes `oracleTable` (entry types, `throws`, `reachesExternal`) and the §7 protocol.

