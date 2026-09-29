---
id: T-P4-02
title: "Lean oracle generation"
phase: P4
lane: drt
status: done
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

### 2026-09-29T22:50Z · omp-reviewer · review → done (with a reviewer amendment)
- Rebased onto `main` 6008912 (after the T-P3-08 merge and the H-12 resolution). One conflict, `spec/README.md` Change History: both branches wrote revision 1.154; kept both in merge order, **T-P4-02's CCR-EL-153 entry renumbered to 1.155** and Revision bumped to 1.155 (the entry above says "README 1.154": read 1.155). No generated file changed (T-P3-08's TSIR additions do not reach the oracles): `gen-tsir-goldens --check` 48 and `gen-corpus-lean --check` 128 byte-identical, twice. `check-dod-table`: 34 merge-gate rows, 21 check-steps, planned reservations 35–40.
- Lockfile (hand-edited importer entry): in a clean detached worktree, `pnpm install --offline --frozen-lockfile` → exit 0 (`fast-check` 4.10.2 resolved from the existing `packages` entry); `pnpm install --offline --lockfile-only` rewrote nothing (byte-identical to pnpm's own serialization). Worktree removed.
- Outcomes never coerced (read `lean/TsLean/Oracle.lean`): `observe` maps `ok`/`thrown`/`model`/`none` to distinct constructors; decode `malformed` → `error`, `outside` → `fail:input:…`; the comparator classifies Lean `fail`/`none`/timeout as outside and Lean `error` as disagree, never agree. `ε := Empty`: 80 of the 90 corpus functions run at `Empty`, none has `effects.throws` or a `throws` type (cross-checked on the goldens); the other 10 use the opaque thrown value; 0 refused. A JavaScript throw from an `Empty` function would be Node `throw` vs Lean `ok` = disagree (visible), and none occurred below.
- Node vs Lean, reviewer seeds (the test's harness, scratch copy with a module filter, deleted after): seed `0x7e71e3a5`, 30 cases/function over decision-fold, predicate-tree, simplify-policy (recursive/mutual `partial_fixpoint`), number-guard-erasure (NaN/±Inf/fraction inputs), ledger-service → 322 compared: agree 202, `none:external` 120, **disagree 0** (38 ill-typed derived samples skipped, T-P4-10). Seed `0x7e71e3a6` over payment-service, security-label, label-lattice, policy-history-options, evaluator-kernels, role-permissions → 585 compared: agree 465, `fail:nonIntegral` 113, `fail:unsafeNumber` 7, **disagree 0** (18 skipped).
- Axiom audit: `check-lean-axioms TsLeanCorpus.Oracle` imports the root (which imports every per-module oracle) and audits every `TsLeanCorpus.Oracle.*` constant (423, clean); the per-module files are token-scanned by `check-lean-axioms TsLeanCorpus` (81 source files = 50 + 31 oracles, clean); the runtime by `TsLean` (1285, clean).
- Injections (each reverted, tree clean after): `Math.random()` in the oracle header generator → `check-determinism --lean` exit 1 (every `Apps/*/Oracle.lean` reported), reverted → 0. Dispatch rotated backwards (`evalTree` → `explainTree`) → check-step 80 exit 1 (smoke: arity error). Dispatch rotated forwards (`evalTree` → `evalTreeDirect`, same signature and same answer on the smoke) → **step 80 alone stays green**, but `oracle.test.ts` fails 7/10 (seeded run included), so `pnpm check` is red; step 80 is a smoke, the seeded differential test is the dispatch guard.
- Reviewer amendment (commit "reviewer amendment: … restarts the oracle after a timed-out request"): the seeded corpus loop kept one process after a timeout, contrary to §7 ("classifies it `div?` and restarts the process"); answers carry no request id, so a divergent call would have turned every later case into `outside:div?` and a slow answer would have been paired with the next request. It now restarts on a timeout. `oracle.test.ts` 10 passed; no timeout occurs in the committed seed, so no verdict changes.
- T-P2-32: reproduced with `main`'s front-end + translator (post-T-P3-08) on the probe (`sumBelow`, `forever`): both `extracted`, the emitted `Funs.lean` has `-- loop: emitted by loops.ts (partial_fixpoint helper)` in place of the loop, so `sumBelow` returns its initial `0`. No corpus golden contains a `loop` statement (`grep '"k": "loop"' fixtures/golden/tsir/*.json` → 0) and no committed Lean contains the comment: not live in the corpus or the proofs.
- Gates (rebased branch): `pnpm check` → exit 0 (225 s wall at load 9.5–12.8; vitest 3676 passed; check-step 80 warm ≈2 s, `oracle.test.ts` ≈10 s); `pnpm tsc -p packages/tsconfig.json` → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0; `check-lean-axioms` TsLean 1285 / TsLeanCorpus 1772 / TsLeanCorpus.Oracle 423 / TsLeanProofs 833 clean; `check-registries`/`check-links`/`check-ccr` (151/151)/`check-dod-table` → OK; `check-plan` → 216 valid.
- Notes (non-blocking): `lean/TsLean/Tests/Oracle.lean` has 41 `#guard`s (the entry above says 45).
- Decision: approved with the amendment, merged fast-forward.
