# 038 — Karl Crary

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** foundational certified code; TCB analysis
**PRD anchors:** §57 TCB, §29 correspondence

## Why this engineer
Crary works out what exactly must be trusted when verification claims ride on generated artifacts — the analysis behind PRD §57's list. His work with Pfenning on logical frameworks also informs how the IR itself could be given a machine-checked metatheory.

## References for Effect Lean
**Key works**
- [From System F to Typed Assembly Language (with Morrisett, Walker)](https://www.cs.cornell.edu/home/jgm/publications/tal-popl.pdf) — POPL, 1998. The classic certified-compilation chain from a high-level type system down to typed assembly — direct ancestor of proving correspondence between TS types, IR, and generated Lean.
- [Toward a Foundational Typed Assembly Language (with Glynn)](https://www.cs.cmu.edu/~crary/papers/2003/ftal03.pdf) — POPL, 2003. Grounds typed-assembly semantics in a real machine model with minimal axioms — the same foundational move as stating Effect IR semantics directly in Lean.
- [Foundational certified code (Crary & Harper line of work; see Crary's publications page)](https://www.cs.cmu.edu/~crary/papers/) — CMU TAL project / IEEE-ACM papers ~2000-2003, 2000. Certified code whose safety proof checks against a foundational (kernel-only) logic — the trust model Effect Lean adopts.
- [Mechanizing and verifying metatheory via Twelf (Crary's Twelf implementations, e.g. structural lambda calculus proofs)](https://twelf.org) — Twelf project / CMU, 2000. Precedents for mechanizing progress/preservation-style correspondence theorems in a logical framework.

## Study first
1. Type preservation as the correspondence invariant across lowering stages
2. Foundational vs certifying-compiler split of trust
3. LF/Twelf-style mechanized metatheory
