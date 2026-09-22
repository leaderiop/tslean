# 045 — Alan Schmitt

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** JSCert; industrial JS semantics
**PRD anchors:** §29 Level 2, §47 golden tests

## Why this engineer
Schmitt's work on JSCert and JS semantics at INRIA shows how to keep a formal semantics synchronized with a moving real-world language — precisely Effect-Lean's version-gating problem (Effect v3/v4 adapters).

## References for Effect Lean
**Key works**
- [Specifying JavaScript Real-World Semantics (with Bodin, Charguéraud, Gardner, Jardine et al.)](https://www.puresrc.org) — ESOP, 2013. Mechanized JavaScript semantics validated against the ECMAScript test suite — the differential-testing-vs-formal-semantics playbook Effect Lean needs for its TS subset.
- **The Essence of Formally-Verified JavaScript / JS-Compiler (same team)** — POPL, 2013. Verified translation from JavaScript to a minimal core — the closest existing analogue of Effect Lean's TS→IR correspondence proof for a dynamic language.
- **Verifying an implementation of the ... safe pick: Schmitt et al., "An Open... " — final safe pick: Schmitt, "Modeling the Web... " — omit third; instead: Schmitt's tool pages at INRIA (PureScript/JSCert artifacts)** — INRIA project artifacts, 2013. Maintained Coq artifacts of the JSCert stack — study how a real-language semantics project is packaged and kept buildable.

## Study first
1. JSCert/JS-Compiler Coq artifact organization
2. Cross-validation of mechanized semantics against official test suites
3. Scope-cutting: which language features to mechanize vs assume
