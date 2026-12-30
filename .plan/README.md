# ts-lean migration & implementation plan

> **Plan ID:** TSL-PLAN · **Version:** 1.0 · **Date:** 2026-09-26 · **Baseline commit:** `590c3de` · **Status:** Active
>
> **Mission:** turn *effect-lean* (a curated TS/Effect-dialect → Lean extractor) into **ts-lean**: an *Aeneas for TypeScript* that verifies ordinary TypeScript projects. It uses the official TS 7 checker, a versioned IR, a foundational Lean library, differential testing to validate the translation, and SMT (Z3) as an untrusted bug finder.
>
> **Research basis (read-only):** [`.research/`](../.research/README.md). Start with [08-review](../.research/08-review.md), [09-kpis](../.research/09-kpis.md), [10-c4-model](../.research/10-c4-model.md), [11-smt-z3](../.research/11-smt-z3.md) and the [evidence log](../.research/evidence/EVIDENCE-LOG.md) (EV-01…EV-22).

---

## If you are an agent picking up work

0. (Human) Start agents with the prompts in **[DISPATCH.md](DISPATCH.md)**.
1. Read **[PROTOCOL.md](PROTOCOL.md)**. It is binding: how to claim, work, verify, hand off and merge.
2. Read **[ARCHITECTURE.md](ARCHITECTURE.md)** (what we build, where it lives) and **[CONVENTIONS.md](CONVENTIONS.md)** (how code looks).
3. Open **[TRACKER.md](TRACKER.md)** and pick an **eligible** task (PROTOCOL §3).
4. Open the task file. Every task is self-contained: goal, context, files to read, exact deliverables, step-by-step instructions, acceptance commands, pitfalls, and out of scope.
5. Claim it, do it, prove it with the acceptance commands, append a handoff entry, then hand it to review.

**Never** start a task whose `depends_on` aren't all `done`. **Never** make a decision listed in [DECISIONS-NEEDED.md](DECISIONS-NEEDED.md); those belong to the human owner.

## Map of this directory

