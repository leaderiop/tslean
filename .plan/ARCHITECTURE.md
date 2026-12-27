# Target architecture and migration strategy

> **Doc ID:** TSL-PLAN-ARCH · **Version:** 1.0 · **Date:** 2026-09-26 · Full C4 model: [.research/10-c4-model.md](../.research/10-c4-model.md) · Structurizr: [.research/c4/workspace.dsl](../.research/c4/workspace.dsl)

## 1. The pipeline (to-be)

```text
 user TS project (tsconfig)
        │
        ▼
 ┌───────────────────────┐  IPC (msgpack)  ┌──────────────────────┐
 │ @ts-lean/front        │ ──────────────► │ tsgo (typescript@7,  │
 │ loader · origin ·     │ ◄────────────── │ pinned) Program +    │
 │ types · lowering ·    │                 │ Checker              │
 │ effects · trust       │                 └──────────────────────┘
 └──────────┬────────────┘
            │ TSIR v0 JSON  (validated by @ts-lean/tsir; content-hashed)
            ▼
 ┌───────────────────────┐        ┌───────────────────────┐        ┌───────────────────────┐
 │ @ts-lean/translate    │        │ @ts-lean/smt  (PS)    │        │ @ts-lean/drt   (P4)   │
 │ TSIR → Lean text      │        │ TSIR → Z3 queries     │───────►│ arbitraries · TS run  │
 │ Types/Funs/External   │        │ counterexamples,      │ inputs │ · Lean oracle · diff  │
 └──────────┬────────────┘        │ BOUNDED(N)            │        └──────────┬────────────┘
            │ .lean files          └──────────┬────────────┘                   │
            ▼                                 │                                │
 ┌───────────────────────┐                    │                                │
 │ Lean workspace        │  imports  ┌────────┴──────────┐                     │
 │ Generated + External  │ ────────► │ TsLean library     │                     │
 │ + hand-written Proofs │           │ JsResult · JsNum · │                     │
 └──────────┬────────────┘           │ JsString · builtins│                     │
            │ lake build             │ · Spec facade      │                     │
            ▼                        └────────────────────┘                     │
      PROVEN / failing ─────────────► @ts-lean/cli report (claim levels) ◄──────┘
```

## 2. Repository layout (target, with legacy alongside until P7)

```text
effect-lean/                       (renamed ts-lean at P7, human gate H-3)
├── package.json                   root: private; scripts check/test; workspace root
├── pnpm-workspace.yaml            packages: ["packages/*"]                        (T-M0-11)
├── tsconfig.base.json             strict + erasableSyntaxOnly + noEmit            (T-M0-11)
├── packages/
│   ├── tsir/        @ts-lean/tsir       TSIR v0 schema (Effect Schema), validator, canonical JSON, hash
│   ├── front/       @ts-lean/front      TS 7 API front-end → TSIR                  (P0)
│   ├── translate/   @ts-lean/translate  TSIR → Lean (LeanDoc AST + printer)        (P2)
│   ├── drt/         @ts-lean/drt        arbitraries, TS runner, oracle client, diff (P4)
│   ├── smt/         @ts-lean/smt        Z3 analyzer (z3-solver, pinned)             (PS)
│   └── cli/         @ts-lean/cli        `ts-lean` binary: extract|translate|verify|drt|analyze|report (report: T-CLAIM-05)
├── lean/
│   ├── EffectLean/ …              LEGACY library (deleted in P7)
│   ├── TsLean.lean, TsLean/       NEW library: Result, Num, String, Array, Map, Set, Math, Spec, Lib/Effect… (P1, P5)
│   └── TsLeanCorpus.lean, TsLeanCorpus/   GENERATED from fixtures/apps (P2): <Root>.lean, <Root>/<M>.lean (+ .sourcemap.json), External.lean, Shapes.lean, Oracle.lean, <M>/Oracle.lean
├── proof/
│   ├── Proof/ …                   LEGACY proofs (ported, then deleted in P7)
│   └── TsLeanProofs/              NEW hand-written proofs over TsLeanCorpus (P2, P5)
├── lakefile.toml                  libs: EffectLean (legacy), TsLean, TsLeanCorpus, TsLeanProofs
├── fixtures/
│   ├── tsconfig.json              strict config for the corpus (T-M0-04)
│   ├── apps/ corpus/ …            unchanged inputs
│   ├── golden/ …                  LEGACY goldens (deleted in P7)
│   └── golden/tsir/               NEW TSIR goldens (P0)
├── src/ tools/tsgoparse/ …        LEGACY pipeline (tsgoparse retired in T-P0-15; src deleted in P7)
├── scripts/                       run-check.mjs (legacy chain + auto-discovered check-steps/NN-*.mjs), check-plan.mjs,
│                                    tsl-census.mjs, gen-lean-grids.mjs + grids/<area>.mjs, check-lean-axioms.mjs, …
├── .github/workflows/             check.yml (aligned by T-M0-14, Go removed by T-P0-15), nightly.yml (T-P4-08)
├── spec/components/               + 005-tsir-v0, 006-jsnum, 007-ownership, 008-tsl-diagnostics, 009-drt-encoding,
│                                    010-smt-analyzer, 011-effect-adapter, 012-jsstring, 013-tsl-report,
│                                    014-jsarray, 015-jscollections, 016-construct-coverage
└── .reports/tsl/                  new evidence (census, drt, smt, kpi snapshots)
```

