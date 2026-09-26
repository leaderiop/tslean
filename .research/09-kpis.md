# 09: KPIs for ts-lean (baselines, targets, evidence)

Method: Goal → Question → Metric (the same GQM shape as `.reports/data/kpis.json`). Every baseline cites an entry in [`evidence/EVIDENCE-LOG.md`](evidence/EVIDENCE-LOG.md) (EV-xx). Targets are per phase of the plan in 07 §8 (P0 front-end · P1 Lean library · P2 translator · P3 ownership · P4 DRT · P5 library models · P6 generality corpus · P7 heap model).

KPIs marked **(maps KPI-nn)** refine an existing KPI in `kpis.json` instead of adding a parallel one. The others are new and ts-lean-specific.

## Goals

| Goal | Statement |
|---|---|
| **G-S** Soundness | A "PROVEN" verdict is about the program TypeScript actually runs, and every exception is declared |
| **G-C** Coverage / generality | ts-lean handles ordinary TypeScript, not only curated or Effect code |
| **G-M** Maintainability | Supporting more code gets cheaper per construct, not per idiom |
| **G-P** Performance | Verification stays inside a CI budget |
| **G-E** Proof economics | Proofs are cheap to write and survive regeneration |

---

## G-S: Soundness and trust

| ID | Metric | Formula | Baseline (evidence) | P0 | P2 | P4 | P6 | Gate |
|---|---|---|---|---|---|---|---|---|
| **TSL-S1** | Type-valid input rate | verified files with 0 `tsc` semantic diagnostics / verified files | **37/47 = 78.7 %** (EV-05) | 100 % | 100 % | 100 % | 100 % | **hard gate from P0**: files with diagnostics are refused |
| **TSL-S2** | Known semantic divergence classes | count of open TS-vs-model divergence classes (e.g. Nat saturation, fractional numbers not representable) | **≥ 2 open** (EV-04: Nat subtraction; non-integer numbers) | ≤ 2, documented | 0 | 0 | 0 | hard gate from P2 |
| **TSL-S3** | DRT divergence rate (maps KPI-21) | divergent cases / DRT cases executed, per night | not measured (no DRT harness) | — | — | **0 per ≥ 10⁶ cases** | 0 per ≥ 10⁷ | hard gate from P4 |
| **TSL-S4** | Undeclared assumptions | trust points not listed in the report's assumption register (type assertions, `any`, external contracts, number model) | **≥ 2 classes** (number→Nat erasure, trusted declared types; EV-04/05) | 0 | 0 | 0 | 0 | hard gate |
| **TSL-S5** | TCB axioms (maps KPI-19) | `axiom` + `sorry` in generated + library + proof files | **0 / 0** (EV-01) | 0 | 0 | 0 | 0 | hard gate (keep) |
| **TSL-S6** | Determinism | runs with byte-identical IR + Lean output across 2 consecutive runs / runs | 1 known non-determinism incident (EV-03, `f7e7a4f`) | 100 % | 100 % | 100 % | 100 % | hard gate: double-run diff in CI |
| **TSL-S8** | Unconfirmed SMT claims (doc 11) | SMT counterexamples in reports not replayed on real TS | n/a | 0 | 0 | 0 | 0 | hard gate |
| **TSL-S7** | Builtins conformance | test262 cases passing through builtins models / selected test262 cases | 0 (no builtins library) | — | ≥ 90 % of selected Array/String basics | ≥ 98 % | ≥ 99 % | soft |

## G-C: Coverage and generality

