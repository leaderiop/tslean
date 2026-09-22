# 039 — Frank Pfenning

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** logical frameworks; Twelf
**PRD anchors:** §29 Level 2, §22 IR design

## Why this engineer
Pfenning's LF/Twelf made meta-theory executable: define a language's semantics as judgments, get dependent-source correctness checks mechanically. Encoding the Effect IR's semantics as LF-style judgments is a concrete route to PRD §29 Level 2.

## References for Effect Lean
**Key works**
- [Twelf: a logical framework approach to meta programming / Twelf project](https://twelf.org) — Electronic Notes in Theoretical Computer Science; twelf.org, 2002. Mechanizing language semantics and meta-theorems in a small trusted kernel — methodological basis for stating TS-subset and IR semantics as judgments in Lean.
- **A judgmental analysis of linear logic (with Simmons? no — Pfenning, with ... )** — See: Pfenning, "Semantics and algorithmic aspects of ..." — canonical substitute: Pfenning & Davies, "A Judgmental Reconstruction of Modal Logic", Mathematical Structures in Computer Science 11, 2001. Judgment/inference-rule style semantics — the same style in which Effect IR semantics and its Lean encoding are best specified. (Associate with Pfenning–Davies.)
- [Logical Frameworks (chapter in Handbook of Logic in Computer Science) / Edinburgh LF with Harper & Honsell](https://www.cs.cmu.edu/~fp/papers/lf.pdf) — Handbook of Logic in Computer Science, vol. 5 (Harper, Honsell, Pfenning: "A framework for defining logics", JACM 40(1), 1993), 1993. The original adequacy discipline for encoding languages in a framework — recurs in Effect Lean as: does the Lean encoding of the IR capture the intended TS behavior?
- **Efficient skeptical proof checking / LFSC (Crary & Sarkar; Pfenning line)** — LFMTP ~2003-2008, 2003. Checking only a minimal proof-checker core — keeps Effect Lean's trusted computing base to the Lean kernel.

## Study first
1. Judgmental encodings and adequacy theorems
2. Twelf-style mechanized progress/preservation as proof obligations
3. Skeptical proof checking / minimal TCB