## 3. Package dependency rules (enforced by review; later by a check)

```text
tsir      → effect (Schema only)                      ← no dependency on typescript
front     → tsir, typescript@7 (pinned)                ← the ONLY package allowed to import typescript
translate → tsir                                       ← pure function of TSIR; no typescript, no lean process
drt       → tsir, fast-check (pinned)                  ← spawns node (TS runner) and the Lean oracle
smt       → tsir, z3-solver (pinned)
cli       → front, translate, drt, smt, tsir
```

**Why:** the Charon lesson (a stable IR contract decouples front-end churn from the translator) and the TS-API-is-"unstable" risk (R-2): one package absorbs TypeScript API changes.

- **Lean toolchain: only `packages/cli/src/lean/` (a dependency-free leaf, four doors) spawns `lake`/`lean`.** Tests of any package and scripts may import it; no other package's `src/` may (D-12, rules L1 to L7, check step 82: `scripts/check-lean-seam.mjs`). `index.ts` runs Lean, `start.ts` starts it once and waits, `judge.ts` judges a built library, `recording.ts` replays recorded runs; each has a closed list of what it loads, because a test runs again when anything it loads has changed (T-P6-415. Promote it to a package only if a second package needs Lean in shipped code, or `@ts-lean/*` is published.

## 4. Lean library layout rules

- Carrier instances (T-P1-02): `DecidableEq` for `ModelError`/`JsFault`/`Except` (so `#guard` equality compiles) and `Inhabited (JsResult ε α)` (so `opaque` externals typecheck). Both verified on 4.34.0.
- `TsLean` has **no Mathlib** dependency (keeps `lake build` and oracle builds fast; see R-5). Core Lean + `Std` only.
- **No `axiom`, `sorry` or `admit`** in `TsLean`, `TsLeanCorpus` or `TsLeanProofs`. External functions are `opaque` (never `axiom`); contracts are hypotheses of theorems.
- The carrier is `abbrev JsResult (ε α) := ExceptT (JsFault ε) Option α` (EV-07, EV-21, EV-22). `none` means divergence.
- User proofs call the **facade** (`TsLean.Spec`: `tsl_vcgen`, spec lemmas), never `mvcgen`/`vcgen` directly (ADR-EL-011; the Lean API is moving, EV-12/EV-21).

## 5. Migration strategy: strangler fig

The legacy pipeline keeps `pnpm check` green **until P7**, and the new pipeline grows beside it:

| Stage | Legacy | New | Rule |
|---|---|---|---|
| M0 | frozen for idioms; soundness fixes only (sort order, `===` audit, number assumption declared) | workspace skeleton | no new idiom rounds (ADR-EL-001) |
| P0 | parse bridge switched to the TS 7 API (T-P0-15), Go removed | front-end + TSIR goldens + census v2 | parity report: every legacy-accepted fixture is accepted by the new front-end or has a justified refusal |
| P1–P2 | unchanged | TsLean + translator + non-Effect proofs | new proofs live in `proof/TsLeanProofs`; legacy proofs untouched |
| P3–P5 | unchanged | ownership, DRT, SMT, adapters, Effect proofs | DRT runs against the real TS, never against legacy output |
| P7 | **deleted** | becomes the only pipeline; DoD gates re-pointed | cutover checklist (below) must be 100 % |

### Cutover checklist (T-P7-01)

- [ ] every fixture in `fixtures/apps` is extracted, translated and built by the new pipeline, or its refusal is documented and accepted in the parity report;
- [ ] every theorem in `proof/Proof` has a ported counterpart in `proof/TsLeanProofs` (proved), or a documented reason it's obsolete (e.g. it depended on `Nat` saturation, EV-04);
- [ ] every DoD gate that calls the legacy `cli` has an equivalent `ts-lean` gate;
- [ ] DRT is green at nightly scale for 7 consecutive days;
- [ ] census v2 ≥ legacy census on qadi (TSL-C1);
- [ ] human sign-off on H-3 (rename and PRD scope).

## 6. Claim levels (report semantics)

| Level | Meaning | Producer |
|---|---|---|
| **PROVEN** | Lean kernel-checked theorem; axioms ⊆ {propext, Classical.choice, Quot.sound} | lake evidence (kernel replay, axioms), judged by `claims` |
| **BOUNDED(N)** | no counterexample up to bound N | smt tiers and replay, judged by `claims` |
| **TESTED(K, seed)** | K DRT cases, 0 divergences | drt evidence, judged by `claims` |
| **REFUTED** | confirmed counterexample (replayed on the real TS) | smt tiers and replay / drt divergences, judged by `claims` |
| **ASSUMED** | trust point in the assumption register (type assertion, external contract, realm assumption) | the register `verify` builds from the front end's TSIR assumptions |

A report may **never** print PROVEN for a property that relies on BOUNDED/TESTED evidence. That's the PRD §57 distinction. `ts-lean report` (EL-COMP-013 §7) is the one place where the levels of a property meet, and `scripts/check-report-claims.mjs` (check step 90) is its enforcement point.
