# Roster Map — persona → stage → practice

> **Document ID:** HARNESS-AX-ROSTER · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

Every practice in this harness is grounded in at least one roster persona (`.agents/NNN-slug.md`) — the dream-team roster of 100 engineers selected for Effect Lean (see `.agents/AGENTS.md` for the cluster table). This appendix is the reverse index: for each persona whose normative guidance the harness adopts, which stage(s) use it and for what. The persona files themselves carry the full references and study-first lists; this map only records what we *took*.

Usage: when a stage practice cites `@.agents/NNN-…`, this table tells you which other practices share that grounding — useful when a review disagreement needs the underlying authority, or when onboarding someone to one cluster's way of thinking.

## C1 — Foundations (computation & effects)

| Persona | Stage(s) | Grounds |
|---|---|---|
| 004 Robin Milner | 03 | LCF discipline: proofs checked by a small trusted kernel; tactic-proposed, kernel-disposed — the trust posture behind "the checker is the gate" |
| 009 Philip Wadler | 02 | Free theorems: universal claims in specs are typed, derivation-carrying statements — behavior docs phrase every-execution claims so they decompose |

## C3 — Proof-assistant builders

| Persona | Stage(s) | Grounds |
|---|---|---|
| 025 Makarius Wenzel | 04, 06 | Verdicts surface from live proof state (PIDE): CI/editor status is rendered evidence, never a stale badge (BDD contributor table) |

## C5 — Verified compilers & correspondence

| Persona | Stage(s) | Grounds |
|---|---|---|
| 036 Xavier Leroy | 05 | Verified-compilation correspondence: the implementation stage treats source↔model semantics as a proved relation, not a hope |
| 037 Andrew W. Appel | 05, EV | Foundational PCC: trust only kernel + stated semantics; extractor stays untrusted — the conformance posture of every implementation claim |
| 040 Gerwin Klein | 05 | seL4 refinement ladder: L1→L2→L3 correspondence is achievable and auditable; proof/ repository organized for auditor navigation |

## C6 — Rust-verification precedents

| Persona | Stage(s) | Grounds |
|---|---|---|
| 042 Ralf Jung | 04, 05 | Miri: an executable reference semantics as differential oracle — the PBT oracle pattern (BDD-P5) |
| 048 Andrea Lattuada | 02, 04 | Verus: spec/proof co-located with code; obligations owned where the code lives |

## C7 — Spec engineering (the SPEC WRITING spine)

| Persona | Stage(s) | Grounds |
|---|---|---|
| 054 C.A.R. Hoare | 01, 02, 04 | The scenario is `{P} op {Q}` in business clothing; monitor invariant-per-operation shapes state rules; a Gherkin Rule is a monitor clause (BDD-D2) |
| 055 Robert W. Floyd | 02, 05, TRACE | Universal claims decompose into per-edge proof obligations over the flowgraph — the bridge from BEH docs to Lean obligations |
| 056 Edsger W. Dijkstra | 02, 04 | Weakest preconditions: acceptance criteria and scenario Givens are predicates, and a test is a search for a counterexample to the claim |
| 057 David Gries | 02, 04 | Spec-then-derive: write the spec, derive the invariant, prove before coding — the spec-first TDD synthesis |
| 058 Leslie Lamport | 01, 02 | State space and invariant FIRST, then behavior; safety claims as predicates over states/actions — behavior docs and IDEA sketches follow this order |
| 059 K. Rustan M. Leino | 02 | Dafny ergonomics: `requires/ensures/reads/modifies` surface; iteration between annotations and proofs is the authoring experience to reproduce |
| 060 Jean-Raymond Abrial | 02 | Event-B: machines/events/invariants with per-event obligation reporting — the component-spec DoD table shape |
| 061 Cliff B. Jones | 02, 03 | VDM: explicit proof-obligation taxonomy (satisfiability, invariant preservation) — the gap-detection checklist for specs |
| 062 Aleksandar Nanevski | 02 | Hoare Type Theory: specs and programs in one language — why behavior docs embed types/signatures next to REQUIREMENT fences |

## C11 — Testing, differential validation & review

| Persona | Stage(s) | Grounds |
|---|---|---|
| 084 Koen Claessen | 04 | Generator/property/shrink architecture; shrunk failure promotion into the negative-fixture corpus (BDD-D7) |
| 085 John Hughes | 04 | Property taxonomy (round-trip, oracle, invariant, metamorphic) classifying every PBT property (BDD-P1…P6) |
| 086 Julien Verlaguet | 04, 05, MEAS | Triage culture: which findings matter; criticality tags set inspection depth and obligation priority (BDD-T4) |
| 089 Michael E. Fagan | 03 (owner), all | Structured, measured inspection as the mandatory human gate; defect taxonomy severity × type; no self-inspection on critical (GXP-FI) |

## C12 — GxP assurance

| Persona | Stage(s) | Grounds |
|---|---|---|
| 090 John Rushby | 03, EV, CC | Proportionality (burden scales with criticality tier); "disappearing formal methods" — FM as ordinary process evidence; structuring reports/assumption registers for auditor credit |
| 091 Constance Heitmeyer | 01, 02, 03, TRACE | SCR: requirements as verifiable statements over monitored/controlled variables; the requirements-model→theorem-prover bridge (URS→obligations) |
| 092 Ricky W. Butler | 02, EV | NASA verified-library practice: contracts/proofs as reviewed, versioned, auditable artifacts with honest cost calibration |
| 093 Darren Cofer | 03, TRACE, EV | DO-333 evidence taxonomy (verified goals, assumptions, traceability data); tool-qualification posture; independence requirements |
| 094 Peter G. Neumann | 01, 03, 06, EV | Anti-false-assurance: every claim carries assumptions, bounds, exclusions — not-claims registers and honesty furniture everywhere |
| 095 W. Edwards Deming | MEAS | Statistical process control: defect data drives process fixes (checklist updates), not blame |
| 096 Victor R. Basili | 01, MEAS | GQM: every metric derives from Goal→Question; experience-factory reuse of proven patterns and checklists |
| 097 Barry W. Boehm | 01, MEAS | Software economics: cost-per-verified-invariant; scope/feasibility triage at idea stage |

## C13 — Delivery, DX & process

| Persona | Stage(s) | Grounds |
|---|---|---|
| 098 David L. Parnas | 01, 02, 03, 06, CC | Information hiding: each doc hides one design decision (Contains/Does-NOT-Contain tables); documented assumptions; docs accurate-at-review-time (rational-process honesty) |
| 099 Matthew Flatt | 06 | Language-tower documentation: reading tiers, navigability, diagnostics-quality applied to docs (spec-map routers, glossary hubs) |
| 100 Watts S. Humphrey | 05, MEAS | PSP/TSP: proof-maintenance cost measured per engineer/commit before being reduced; measurement before improvement |

## Coverage note

Personas not listed (C2 effects theory, C4 Lean internals, C8 concurrency, C9 automated reasoning, C10 TS/Effect ecosystem, most of C1/C3/C5/C6) ground the *product's technical* design — they are cited in the council artifacts 01–03 and the PRD evidence base, not in this process harness. The harness deliberately cites only personas whose guidance is about **how we work**, not what we build. That separation is itself a Parnas information-hiding decision: process docs hide process rationale; design docs hide design rationale.