| ID | Metric | Formula | Baseline (evidence) | P0 | P2 | P4 | P6 | Gate |
|---|---|---|---|---|---|---|---|---|
| **TSL-C1** | Real-code declaration extraction (maps KPI-03) | extracted declarations / declarations in the qadi core census | **226/554 = 40.8 %** (EV-03) | ≥ 40 % (no regression) | ≥ 60 % | ≥ 70 % | ≥ 80 % | soft, trend-tracked |
| **TSL-C2** | Whole-module verify rate | modules with 0 refusals / modules | **8/42 = 19 %** (EV-03) | ≥ 19 % | ≥ 40 % | ≥ 55 % | ≥ 70 % | soft |
| **TSL-C3** | Generality corpus rate | extracted declarations / declarations across 3 non-Effect OSS TS libraries (chosen at P0, frozen) | **not measured** | baseline taken | ≥ 30 % | ≥ 45 % | ≥ 60 % | soft; P6 exit criterion |
| **TSL-C4** | Construct coverage (maps KPI-04) | TS syntax/type constructs with a *defined model or a documented refusal* / constructs in the semantics table | not defined (the subset spec is idiom-based: 124 rules) | table created (100 % "model or refusal") | ≥ 60 % modelled | ≥ 70 % | ≥ 80 % | soft |
| **TSL-C6** | Automatic BOUNDED coverage (doc 11) | verified functions with an SMT BOUNDED result before any proof / verified functions | 0 | — | measure | ≥ 80 % | ≥ 80 % | soft |
| **TSL-C5** | Refusal precision | refusals judged correct (not a front-end bug) / sampled refusals | curated negatives 34/34 (EV-08), real-code sample not measured | measure (n = 50) | ≥ 95 % | ≥ 98 % | ≥ 98 % | soft |

## G-M: Maintainability and scalability of the tool

| ID | Metric | Formula | Baseline (evidence) | Target | Gate |
|---|---|---|---|---|---|
| **TSL-M1** | Marginal gain per change | Δ qadi-extracted declarations per merged capability commit (rolling 8) | **+0.75** (+6 over the last 8 census commits; EV-03) | **≥ +5** from P2 (construct-level lowering instead of idioms) | soft, trend |
| **TSL-M2** | Idiom-specific code share | LOC in project-/idiom-specific recognizers ÷ front-end LOC | **≈ 20 %** (≈ 950 of 4,743 LOC in `extract.ts:3111-4060`; 92 `synN`; EV-01/02) | **0 %** in core by P2 (idioms allowed only as optional library models) | hard gate after P2 |
| **TSL-M3** | Front-end fragility | positional child reads + string kind comparisons + name-text comparisons | **89 + 294 + 53 = 436** (EV-02) | **0** (typed AST, `SyntaxKind`, symbol resolution) at P0 exit | hard gate after P0 |
| **TSL-M4** | Out-of-lockfile build dependencies | toolchains/artifacts needed that aren't pinned by `pnpm-lock` / `lean-toolchain` / `lake-manifest` | **3** (Go ≥ 1.27, sibling microsoft/TypeScript checkout, unpinned 11 MB binary) | 0 at P0 | hard gate |
| **TSL-M5** | Subset-spec growth | new spec rules per supported construct | 124 idiom rules (EV-01) | 1 semantics-table row per construct; idiom rules frozen | soft |
| **TSL-M6** | Translator defect rate (maps KPI-21) | translator bugs found (DRT, review, census diffs) per 1k extracted declarations | not measured; ≥ 2 known (byte-offset bug `58383ea`, narrowing leak `f7e7a4f`) | u-chart in control; downward | soft |

## G-P: Performance

| ID | Metric | Formula | Baseline (evidence) | Target | Gate |
|---|---|---|---|---|---|
| **TSL-P1** | Front-end time | wall time, 47-fixture corpus, including types | 376 ms syntax-only (EV-06) | ≤ 250 ms *with* types (spike: 216 ms) | soft |
| **TSL-P2** | Front-end scaling | ms per 1k source lines on the qadi core | not measured | baseline at P0; ≤ 1.2× growth per 2× code | soft |
| **TSL-P3** | CI proof-check wall time (maps KPI-07) | p95 of `pnpm check` Lean phase | pending (KPI-07) | ratify at P1 | soft |
| **TSL-P4** | DRT throughput | cases/s per core (TS side + Lean oracle) | not measured | ≥ 10⁴ cases/s (Cedar reports a 6 µs median per case on the Lean side) | soft |

## G-E: Proof economics

