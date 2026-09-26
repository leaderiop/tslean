# 11: SMT / Z3: can it speed up ts-lean?

Date: 2026-09-26 · Question: *"What do you think about SMT Z3 ([wiki](https://github.com/Z3Prover/z3/wiki#background))? Can it optimize our work?"*

## Short answer

**Yes, as an accelerator around the Lean core, not as a replacement for it.** Z3 is very good at the part of our work that is currently slow and manual: finding counterexamples, debugging specs, finding model/program divergences, and generating test inputs that satisfy preconditions. In the spikes below it did each of these in **1–13 ms** on a real fixture.

It's weak where Lean is strong: **unbounded** properties over lists and recursive data (induction). Also, its results **aren't kernel-checked in Lean**. Using Z3's answer as a proof would add an axiom to the trusted base and break KPI TSL-S5 (0 axioms).

The recommended setup has three roles:

| Role | Tool | Trust | Value |
|---|---|---|---|
| **1. Find bugs and spec errors before proving** (bounded symbolic checking of TSIR) | Z3 (`z3-solver` npm/wasm 5.2, or native) | untrusted (finds counterexamples; "no counterexample up to N" is a **bounded** claim, reported separately) | **highest**: minutes instead of days to learn a theorem is false |
| **2. DRT input generation under preconditions** | Z3 | untrusted (inputs are replayed on real TS and Lean) | high: fixes the generator problem Cedar documented |
| **3. Close proof goals inside Lean** | `grind`, `omega`, `bv_decide` (core, kernel-checked); **lean-smt (cvc5, proof reconstruction)**; lean-auto (Z3/cvc5 as untrusted oracle) | kernel-checked only via core tactics or lean-smt; Z3 through lean-auto = trusted oracle → **not allowed** for PROVEN | medium: automation for arithmetic/UF goals |

---

## Evidence (spikes, Z3 5.1.0 local, Python API; scripts in the session scratchpad)

The target is `transfer` from `fixtures/apps/ledger-service.ts`, encoded symbolically: N accounts with symbolic names and balances; JS semantics restricted to integers (first-match `lookupBalance`, debit *all* matching entries, credit-or-append). Recorded as EV-13…EV-17 in [evidence/EVIDENCE-LOG.md](evidence/EVIDENCE-LOG.md).

| # | Query | Result | Time |
|---|---|---|---|
| EV-13a | Is the total balance conserved by a successful transfer? (JS/Int) | **sat → counterexample**: three entries all named `1`, transfer 1 from `1` to `0`. Duplicate names are debited 3× and credited once | **4.6 ms** |
| EV-13b | Can a successful transfer create a new negative balance? | **sat**: a duplicate entry with balance 0 is debited to −1 | **1.2 ms** |
| EV-13c | Same conservation question in the **Nat model** the current Lean emits | sat (with different witnesses) | 1.8 ms |
| EV-14 | Conservation **given unique account names** | **unsat (holds)** for N = 3 / 6 / 10 | 2.8 / 5.2 / 12.0 ms |
| EV-15 | Nat model vs JS model **diverge** on the same non-negative inputs? (the EV-04 bug, found automatically) | **sat**: witness found without any hand-written case | 4.2 ms |
| EV-16 | Generate 5 distinct inputs passing the precondition (`amount > 1000`, source has funds, unique names) | 5 inputs | 4.5 ms total |
| EV-17a | IEEE-754: can double `x + y` be inexact for safe integers **when the result is unbounded**? (Z3 FloatingPoint theory) | **sat**: precision-loss witness near 2^52 | 3.4 s |
| EV-17b | Can double `x + y` be inexact when **operands and result are safe integers**? (a theorem the D-3 number model depends on) | **unknown** (timeout) | 90 s |
| EV-17c | Same property, with mixed Int ↔ Float64 conversion | no answer | > 300 s (killed) |

What the evidence shows:

