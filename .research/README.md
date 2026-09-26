# Research: from effect-lean to ts-lean

Date: 2026-09-25 · Snapshot: HEAD `590c3de` · Investigation only; no product code was changed.

## Current answer

**Build ts-lean as "Aeneas for TypeScript", reusing:**

- the TS 7 checker (`typescript/unstable/sync`) as the front-end;
- a Charon-style versioned JSON IR;
- core Lean for the target (`JsResult := ExceptT JsFault Option`, `partial_fixpoint`, `Std.WP` + `vcgen`, `grind`);
- differential random testing (TS vs a Lean oracle) to validate the translator.

**Don't** bring in Rust or oxc: the parser was never the problem.

The evidence behind this ([EVIDENCE-LOG](evidence/EVIDENCE-LOG.md)):

| | Finding | EV |
|---|---|---|
| 1 | Real-code extraction is 40.8 % (226/554 qadi declarations), and the idiom approach now adds **≈0.75 declarations per commit** | EV-03 |
| 2 | The current Lean model **diverges from the program**: the same ledger input gives balance −2 in TS, 0 in Lean (`number → Nat`) | EV-04 |
| 3 | **10 of 47 fixtures fail `tsc` strict** yet are extracted and proved | EV-05 |
| 4 | The TS 7 API is faster *with* types (216 ms for 47 files) than today's syntax-only Go parser (376 ms) | EV-06 |
| 5 | Every Lean feature the design needs compiles on the repo's Lean 4.34, but the VC API is **experimental and was re-organized on 2026-09-24** | EV-07, EV-12 |

## Documents, in reading order

| # | Doc | What it is | Status |
|---|---|---|---|
| — | **[08-review.md](08-review.md)** | **Start here.** Second-pass review: product findings, research errata, 10 design decisions (D-1…D-10), effort (≈13–24 PM for P0–P6), risk register, positioning vs LemmaScript/Strata | current |
| — | **[09-kpis.md](09-kpis.md)** | KPI framework (TSL-S/C/M/P/E) with evidence-backed baselines, per-phase targets, gates and collectors | current |
| — | **[10-c4-model.md](10-c4-model.md)** + [c4/workspace.dsl](c4/workspace.dsl) | C4 model: as-is and to-be at L1–L4, dynamic views (verify, DRT, regeneration), deployment, Aeneas mapping, ADR list, migration table | current (17 Mermaid diagrams rendered OK; Structurizr DSL validated, 10 views) |
| — | **[11-smt-z3.md](11-smt-z3.md)** | Z3/SMT: yes, as an accelerator around Lean (counterexamples, bounded checks, divergence search, DRT inputs, all in ms on `transfer`), not as the proof core; cvc5 via lean-smt for kernel-checked SMT; new SMT Analyzer container, claim levels, KPIs | current |
| — | **[evidence/EVIDENCE-LOG.md](evidence/EVIDENCE-LOG.md)** | EV-01…EV-17: commands, raw outputs, what each shows | current |
| 07 | [07-aeneas-for-typescript.md](07-aeneas-for-typescript.md) | The blueprint: Aeneas/Charon anatomy mapped to TS, ownership and type-trust problems, numbers, DRT, phased plan | current, with errata (08) |
| 06 | [06-ts-lean-general-typescript.md](06-ts-lean-general-typescript.md) | Generalizing to any TS: reuse per layer, blockers in today's code, prior art | current, with errata (08) |
| 01–04 | [01](01-current-pipeline.md) · [02](02-options-compared.md) · [03](03-recommendation.md) · [04](04-probe-evidence.md) | The front-end question: Rust/oxc vs the TS 7 checker; the probes | valid for the front-end; 03's loop advice superseded by 08 D-1 |
| 05 | [05-off-the-shelf-alternatives.md](05-off-the-shelf-alternatives.md) | Cedar / DRT-only / Dafny / Aeneas / LemmaScript / Quint for the qadi case | **superseded** (qadi is only an example), kept for the record |

## Immediate actions suggested by the review

1. **Freeze new idiom rounds** in the extractor. They cost more than they return (TSL-M1), and the working tree is still adding them.
2. **Fix or declare the two live soundness gaps** in the current tool: the `number → Nat` scope (EV-04) and the string sort order (EV-11). Also audit `===` on objects (08 P-6).
3. **Add a `tsc --strict` gate** over the fixtures (EV-05, KPI TSL-S1).
4. **Add a LICENSE** before any package split (08 P-10).
5. Start **P0** (front-end on the TS 7 API) with the exit criteria in [09](09-kpis.md#phase-exit-criteria-kpi-view-of-07-8).

## Key sources

- [Aeneas](https://github.com/AeneasVerif/aeneas), [Charon](https://github.com/AeneasVerif/charon), [Charon paper](https://arxiv.org/pdf/2410.18042), [Sound Borrow-Checking for Rust via Symbolic Semantics (ICFP 2024)](https://dl.acm.org/doi/10.1145/3674640), [SymCrypt report](https://arxiv.org/abs/2609.15648)
- [Lean mvcgen reference](https://lean-lang.org/doc/reference/latest/The--mvcgen--tactic/), lean4 PRs #14146 and #15290 (`Std.Do` → `Std.WP`)
- [How We Built Cedar (DRT)](https://arxiv.org/pdf/2407.01688)
- [LemmaScript](https://github.com/midspiral/LemmaScript), [Strata](https://github.com/strata-org/Strata)
- [Oxc type-aware linting](https://oxc.rs/blog/2026-07-22-type-aware-linting-stable)
- [TypeScript Design Goals](https://github.com/microsoft/TypeScript/wiki/TypeScript-Design-Goals)
- [C4 model](https://c4model.com), [Structurizr DSL](https://docs.structurizr.com/dsl)