| ID | Metric | Formula | Baseline (evidence) | Target | Gate |
|---|---|---|---|---|---|
| **TSL-E1** | VC auto-discharge (maps KPI-17) | VCs closed by `grind`/`omega`/`simp` without manual steps / VCs | not measured (proofs today are hand-written: 365 theorems, 4,468 LOC; EV-01) | baseline at P1; +5 pp per quarter | soft |
| **TSL-E2** | Proof survival under regeneration (maps KPI-15) | hand-written proofs compiling unchanged after a regeneration with no semantic source change | not measured | 100 % | hard gate from P2 |
| **TSL-E3** | Proof size per verified function | proof LOC / verified function | ≈ 4,468 / 365 ≈ 12 LOC per theorem (EV-01) | track; ≤ baseline after the `vcgen` switch | soft |
| **TSL-E5** | Time-to-first-counterexample (doc 11) | median time from a false property to a confirmed counterexample | manual proof attempts (hours–days) | < 1 s median (EV-13: 1–5 ms) | soft |
| **TSL-E6** | Kernel-checked SMT share (doc 11) | VCs closed by lean-smt (cvc5, reconstructed) / VCs | 0 | measure at P2; +5 pp per quarter | soft |
| **TSL-E4** | Dependency on experimental Lean features | proofs relying on features Lean marks experimental | `mvcgen` prints "experimental … avoid in production" in 4.34 (EV-07) | explicitly listed; ≤ 1 feature; revisit each Lean release | watch |

---

## KPI tree (goal → top-level indicator)

```text
ts-lean is credible ── G-S ── TSL-S1 type-valid input 100 %      ← hard gates
                    │        TSL-S3 DRT divergence 0
                    │        TSL-S4 undeclared assumptions 0
                    │
ts-lean is useful ──── G-C ── TSL-C1 real-code extraction ≥ 80 %  ← product KPI
                    │        TSL-C3 generality corpus ≥ 60 %
                    │
ts-lean scales ─────── G-M ── TSL-M1 gain/change ≥ +5  ← best early signal the redesign is working
                    │        TSL-M2 idiom share 0 %
                    │
ts-lean is cheap ───── G-P/G-E ── TSL-P1, TSL-E1, TSL-E2
```

## How each KPI is collected (automatable)

| KPI | Collector (to build; reuse existing scripts where possible) |
|---|---|
| S1 | front-end refuses on `program.getSemanticDiagnostics()`; the count goes to `metrics/typecheck.json` |
| S3, P4 | DRT harness nightly → `metrics/drt.json` (cases, divergences, seeds) |
| S4 | the report's assumption register must enumerate every trust point; a lint compares it against the IR's trust annotations |
| S5 | existing axiom audit (`leanchecker` / `#print axioms`) |
| S6 | `pnpm check` runs extraction twice and diffs the TSIR and Lean outputs |
| C1, C2 | existing `scripts/qadi-census.mjs`, retargeted to the TSIR front-end |
| C3 | the same census script over the frozen generality corpus |
| M1 | census delta per merged PR (git-log replay, as in EV-03) |
| M2, M3 | grep-based static metric in `spec/scripts/` (as in EV-02) |
| E1 | Lean VC counts from `vcgen` traces |
| E2 | CI regenerates the Lean output, then builds the hand-written proofs unchanged |

## Phase exit criteria (KPI view of 07 §8)

| Phase | Must be green |
|---|---|
| P0 front-end | S1 = 100 %, S5 = 0, S6 = 100 %, M3 = 0, M4 = 0, C1 ≥ baseline, P1 ≤ 250 ms |
| P1 Lean library | S7 baseline, E4 listed, JsResult/JsNum spike tests green |
| P2 translator | S2 = 0, M2 = 0 %, E2 = 100 %, C1 ≥ 60 %, M1 ≥ +5 |
| P3 ownership | refusal precision C5 ≥ 95 % on alias samples |
| P4 DRT | S3 = 0 per ≥ 10⁶, P4 measured |
| P5 library models | C1 ≥ 75 % (Effect adapter), S7 ≥ 98 % |
| P6 generality | C3 ≥ 60 %, C1 ≥ 80 % |
