# Risk register

> **Doc ID:** TSL-PLAN-RISKS · **Version:** 1.0 · **Date:** 2026-09-26 · L = likelihood, I = impact (H/M/L). Review at every phase exit.

| ID | Risk | L | I | Trigger (how we notice) | Mitigation (tasks) | Owner lane |
|---|---|---|---|---|---|---|
| R-1 | **Lean VC API churn**: `Std.Do`/`mvcgen` deprecated in favour of `Std.WP`/`vcgen` (lean4 #15290); `mvcgen` experimental on 4.34 | H | H | a Lean upgrade breaks proofs; deprecation warnings | Facade `TsLean.Spec` (T-P1-09), canary (T-P1-11), user proofs never call `mvcgen` directly (CONVENTIONS §3) | lean |
| R-2 | **TS 7 API "unstable"** (shape or checker behaviour changes) | M | M | typecheck errors in `tsapi.ts`; TSIR golden diffs after an upgrade | exact pin (T-M0-02); single adapter module; TSIR goldens + DRT as the behaviour net; TS 7.x canary (T-P0-17) | front |
| R-3 | **Concurrent legacy work** (another session is adding idiom rounds, CCR-EL-089/090 uncommitted at plan time) | H | M | dirty working tree; CCR number collisions | T-M0-01 (land or park, then freeze); CCR numbers allocated at merge (PROTOCOL §8) | process |
| R-4 | **JS semantics long tail** (coercions, getters, identity, −0, UTF-16…) produces unsound translations | M | H | DRT divergence; review finding | semantics tables (reference/), refusal-first policy, DRT gate (P4), SMT divergence search (PS) | all |
| R-5 | **Toolchain fragmentation** (repo 4.34.0 vs Aeneas 4.31 + Mathlib vs Strata 4.29.1 vs lean-smt 4.33) | H | M | a dependency won't build on our pin | borrow designs, not code; no Mathlib in TsLean; lean-smt evaluation isolated (T-PS-06, H-6) | lean |
| R-6 | **Proof burden blocks adoption** (users can't write proofs) | H | H | proof LOC per function grows; TSL-E1 flat | facade + spec lemmas + `grind` automation; SMT BOUNDED tier; DRT TESTED tier; examples library | lean / smt |
| R-7 | **Scope creep back into idioms** | H | H | new pattern-specific recognizers in `packages/*` | ADR-EL-001; TSL-M2 hard gate from P2; review checklist | process |
| R-8 | **Parity trap**: new front-end refuses things legacy accepted and stalls on parity | M | M | P0 parity report shows many regressions | parity rule allows *justified* refusals (ill-typed input, unsound Nat semantics); track in `reports/P0-parity.md` | front |
| R-9 | **IPC performance at scale** (per-node checker calls) | L | M | census > 5 s on qadi core | batched calls (EV-19: 0.69 s for 10.7k identifiers); caching per file | front |
| R-10 | **DRT blind spots** (generators miss preconditions, heap-shaped inputs, −0 via JSON) | M | H | seeded bugs not caught (T-P4-07) | tsl-value/0 encoding with −0/undefined/identity (T-P4-01); SMT-generated inputs (T-PS-05); mutation check of the harness | drt |
| R-11 | **Proof port reveals that legacy theorems were about Nat artefacts** | H | M | a port can't be stated or proved | document as obsolete *with the divergence witness*; that's intended (EV-04) | translate |
| R-12 | **Agent coordination failures** (double work, broken main) | M | M | two claims, red `main` | PROTOCOL claim lock, `touches` overlap rule, the reviewer ≠ implementer rule, `check-plan.mjs` | process |
| R-13 | **Licensing** blocks packaging or vendoring test262/ECMA text (T-P4-06) | L | M | no LICENSE; third-party notices missing | H-1 before any package split; T-P4-06 notice check | process |
| R-14 | **Competition** (LemmaScript; AWS Strata adds TS) | M | H | a public announcement | differentiation list ([.research/08 §7](../.research/08-review.md)); revisit at each phase exit | human |
| R-15 | **Unverifiable number-model assumption** (IEEE exactness can't be proved in Lean; Z3 times out, EV-17) | M | M | an auditor asks for proof | written argument + boundary grids + DRT (T-P1-05); declared as a TCB assumption in reports | lean |
| R-16 | **Patched local TypeScript** (`@effect/tsgo` modifies the native binary) makes the local checker differ from CI's | H | M | `tsc --version` shows `+effect-tsgo`; advisory counts differ between machines | H-9 decision in T-M0-02; TSIR goldens exclude advisories (T-P0-14) | process |
| R-17 | **CI drift** (CI uses Node 24 and builds tsgoparse with Go; local uses 22.22.0) | H | M | green locally, red in CI (or the reverse) | T-M0-14, T-P0-15, T-P7-02 keep the workflow in step; nightly T-P4-08 | process |
| R-18 | **Main-branch contention** between agents (claims, merges, generated files) | M | M | failed claim commits; dirty primary checkout | `.git/tsl-main.lock` mutex, explicit-path commits, never `pnpm check` in the primary checkout (PROTOCOL §5–§6) | process |
