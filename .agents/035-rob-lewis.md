# 035 — Rob Lewis

**Cluster:** C4 — Lean 4 core, present day
**Roster role:** SMT interop & polyrith
**PRD anchors:** §27 contracts, §37 tactics

## Why this engineer
Lewis built Lean's bridges to external solvers (polyrith, SMT translation) — the pattern for delegating arithmetic-heavy obligations while keeping the kernel as sole authority. External-contract lemmas (gateway idempotency) will lean on this machinery.

## References for Effect Lean
**Key works**
- **polyrith: a proof-producing algebraic arithmetic tactic for Lean (with Robert Y. Lewis as author name)** — ITP 2022, 2022. Defines polyrith, which delegates to an external SMT solver and reconstructs certificates as native Lean proofs — the exact certificate-reconstruction pattern Effect Lean needs when effect_simp calls Z3/CVC for arithmetic on amounts.
- **Proof-producing SMT solving / SMTCoQ line of work (Christian & Lewis et al.)** — SMT workshop / ITP papers, 2016–2020. Establishes how to trust external-solver output via certificate checking inside a proof assistant.
- **linarith tactic (Lean core/mathlib)** — leanprover-community/mathlib + leanprover/lean4. Simplex-based linear arithmetic over ordered fields; the baseline reasoning engine for money-conservation side conditions in generated Lean proofs.

**Repos & tools**
- [leanprover-community/mathlib4](https://github.com/leanprover-community/mathlib4) — Home of linarith and polyrith (Mathlib/Tactic/Linarith, Mathlib/Tactic/Polyrith).
- [smtcoq/smtcoq](https://github.com/smtcoq/smtcoq) — Reference architecture for proof-producing SMT interop (Coq-side, but the certificate model transfers).

## Study first
1. polyrith (ITP 2022)
2. Mathlib/Tactic/Polyrith source
3. linarith source + docs
