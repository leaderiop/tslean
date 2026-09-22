# 037 — Andrew W. Appel

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** foundational proof-carrying code; VST
**PRD anchors:** §57 TCB, §29 Level 3

## Why this engineer
Appel's foundational stance defines Effect Lean's trust argument: trust only the Lean kernel plus a stated machine/IR semantics; the extractor stays untrusted. VST shows how to layer a source-level program logic over verified compiler semantics — the Level-3 endgame.

## References for Effect Lean
**Key works**
- [Foundational proof-carrying code](https://www.cs.princeton.edu/~appel/papers/fpcc.pdf) — LICS, 2001. Defines foundational verification: trust only the kernel's proof checker plus an untrusted machine model — exactly the trust posture of proving TS-subset invariants in Lean's kernel.
- [Verified Software Toolchain (project; overview: Appel et al., ESOP 2011-era papers incl. "The meaning of memory safety")](https://vst.cs.princeton.edu) — ESOP / VST project, 2011. Demonstrates verifying real source against the semantics of a verified compiler — the layered source↔machine correspondence pattern applicable to TS→IR→Lean.
- **Program Logics for Certified Compilers (with Hobor et al.)** — Cambridge University Press, 2014. How to build a program logic on top of a verified compiler's IR semantics — mirrors building a Lean logic over the Effect IR semantics.
- **Modern Compiler Implementation (Tiger book; ML/Java/C editions)** — Cambridge University Press, 1998. Solid compiler front-end fundamentals (ASTs, IRs, codegen) for the engineering half of the pipeline.

## Study first
1. Foundational PCC trust argument
2. VST layered semantics: C → Clight → machine
3. Stating soundness relative to a small axiom base
