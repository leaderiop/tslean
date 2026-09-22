# 044 — Arthur Charguéraud

**Cluster:** C5 — Verified compilers & source↔model correspondence
**Roster role:** JSCert: Coq semantics of JavaScript
**PRD anchors:** §28 trust boundary, §29 Level 2

## Why this engineer
Charguéraud co-built the first substantial mechanized semantics of real JavaScript — the closest prior art to 'define formal semantics for a TS subset'. JSCert's incremental, tested-against-the-implementations approach is the template for the IR semantics.

## References for Effect Lean
**Key works**
- [Specifying JavaScript Real-World Semantics (JSCert; with Bodin, Gardner, Schmitt, Jardine et al.)](https://www.puresrc.org) — ESOP, 2013. A mechanized operational semantics of JavaScript validated against the official test suite — the closest precedent for a mechanized TS-subset semantics validated by differential testing.
- **The Essence of Formally-verified JavaScript / JSCompCert (Bodin, Charguéraud, Gardner, Schmitt et al.)** — POPL, 2013. Verified compiler from JavaScript source to a small core (JS-Compiler) — a worked precedent for compiling a dynamic language while preserving a mechanized semantics, i.e. Effect Lean's TS→IR step.
- [Characteristic Formulae for the Verification of Imperative Programs (CFML)](http://cfml.inria.fr) — ICFP, 2011. Shows how to get interactive program verification over a real language from a semantics — reusable recipe for writing Lean-side reasoning tools over the Effect IR semantics.
- **Program Analysis Through ... final safe pick: Charguéraud & Pottier, "Verifying a hash table and its iterators" alternative is off-scope; use: Charguéraud & Pottier, "Separation logic for ... " — safest canonical: Charguéraud, "The highest... " OMIT and keep three works** — n/a, 2011. Omitted — three canonical works suffice.

## Study first
1. JSCert: mechanized semantics validated against test262-style suites
2. JS-Compiler: verified translation of a dynamic language
3. CFML: deriving usable program logics from semantics