| Path | What it is |
|---|---|
| [PROTOCOL.md](PROTOCOL.md) | Multi-agent working protocol: status machine, claiming, branches, DoD, review, merge, escalation |
| [TRACKER.md](TRACKER.md) | One-page status of every task (a **view**; the source of truth is each task's front matter) |
| [DISPATCH.md](DISPATCH.md) | Copy-paste prompts to start implementer / reviewer / phase-exit agents, lane staffing, parallelism map |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Target architecture, repo layout, package boundaries, strangler migration and cutover rules |
| [LANDED-BEFORE.md](LANDED-BEFORE.md) | Which earlier landings later commits changed on purpose, with the reason; the gate reads it |
| [CONVENTIONS.md](CONVENTIONS.md) | TypeScript, Lean, spec-doc, diagnostics, testing and determinism conventions |
| [KPI-GATES.md](KPI-GATES.md) | Phase exit gates, each tied to a TSL KPI with a measurement command |
| [RISKS.md](RISKS.md) | Risk register with triggers, owners and mitigating tasks |
| [DECISIONS-NEEDED.md](DECISIONS-NEEDED.md) | Human gates (H-1…H-8): decisions agents must not take, with recommendations |
| [GLOSSARY.md](GLOSSARY.md) | Every term used in the plan, in plain words |
| [decisions/README.md](decisions/README.md) | ADR catalogue (ADR-EL-001…017) to author and when each becomes Accepted |
| [reference/](reference/) | Technical reference for implementers: TSIR v0 outline, JsNum/JsString semantics tables, TS 7 API cookbook, Lean carrier notes |
| [phases/](phases/) | One folder per phase: `README.md` (goal, exit gate) + `tasks/T-*.md` |
| [templates/](templates/) | Task, handoff entry and phase-exit report templates |
| [reports/](reports/) | Phase exit reports and baselines, written by exit tasks |

## Phases at a glance

```text
        M0 Stabilize ─────────────┐   (freeze idioms, fix live soundness gaps, gates, workspace, ADRs)
             │                    │
     ┌───────┴───────┐            │
     ▼               ▼            │
  P0 Front-end    P1 TsLean       │   ← two lanes in parallel (TS lane / Lean lane)
  (TS7 → TSIR)    (Lean library)  │
     └───────┬───────┘            │
             ▼                    │
       P2 Translator (TSIR → Lean) + non-Effect proof port
             │
     ┌───────┼──────────────┐
     ▼       ▼              ▼
  P3 Owner- P4 DRT       PS SMT Analyzer (Z3)
  ship      (validation)  (bug finder, bounded)
     └───────┼──────────────┘
             ▼
       P5 Library adapters (Effect, Promise, JSON, Schema) + Effect proof port
             ▼
       P6 Generality corpus (3 non-Effect OSS libraries)
             ▼
       P7 Cutover, legacy deletion, rename to ts-lean
             ▼
       P8 Tier-2 heap model (research track, outline only)
```

After the two truth gates of P6, the coverage programme ([D-31](../.tasks/decisions/D-31-coverage-programme.md)) runs without waiting for P7:

```
 P6 truth gates ──┬─► P9 everyday code ─► P10 module state ─► P12 heap + classes ─┬─► P13 any ─┐
                  │                                          ▲                   │            ▼
                  └─► P11 values, unions, contracts ─────────┘                   └─► P14 async ─► 60 % gate
 P8 heap research ───────────────────────────────────────────┘        P15 the rest, on demand (H-21)
```

| Phase | Folder | Goal (one line) | Exit gate (summary; details in [KPI-GATES](KPI-GATES.md)) |
|---|---|---|---|
| **M0** | [phases/M0-stabilize](phases/M0-stabilize/README.md) | Make the ground safe: freeze idiom growth, fix or declare live soundness gaps, add gates, workspace, ADRs | typecheck gate + determinism gate live; workspace builds; ADRs Proposed |
| **P0** | [phases/P0-front-end](phases/P0-front-end/README.md) | Front-end on the TS 7 checker emitting TSIR v0 (the Charon analogue) | TSL-S1 = 100 %, TSL-M3 = 0, TSL-M4 = 0, TSL-S6 = 100 %, corpus parity |
| **P1** | [phases/P1-lean-core](phases/P1-lean-core/README.md) | TsLean: JsResult, JsNum, JsString, builtins, VC facade | grid tests vs Node green; 3 facade proofs; 0 axioms |
| **P2** | [phases/P2-translator](phases/P2-translator/README.md) | TSIR → Lean translator; non-Effect proofs ported | TSL-S2 = 0, TSL-M2 = 0 %, TSL-E2 = 100 %, TSL-C1 ≥ 60 % |
| **P3** | [phases/P3-ownership](phases/P3-ownership/README.md) | Tier-1 ownership/identity/exactness analysis | TSL-C5 ≥ 95 % on alias corpus |
| **P4** | [phases/P4-drt](phases/P4-drt/README.md) | Differential random testing as the translation-validation gate | TSL-S3 = 0 per ≥ 10⁶ cases; harness mutation score |
| **PS** | [phases/PS-smt](phases/PS-smt/README.md) | Z3 SMT Analyzer: counterexamples, bounded checks, DRT inputs | TSL-S8 = 0; TSL-E5 < 1 s |
| **P5** | [phases/P5-adapters](phases/P5-adapters/README.md) | Effect / Promise / JSON / Schema adapters; Effect proof port | TSL-C1 ≥ 75 %; all pilot theorems re-proved |
| **P6** | [phases/P6-generality](phases/P6-generality/README.md) | Prove generality on 3 non-Effect OSS libraries (corpus selected early, T-P6-01, so C3 baselines exist from P0) | no known false statement, a level for each declaration (D-32; 60 % is a P14 row); TSL-C1 ≥ 80 % |
| **P7** | [phases/P7-cutover](phases/P7-cutover/README.md) | Cut over, delete legacy, rename to ts-lean | legacy gone; all gates on the new CLI |
| **P8** | [phases/P8-heap](phases/P8-heap/README.md) | Tier-2 heap model (research) | research-track exit memo |
| **P9** | [phases/P9-everyday-code](phases/P9-everyday-code/README.md) | Everyday code | no known false statement; 0 divergences; score published |
| **P10** | [phases/P10-named-state](phases/P10-named-state/README.md) | Named state and identity | no known false statement; 0 divergences; score published |
| **P11** | [phases/P11-values](phases/P11-values/README.md) | Numbers, library, types and contracts | no known false statement; 0 divergences; score published; std-semver and tempo ≥ 60 % each |
| **P12** | [phases/P12-classes-and-heap](phases/P12-classes-and-heap/README.md) | Classes and shared objects | no known false statement; 0 divergences; score published; pure theorems unchanged |
| **P13** | [phases/P13-checked-any](phases/P13-checked-any/README.md) | Checked any and unknown | no known false statement; 0 divergences; score published |
| **P14** | [phases/P14-async](phases/P14-async/README.md) | Async | no known false statement; 0 divergences; score published; D-32 score ≥ 60 % |
| **P15** | [phases/P15-outside-world](phases/P15-outside-world/README.md) | The outside world | no known false statement; 0 divergences; score published |

**Critical path** (★ in the tracker; computed from the dependency graph with S = ½, M = 1½, L = 4 agent-days, ≈ **63.5 agent-days** end to end): T-M0-00 (human) → T-M0-01 → T-M0-13 → T-M0-11 → T-P0-01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → T-P0-11 → T-P2-01 → 02 → 03 → 04 → 05 → 06 → T-P2-09 → T-P4-02 → T-P4-05 → T-PS-07 → T-P6-03a → T-P6-EXIT → T-P7-01 → 02 → 03 → 04 → 05 → T-P7-EXIT. Human gates on or near the path: H-2/H-1/H-8/H-9 (T-M0-00), H-4 (P6), H-10 (T-P4-08 feeds cutover), H-3 (T-P7-04).
**Parallel lanes:** *Lean lane* (P1) runs alongside P0. *Process lane* (M0-04…M0-10) runs alongside M0-11. PS and P3 run alongside P4.

## Scale and estimate

**146 tasks** (live counts in [TRACKER](TRACKER.md)), each sized S (≤ ½ day), M (1–2 days) or L (3–5 days) of focused agent work.

**Estimate reconciliation.** The task sizes sum to ≈ **256 agent-days** at midpoints (≈ 12.8 PM at 20 days/month). Adding ≈ 30 % for review, rework and CI friction gives ≈ **16–17 PM**, which is inside the research estimate for P0–P6 (13–24 PM, [08 §6.1](../.research/08-review.md)) plus PS (3–4.5 PM). P8 and the runtime-created P6 gap tasks (T-P6-02) are **not** included. Budget them separately (H-5). With 3–4 agents in parallel, the ≈ 63.5-day critical path is the constraint, not the task count.

## Ground truth this plan is built on (verified 2026-09-25/26)

| Fact | Evidence |
|---|---|
| Real-code extraction 40.8 % (226/554); last 8 idiom rounds gained ≈ 0.75 declarations per commit | EV-03 |
| `number → Nat` gives a model/program divergence (−2 vs 0) | EV-04 |
| 10/47 fixtures fail `tsc --strict` yet extract | EV-05 |
| TS 7 API: 216 ms for 47 fixtures with types; 0.69 s for qadi core (11.6k LOC), fully typed and symbol-resolved | EV-06, EV-19 |
| Declaration origin (package + module) is available, and aliased imports resolve correctly | EV-18 |
| Semantic diagnostics include Effect-LSP suggestions (377xxx); gate on the Error category only | EV-20 |
| On Lean 4.34.0: `ExceptT E Option` supports `partial_fixpoint` and `mvcgen`; a checked-arithmetic loop proof closes with `grind` and no `sorry` | EV-07, EV-21, EV-22 |
| `Std.WP` / `vcgen` isn't usable on 4.34.x; `mvcgen` is "experimental" | EV-12, EV-21 |
| Z3 finds spec counterexamples in 1–5 ms; it can't prove the IEEE exactness lemma | EV-13…EV-17 |
| JS string sort ≠ Lean string sort (UTF-16 vs code points) in the current emitter | EV-11 |

## Change log of this plan

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-09-26 | Initial plan: 107 tasks across M0–P8, grounded in `.research/` 01–11 and EV-01…EV-22 |
| 1.1 | 2026-09-26 | Applied the adversarial plan review (14 blocking + 20 important findings, spot-verified): a human kickoff task (T-M0-00); an atomic claim lock, stale-claim rule by branch activity and CCR reservation (PROTOCOL §5/§8); append-only extension points (check-steps, registry areas, CLI commands, grid areas, Lean import blocks) so lanes run in parallel; missing gates wired (Lean tests/examples/proofs, regeneration, TSIR/Lean determinism, assumption lint); Lean carrier instances (`DecidableEq`, `Inhabited`); `target: esnext`; an include-based package typecheck; ADRs renumbered contiguously; a normative layer per phase (CC-P3); thrown types, monomorphization, construct coverage, ownership integration, nightly CI, analyze CLI; proof ports split into 13 + 5 small tasks; cutover depends on every phase exit; JSNUM/JSSTRING soundness fixes; H-9 (patched TypeScript) and H-10 (enable CI). 146 tasks. |
| 1.2 | 2026-12-26 | Coverage programme: P9 to P15, D-31, D-32, H-20, H-21; the 60 % row moves from P6 to P14 |