1. **Spec debugging becomes nearly free.** The current proofs avoid the duplicate-name problem either by fixing the ledger shape (`transfer_conserves_two_account` is stated for exactly two named accounts) or by carrying per-entry sufficiency and name counts (`debit_total` in `LedgerAccounting.lean`). A person had to discover that during proof work. Z3 surfaces the missing precondition (unique names) in about 5 ms, with a concrete witness.
2. **Bounded results are cheap, but they are only bounded.** "Holds for N ≤ 10" took 12 ms. It isn't a theorem for all ledgers, which still needs Lean induction (`debit_total` is exactly such an inductive lemma).
3. **Z3's IEEE floats are good for finding bugs and poor for proving.** They found a precision-loss witness in 3.4 s but couldn't prove the safe-integer exactness lemma in 90 s. **That lemma belongs in Lean** (a one-time library proof behind `JsNum`, D-3), not in per-project SMT calls.
4. **It automates the divergence hunt (EV-15).** Encoding both the program's semantics and the model's semantics and asking Z3 "do they ever differ?" is **symbolic translation validation**. It complements DRT (08 D-8): DRT samples, Z3 searches exhaustively within bounds.

---

## Why not make Z3 the core (the Dafny / Boogie / Strata design)?

| | SMT-first (TS → VCs → Z3), like Dafny/Verus/Strata | Lean-foundational core + SMT around it (**recommended**) |
|---|---|---|
| Automation on arithmetic, arrays, UF | excellent | good (`grind`/`omega`/`bv_decide`) plus lean-smt |
| Unbounded / inductive properties | needs user annotations (invariants, lemmas); quantifier instantiation can be brittle | native (induction, `partial_fixpoint` + fixpoint induction) |
| Trusted computing base | VC generator + Z3 (+ encoding) | Lean kernel (+ translator, validated by DRT/Z3) |
| Proof stability across solver versions | known pain point (proof "flakiness" when Z3 changes heuristics) | kernel proofs are stable; only automation tactics can change |
| Fit with existing assets | discards 365 Lean theorems / 4,468 LOC | keeps them |
| Fit with the product promise (PRD §57: "Lean kernel checks theorem" ≠ "tool says verified") | weaker claim | strongest claim |

That's the same split AWS chose for Cedar: **proofs in Lean**, and **SMT for analysis** (Cedar SymCC compiles policies to SMT for automatic answers), with the SMT encoding *itself* verified in Lean (SymCert). ts-lean can follow that path, starting with an unverified encoder (role 1 is only for counterexamples and bounded claims) and verifying the encoder later if bounded claims become a product tier.

---

## What changes in the design

### New container: SMT Analyzer (C4 update)

| Component | Job |
|---|---|
| **TSIR → SMT encoder** | JS semantics per construct: Int for `JsNum` (+ `nonInt` tag), algebraic datatypes for records/unions, `Seq` for arrays, bounded unrolling for loops/recursion (depth N), Float64 theory only on request |
| **Query planner** | Per function: (a) its `//@`/Lean-spec properties as negated queries; (b) no-`fail` (safe-integer overflow) queries; (c) model-vs-program divergence queries |
| **Counterexample reifier** | Z3 model → a concrete TS value (canonical encoding, D-8), then **replays it on both the real TS and the Lean oracle**, so a Z3 answer is never reported unless the replay confirms it |
| **Input generator** | Enumerates precondition-satisfying inputs for DRT (blocking clauses, as in EV-16) |
| **Result classifier** | `counterexample` (confirmed) / `bounded-ok (N)` / `unknown` (timeout) → feeds the report as a **separate claim level**, never "PROVEN" |

The C4 diagrams (L2 container + L3 component + a dynamic view) were added to [10-c4-model.md §2.9](10-c4-model.md) and to [c4/workspace.dsl](c4/workspace.dsl).

### Claim levels in the report (PRD §57 distinction, made explicit)

| Level | Meaning | Produced by |
|---|---|---|
| **PROVEN** | Lean kernel-checked theorem, 0 axioms | Lean (+ lean-smt / `grind` / `bv_decide`) |
| **BOUNDED** | no counterexample up to bound N (states N) | SMT Analyzer |
| **TESTED** | no divergence in K DRT cases (states K, seed) | DRT |
| **REFUTED** | confirmed counterexample (replayed on TS) | SMT Analyzer / DRT |

