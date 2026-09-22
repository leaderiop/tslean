# 059 — K. Rustan M. Leino

**Cluster:** C7 — Program logic & specification engineering
**Roster role:** Dafny creator
**PRD anchors:** §32 spec API, §34 obligations, §40 CLI

## Why this engineer
Leino built the most successful pre/post specification language practitioners actually use, with automatic obligation discharge and readable counterexamples. Dafny's design — requires/ensures/loop-invariant ergonomics, verifier-feedback UX — is the direct benchmark for the PRD's conceptual `spec({...})` API and its CLI diagnostics.

## References for Effect Lean
**Key works**
- **Dafny: An Automatic Program Verifier for Functional Correctness** — LPAR-17 (LNCS 6397), 2010. Concise definition of Dafny's requires/ensures/reads/modifies model and how obligations are encoded into Boogie — the closest prior art for Effect Lean's spec-to-IR encoding.
- **Developing Verified Programs with Dafny** — ICSE 2013, 2013. Practical workflow paper: iteration between annotations and proofs in a real language — the UX Effect Lean should aim for.
- **Program Proofs** — MIT Press (book), 2023. Leino's textbook on Hoare logic/wp aimed at working engineers; the modern replacement for Gries as a first read.

**Repos & tools**
- [dafny-lang/dafny](https://github.com/dafny-lang/dafny) — Reference implementation: annotation surface syntax, VC pipeline, and diagnostics to emulate or outdo.

## Study first
1. Program Proofs (2023)
2. Dafny LPAR-17 paper
3. Boogie paper: 'This is Boogie 2' (manuscript, 2008) — the IR-level contract language Effect Lean should mirror