### Lean-side automation (role 3)

- **Now:** `grind`, `omega`, `simp`, `decide` (core, kernel-checked). `bv_decide` for bit-level `JsNum` ops (ToInt32, D-3): SAT solving with LRAT certificates checked by the kernel.
- **Evaluate:** **lean-smt** (cvc5 + proof reconstruction; 311★, active, toolchain **4.33.0** vs repo 4.34 → alignment risk). Z3 has no maintained Lean proof-reconstruction path, so **cvc5, not Z3, is the kernel-safe SMT for Lean goals.**
- **Allow only as a hint:** lean-auto with Z3 (active, toolchain 4.34.0) to *suggest* whether a goal is valid. Any proof that depends on an external-solver axiom fails the TSL-S5 gate.

### New and updated KPIs (added to [09-kpis.md](09-kpis.md))

| ID | Metric | Baseline | Target |
|---|---|---|---|
| **TSL-E5** | Time-to-first-counterexample for a false property | manual (proof-attempt time, hours to days) | < 1 s median (EV-13: 1–5 ms) |
| **TSL-E6** | Share of VCs closed by kernel-checked SMT (lean-smt/cvc5) | 0 | measure at P2; +5 pp per quarter |
| **TSL-C6** | Verified functions with an automatic BOUNDED result before any proof | 0 | ≥ 80 % by P4 |
| **TSL-S8** | Unconfirmed SMT claims in reports (counterexamples not replayed on TS) | n/a | 0 (hard gate) |

### Effort (adds to 08 §6.1)

| Item | Estimate |
|---|---|
| SMT Analyzer v1 (encoder for the pure/Int/record/array subset, planner, reifier, classifier) | 2–3 PM |
| DRT input generation via Z3 | 0.5 PM |
| lean-smt evaluation + toolchain alignment | 0.5–1 PM |

## Risks

| Risk | Mitigation |
|---|---|
| Encoder bugs make Z3 answer the wrong question | Every counterexample is replayed on real TS (TSL-S8); BOUNDED is a separate claim level; later, verify the encoder in Lean (the SymCert path) |
| Solver timeouts / `unknown` (EV-17b/c) | Short timeouts, report `unknown` honestly; keep IEEE lemmas in Lean, not SMT |
| Z3 strings are code-point sequences, not UTF-16 | Encode `JsString` as `Seq (BitVec 16)` (D-9) instead of the native string theory |
| Z3 version drift changes results | Pin `z3-solver`; record the solver version in evidence |
| Scope creep into an SMT-first verifier | Keep PROVEN = Lean only (gate TSL-S5) |

## Verdict

Z3 won't replace Lean in ts-lean, but it can **cut the most expensive loop in the current workflow**: learning that a spec or model is wrong only after days of proof work. Add it at **P2–P4** as the SMT Analyzer (roles 1 and 2). Use **cvc5 via lean-smt**, not Z3, when an SMT solver should close Lean goals.

## Sources

- [Z3 wiki](https://github.com/Z3Prover/z3/wiki#background); Z3 repo (≈12.7k★, MIT; active 2026-09-26)
- [z3-solver on npm](https://www.npmjs.com/package/z3-solver) (official wasm/TS bindings, 5.2.0), [JS API docs](https://z3prover.github.io/api/html/js/index.html)
- [lean-smt paper (arXiv 2505.15796)](https://arxiv.org/pdf/2505.15796), [lean-smt at CAV 2025](https://link.springer.com/chapter/10.1007/978-3-031-98682-6_11); repo `ufmg-smite/lean-smt` (toolchain v4.33.0)
- [Lean-auto (arXiv 2505.14929)](https://pith.science/paper/2505.14929); repo `leanprover-community/lean-auto` (toolchain v4.34.0)
- [Cedar SymCC](https://docs.rs/cedar-policy-symcc), [SymCert](https://www.amazon.science/publications/symcert-verifying-smt-based-policy-analyses)
- Local spikes: Z3 5.1.0 (`/opt/homebrew/bin/z3`, Python `z3` 5.1.0)
