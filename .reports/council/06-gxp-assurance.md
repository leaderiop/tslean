# Effect Lean — GxP Assurance Case (Council Draft 06)

> **Document ID:** GXP-06 · **Version:** 0.2-baseline · **Date:** 2026-09-22 · **Status:** Baseline (post GXP-FI-02 inspection; records in .reports/review/)
> **Scope:** GxP operating model, requirements rigor, ALCOA+ evidence policy, audit trail & e-signatures, supplier/tool qualification, FMEA risk management, deviation/CAPA, change control, Fagan inspections, traceability scheme, evidence register, and assurance boundaries.
> **Basis:** PRD.md §7 (G1–G5), §17 (P3–P6), §28, §42, §52–54, §55–58, §79, §82, §90 (R1–R8), §95, §111–117. Committee: `.agents/` clusters C3, C5, C11–C13 personas listed below.

## Contributors

| Persona | File | Rationale for inclusion |
|---|---|---|
| Benjamin Werner | @.agents/021-benjamin-werner.md | Kernel-soundness discipline: the assurance case must separate what the Lean kernel guarantees from what the toolchain merely reports; audit kernel assumptions like the Coq kernel was audited. |
| Andrew W. Appel | @.agents/037-andrew-w-appel.md | Foundational PCC trust argument: trust only the kernel proof checker plus a stated IR/machine semantics; the extractor stays untrusted and must never be certified-by-assumption. |
| Gerwin Klein | @.agents/040-gerwin-klein.md | seL4 refinement precedent: proof that end-to-end correspondence claims (abstract spec → refined spec → implementation) are achievable at industrial scale, and how such evidence is organized for auditors. |
| Michael E. Fagan | @.agents/089-michael-e-fagan.md | Structured, measured inspection as the mandatory human gate beside proofs; defect measurement feeds the proof-maintenance KPIs. |
| John Rushby | @.agents/090-john-rushby.md | Formal methods in certification: how to structure verification reports and assumption registers so auditors grant credit; "disappearing formal methods" — FM as ordinary process evidence, not a parallel bureaucracy. |
| Constance Heitmeyer | @.agents/091-constance-heitmeyer.md | SCR requirements rigor: unambiguous, verifiable requirements modeled before proof generation; traceability from requirement to proof obligation. |
| Ricky W. Butler | @.agents/092-ricky-w-butler.md | NASA verified-library practice: `proof/Contracts/` as reviewed, versioned, auditable artifacts; honest calibration of cost and limitations. |
| Darren Cofer | @.agents/093-darren-cofer.md | DO-178C/DO-333 practice: tool-qualification thinking, evidence taxonomy, and independence requirements that the Effect Lean evidence set must mirror. |
| Peter G. Neumann | @.agents/094-peter-g-neumann.md | Anti-false-assurance editorial standard: every claim carries explicit assumptions, bounds, and exclusions; failure-taxonomy discipline behind §6 and the not-claims register (§12) of this document. |
| David L. Parnas | @.agents/098-david-l-parnas.md | Documented assumptions and the "rational design process" honesty rule: retro-fitted documentation must be accurate at review time, and each module hides one design decision. |

---

## 1. Purpose and Operating Principles

This document defines how Effect Lean earns and keeps the right to make verification claims under a GxP-grade (GAMP 5 / ALCOA+ / 21 CFR Part 11 / EU Annex 11 / DO-333-informed) assurance discipline. Two PRD principles anchor everything:

- **P4 — every proof must expose assumptions** (@.agents/098-david-l-parnas.md; PRD §17 P4): verified property, assumptions, external contracts, excluded behavior, generated model version, Lean toolchain version, source revision. This is the ALCOA+ "Complete" attribute in miniature and the seed of the assumption register (§13).
- **P5/P6 — proofs reproducible, testing mandatory** (PRD §17 P5–P6): CI-reproducible proofs from repo + pinned toolchain are the *only* accepted evidence currency; formal methods complement, never replace, testing (NIST position cited by the PRD; @.agents/090-john-rushby.md "disappearing formal methods").

Rushby's rule governs proportionality: the process burden scales with the criticality classification of the invariant (PRD §42: `critical | important | advisory | experimental`), never the other way around. Fagan's rule governs the human gate: measured inspection stays mandatory beside automated proof and PBT (@.agents/089-michael-e-fagan.md; PRD §17 P6).

### 1.1 Operating-model decisions

| ID | Decision | Grounding |
|---|---|---|
| GXP-OP-01 | The Effect Lean toolchain is treated as a **GAMP Category 5** system (custom application): it is bespoke software whose output is relied on as verification evidence, and the whole CSV lifecycle stays at Category 5. Each *verified-target deployment* — including every pilot project's configured deployment — validates its configuration-specific risk analysis, configuration testing, and IQ/OQ/PQ evidence, re-running OQ per deployment, on top of the qualified Cat-5 core; deployments are never down-scoped to a "Category 4 use" (Cat 4 denotes configured, not custom-coded, products). | GAMP 5 category semantics; toolchain is not purchased software. |
| GXP-OP-02 | Third-party components (Lean toolchain, Effect, `tsc`) are handled as **supplier-provided software** with documented supplier assessment; none is trusted by default (PRD §56 SEC-002). | §56 SEC-002, §57; @.agents/093-darren-cofer.md DO-333 tool-qualification posture. |
| GXP-OP-03 | Requirements rigor follows the **SCR method** (@.agents/091-constance-heitmeyer.md): each URS is a verifiable statement over defined monitored/controlled variables; acceptance criteria are checkable without interpretation. | SCR four-variable model; TAME-style bridging from requirements to theorem provers mirrors URS→Lean proof obligations. |
| GXP-OP-04 | The computer-system-validation (CSV) lifecycle maps onto Effect Lean development phases with **DP- phase gates** (IDs owned by the development-plan artifact): no phase exits without its IQ/OQ/PQ evidence class attached. | GAMP 5 V-model; PRD pilot phase structure. |
| GXP-OP-05 | Evidence taxonomy mirrors **DO-333 objectives** (@.agents/093-darren-cofer.md): verified goals, assumptions, and traceability data are first-class, reviewable artifacts — not console output. | DO-333 formal-method objectives; PRD §58 report. |

### 1.2 CSV lifecycle mapped to Effect Lean phases

The validation lifecycle maps onto the DP-gated development phases (IDs owned by the development-plan artifact). Each gate cannot pass without the evidence class of its qualification stage; evidence lands in the register (§11).

| CSV stage | Effect Lean content | Evidence class | Gate rule |
|---|---|---|---|
| URS | §2 of this document; per-project boundary declaration (§55) | URS records with SCR acceptance criteria | Requirements inspected (GXP-FI-00, §9); no unverifiable statement |
| FS | SCR-style requirements model + policy tiers (§42); feature files (BDD-) | Spec documents + inspection records | Every URS traced to ≥1 spec statement; policy defaults approved |
| DS | Architecture decisions (ARC-), extractor/IR design, contracts design (§117) | Design docs, decision records | Information-hiding boundaries reviewed (frontend / IR / backend each hide one decision); assumption documentation complete (P4) |
| IQ | Pinned install of Lean toolchain + dependencies; CI isolation (SEC-005, SEC-006) | Install records, lock-file hashes, smoke-corpus results | Clean-room install reproduces smoke corpus; hashes match lock |
| OQ | Policy enforcement (§42), proof-regression guard (§82), report generation (§58), extractor conformance | CI run records, injected-fault results | Injected regression on a critical invariant blocks merge; report schema validates |
| PQ | Pilot KPI gates (G5), client acceptance, §95 tripwire review | KPI evidence, client evidence pack | All critical KPIs at threshold; no §95 tripwire crossed; residual-risk acceptance signed per the §6 acceptance rule |

### 1.3 V-model: requirements ↔ design ↔ BDD ↔ verification reports

```mermaid
flowchart TB
    URS["URS — user requirements (GXP-URS, §2)"]
    FS["FS — functional spec: SCR-style requirements model + policy tiers (PRD §42)"]
    DS["DS — design spec: architecture decisions (ARC-), API contracts (API-)"]
    IMPL["Implementation: extractor, Effect IR, Lean backend, CI plumbing"]
    IQ["IQ — installation qualification: pinned toolchain, hash-locked deps (SEC-006)"]
    OQ["OQ — operational qualification: CI verification policies, proof regression guard (§82)"]
    PQ["PQ — performance/pilot qualification: KPI gates, client acceptance"]
    URS --> FS
    FS --> DS
    DS --> IMPL
    IMPL --> IQ
    IQ --> OQ
    OQ --> PQ
    URS -.->|"acceptance criteria verified as KPI evidence"| PQ
    FS -.->|"BDD feature scenarios (BDD-)"| OQ
    DS -.->|"Fagan inspection GXP-FI-00 (§9)"| IQ
```

Reading: the left descend (URS→FS→DS) *defines* what will be claimed; the right ascend (IQ→OQ→PQ) *demonstrates* each claim with evidence whose identifiers trace back across the dotted lines. PQ cannot close on a KPI whose URS acceptance criterion is unmet; OQ cannot close while any `critical` invariant policy (§42) is failing; IQ cannot close while dependency hashes are unpinned (PRD §52–53, SEC-006).

## 2. Requirements Rigor — URS

Per GXP-OP-03, each requirement below is written SCR-style: a single verifiable statement over identified variables, with a mechanical acceptance criterion. Derived from PRD goals G1–G5 (§7.1) plus the verification-workflow use case (§43, §58, §113). IDs are stable; integration cross-links them.

| ID | User requirement (SCR statement) | PRD anchor | Acceptance criterion (objective, testable) |
|---|---|---|---|
| GXP-URS-01 | The system shall produce machine-checked proofs for declared business invariants: money conservation, non-negative balances, authorization, idempotency, valid state transitions, resource lifecycle, protocol correctness. | §7.1 G1 | For a seeded pilot program, a Lean kernel accepts a theorem per declared `critical` invariant; `#print axioms` shows only the approved axiom base; report status = PROVEN per §58. |
| GXP-URS-02 | The system shall verify the existing TypeScript/Effect application in place; users shall not rewrite production code in Lean. | §7.1 G2 | Pilot verified units are the original `.ts` sources (revision-tracked). "Re-implementation" is defined mechanically: a `.lean` file outside `proof/Generated` + `proof/Proof` that declares application logic (executable `def`/`inductive`/`structure` mirroring `src/` logic, as opposed to stating or proving properties). CI counts re-implementations per run; the criterion passes iff the count is 0. |
| GXP-URS-03 | The generated Lean model shall preserve Effect-domain concepts (deferred effects, resources) at the chosen abstraction level rather than flattening to raw JS semantics. | §7.1 G3 | A concept-mapping table exists in the semantic-model document — each supported Effect concept bound to a named IR/Lean construct — and the model compiles with every entry resolving to a declared construct (baselined under GXP-FI-00/FI-02, §9); the differential suite (GXP-SQ-03 corpus; equivalence predicate: observable effect-trace equality between generated-model semantics and recorded Effect runtime behavior on the supported subset) is green in CI. |
| GXP-URS-04 | Verification shall integrate with ordinary development: Git, pull requests, CI, incremental changes, reproducible generation, IDE navigation. | §7.1 G4 | PR comment reports proven/regressed obligations (§113); `effect-lean check` completes in the local loop (§114); regeneration from a clean checkout is byte-deterministic for a pinned toolchain. |
| GXP-URS-05 | The system shall measure proof effort, proof maintenance, extraction success, verification time, proof coverage, and developer friction. | §7.1 G5 | KPI dashboard (KPI- artifact) renders all six metrics from CI-emitted data; no metric is hand-computed. |
| GXP-URS-06 | The system shall emit a verification report per verified target stating project, revisions, tool/Effect/TS/Lean versions, and per-invariant status (PROVEN / UNPROVEN / CONDITIONAL / EXCLUDED) with source location, proof file, assumptions, and external systems. | §58, §17 P4 | Report is generated by tooling (not hand-written), validated against schema `el-report/1` (specified by the verification-report artifact 03 §10; content fields per §58), and committed as evidence (§5, §11). |
| GXP-URS-07 | The system shall maintain an explicit, documented trust model distinguishing "Lean kernel checks theorem" from "Effect Lean reports verified". | §28, §57 | TCB document (§5; register entry §13) lists every trusted component; every report carries the distinction; no user-facing claim conflates the two. |
| GXP-URS-08 | Proofs shall be reproducible from repository + pinned toolchain. | §17 P5, §52–53 | A clean clone at recorded revision with locked toolchain re-checks every PROVEN theorem with exit 0. |
| GXP-URS-09 | A project shall declare its verified boundary and contract boundaries; reports shall separate proved implementation properties from assumed external properties. | §55 | Boundary declaration file exists per project; every report's `proved` and `assumed` sections are present, and their entries match the boundary declaration file exactly — each proved/assumed item traces to a declared boundary entry, and no report section contains an undeclared item. |
| GXP-URS-10 | Formal verification shall coexist with unit, integration, property-based, and end-to-end testing, and production observability; no test is removed because a proof exists. | §17 P6 | CI contains both proof jobs and test jobs; removal of a test suite requires change-control record (§8). |
| GXP-URS-11 | Specification changes shall be visible and distinct from implementation changes in review; critical spec changes require explicit reviewer approval. | §115–116 | PR metadata emits `Specification changed: YES/NO` (and contract/proof/generated-model flags); critical spec change without approval fails the PR gate. |
| GXP-URS-12 | A previously PROVEN invariant that becomes UNPROVEN shall fail CI under mandatory policy. | §82, §42 | Injected regression on a `critical` invariant blocks merge; the deviation/CAPA flow (§7) opens a record automatically. |

### 2.1 SCR requirements model (pilot seed)

Following the SCR four-variable discipline (@.agents/091-constance-heitmeyer.md), the pilot's requirements model identifies the monitored and controlled quantities the URS statements quantify over. This table is the vocabulary contract between URS, spec authors, and proof obligations — the same bridge SCR's TAME work built from requirements models to theorem provers.

| ID | Variable class | Variable | Definition source |
|---|---|---|---|
| GXP-RM-01 | Monitored | Source program text + revision (`src/**`, git SHA) | §58 report inputs; §112 impact analysis |
| GXP-RM-02 | Monitored | Effect runtime version + adapter mode | §53 version strategy |
| GXP-RM-03 | Monitored | Toolchain lock hashes (Lean, TS, effect-lean) | §52–53, SEC-006 |
| GXP-RM-04 | Monitored | External contract versions (Database, PaymentGateway, …) | §27, §117 |
| GXP-RM-05 | Controlled | Invariant status ∈ {PROVEN, UNPROVEN, CONDITIONAL, EXCLUDED} | §58 |
| GXP-RM-06 | Controlled | Policy tier per invariant ∈ {critical, important, advisory, experimental} | §42 |
| GXP-RM-07 | Controlled | Verification report (schema `el-report/1`) | Content fields per §58; schema `el-report/1` specified by artifact 03 §10 and registered here |
| GXP-RM-08 | Controlled | Verification boundary declaration | §55 |

Mode classes (SCR) for the pilot: `NORMAL` (all proofs re-checked green), `REGRESSION` (≥1 critical invariant UNPROVEN — CI fails, §82), `DRIFT` (dependency/contract version changed without re-qualification — claims quarantined). Each mode has a defined entry condition over GXP-RM-01..04 and a defined behavior over GXP-RM-05..08; mechanical consistency checking of these tables is the SCR-toolset discipline this project reproduces with the CI pipeline.



---

## 3. ALCOA+ — Data Integrity Applied to Verification Evidence

ALCOA+ attribute → concrete Effect Lean artifact policy. Everything below assumes git as the record system (P3's `proof/` layout keeps generated and human artifacts separable; PRD §17 P3).

| ID | Attribute | Meaning for verification evidence | Concrete policy |
|---|---|---|---|
| GXP-DI-01 | **Attributable** | Every claim is tied to who produced/approved it. | Author = git commit author (signed commits); approver = PR review approval with identity; CI evidence tagged with run URL, runner, and trigger event ID. Anonymous or shared accounts prohibited on `proof/Spec` and `proof/Proof`. |
| GXP-DI-02 | **Legible** | Records readable now and later, by humans and machines. | Verification reports are schema-versioned JSON + rendered Markdown (`el-report/1` schema per artifact 03 §10; content fields per §58); Lean proofs are plain text; source-mapped diagnostics reference `src/...:L-C` locations. No binary-only evidence. |
| GXP-DI-03 | **Contemporaneous** | Recorded when the activity happens. | Evidence is emitted by CI at commit/PR time; back-filled or hand-edited reports are invalid; late-changing fields (e.g., review decision) append, never rewrite. |
| GXP-DI-04 | **Original** | First-capture record, or certified true copy. | Raw CI job logs and kernel exit records are the originals; the §58 report is a derived view linking to originals; regeneration allowed only via the pinned pipeline, producing a new dated record. |
| GXP-DI-05 | **Accurate** | Correct, complete, reflecting what actually happened. | Counts (proven/unproven/conditional/excluded) computed by the tool from kernel results; `PROVEN` only when the Lean kernel accepted the theorem (§57 distinction); no manual status override. |
| GXP-DI-06 | **Complete** | All data including repeats and retries — nothing silently dropped. | Report must enumerate *all* declared invariants including EXCLUDED (§58, §55); a failed re-check appends, not replaces; excluded items carry the exclusion reason. |
| GXP-DI-07 | **Consistent** | Same format/sequence across records and runs. | Single report schema across runs and projects; invariant IDs stable across runs; schema version bump is a change-control event (§8). |
| GXP-DI-08 | **Enduring** | Recorded on controlled media for the full retention period. | Evidence committed to the repository (`evidence/` tree, §11) — survives tool/vendor churn because it is plain text + hashes; retention per §11. |
| GXP-DI-09 | **Available** | Retrievable for review/audit on demand. | PR-comment surfacing (§113); client-facing evidence pack export; index in the document/evidence register (§11). |

Toolchain integrity underpins all nine attributes: the Lean toolchain and all dependencies are hash-pinned (§52–53, SEC-006), so "the tool that produced this evidence" is a verifiable statement, not folklore.

---

## 4. Audit Trail & E-Signature Policy (21 CFR Part 11 / EU Annex 11)

Regulatory expectation → Effect Lean control. The signature semantic used throughout: an approval is a **signed, attributed, immutable record that a named human reviewed a named artifact revision and accepted a stated meaning** (@.agents/093-darren-cofer.md independence discipline).

| ID | Expectation (Part 11 / Annex 11) | Effect Lean control | Evidence artifact |
|---|---|---|---|
| GXP-AT-01 | Secure, computer-generated, time-stamped audit trail that does not obscure previous values | Git history on `proof/`, specs, contracts, policy files; PR timeline; CI run records. Force-push and history rewrite blocked on protected branches. | Commit graph + PR audit events |
| GXP-AT-02 | Record retention and retrieval for the full retention period | Evidence tree committed in-repo + exported archive (§11); plain-text/hash formats for endurance (GXP-DI-08) | `evidence/` tree, register index |
| GXP-AT-03 | E-signature composed of signer name, date/time, and meaning | Signed commits (author identity); PR approval records reviewer, timestamp, and review scope; signing key fingerprint recorded | Signed commits; approval metadata |
| GXP-AT-04 | Signatures linked to their records and unable to be excised or copied | Signature commits reference artifact content hashes (report hash, toolchain lock hash, source revision) — copying to another revision fails verification | Hash-linked signature records |
| GXP-AT-05 | System access control, authority checks | Branch protection; CI isolation (SEC-005); policy tiers (§42) gate which approvals suffice per classification | Branch rules; CI config |
| GXP-AT-06 | Validation of systems that create/modify/retain records | This CSV lifecycle (§1); the Effect Lean toolchain itself qualified (GXP-SQ-06) | IQ/OQ/PQ evidence |
| GXP-AT-07 | Human-readable and electronic copies for inspection | §58 report exported as Markdown/JSON evidence pack | Client/auditor evidence pack |
| GXP-AT-08 | Openness to inspection by authorities | Evidence pack is self-contained: reports + pinned toolchain hashes + reproduction instructions (P5) | Reproduction runbook |
| GXP-AT-09 | Approval for critical specification changes | Critical spec change (§116) requires explicit reviewer approval recorded before merge; unapproved ⇒ CI gate fails | Spec-approval record |
| GXP-AT-10 | External-contract version changes are controlled records | Contracts versioned like code (§117); proof pinned to contract major version; v1→v2 dependency never silently valid | Contract change record |

**Proof approvals and spec changes specifically.** A "verified" claim is approved only when: (a) the theorem is kernel-accepted at the recorded revision (§57); (b) the §58 report lists assumptions/contracts/exclusions (P4); (c) a reviewer approved with scope `spec+proof` when the spec changed, or `proof-only` otherwise (§115 distinction is mandatory metadata, not a nicety). The §116 anti-pattern — implementation fails proof → weaken spec → proof succeeds — is treated as a *signature-event*: spec changes on `critical` invariants always require the higher-scope approval and appear in the PR verification summary.

---

## 5. Supplier & Tool Qualification

Qualification follows the DO-333 principle (@.agents/093-darren-cofer.md): a tool needs qualification **to the degree its output is not independently checked**. The Lean kernel is the counter-example that anchors the whole table — its *acceptance* of a proof *is* the independent check, so the assurance weight sits on qualifying it as a trusted component, not on re-verifying it (@.agents/037-andrew-w-appel.md).

**Kernel-trust argument (Werner/Appel).** Following foundational PCC (@.agents/037-andrew-w-appel.md), the final claim "invariant holds of the generated model" reduces to: *the Lean kernel accepted a proof term whose statement mentions only the declared IR semantics and the approved axiom base*. Everything upstream (extractor, tactic automation, spec authoring) is untrusted optimization of what gets checked. The kernel-trust conditions are: (1) pinned kernel version with tracked known-issue list; (2) axiom discipline — `#print axioms` on every PROVEN theorem must resolve only to the approved base (Appel: "state soundness relative to a small axiom base"); (3) no `sorry`/`native_decide`-class escapes in `critical` proofs; (4) kernel-absorption discipline per @.agents/021-benjamin-werner.md — new kernel features are treated as risk events requiring requalification, mirroring how Coq's kernel absorbed decades of features without relaxing its checker contract. Proof-irrelevance / proof-erasure results (Werner 2008) justify that generated model extraction does not inherit proof-term pathologies. Elaborator/tactic trust follows the same rule: untrusted for soundness (the kernel re-checks the proof term it produces), trusted only for availability and elaboration quality-of-implementation; the one soundness-relevant toolchain surface the kernel cannot re-check — `native_decide`'s kernel-side evaluation — is already banned in `critical` proofs by condition (3).

**Certification precedent (Klein).** seL4 demonstrated that a three-level refinement claim — abstract spec → executable spec → implementation, all machine-checked and repository-organized for external audit (@.agents/040-gerwin-klein.md) — is achievable and, critically, *maintainable*. It is the existence proof that PRD §29's Level 1→2→3 correspondence ladder can carry certification-grade credit, and its `l4v` repository practice (session structure, refinement frameworks, monadic hoare logic) is the template for organizing `proof/` so auditors can navigate.

| ID | Component | GAMP role | Trust role (PRD §57 TCB) | Qualification approach | Ongoing controls |
|---|---|---|---|---|---|
| GXP-SQ-01 | Lean kernel | Supplier, trusted core | **Trusted checker** — the final arbiter | Version pinning; known-issue review at each upgrade; axiom-base declaration per project; kernel feature changes trigger requalification | Upgrade = change-control event; axiom audit in CI; regression corpus of accepted/rejected proofs |
| GXP-SQ-02 | Lean toolchain (compiler, elaborator, stdlib/Mathlib) | Supplier | Trusted for availability/QoI only (build, elaboration quality); **untrusted for soundness** — elaborator/tactics are producers whose proof terms the kernel re-checks, so they stay off the TCB (PRD §57 minimization) | Pin exact versions + hashes (SEC-006); smoke corpus at install (IQ); track upstream breaking releases | Hash lock file in every evidence record; periodic re-pin review |
| GXP-SQ-03 | Effect runtime & API | Supplier, semantics source | Defines semantics being modeled — correctness of the *claim* depends on it, but not kernel-trusted | Version-specific adapters (§53); differential testing of IR semantics vs observed runtime behavior on the supported subset; documented subset | Effect version pinned per project; adapter qualification suite per version |
| GXP-SQ-04 | TypeScript compiler (`tsc`) | Supplier, analysis input | Type information feeding extraction (§57) | Pin version; snapshot tests of type/AST surfaces used by the extractor on the supported subset | Version compatibility matrix; upgrade triggers extractor conformance suite |
| GXP-SQ-05 | Effect Lean extractor + IR | **Category 5 custom** (GXP-OP-01) | Untrusted producer — output is only as good as the kernel check plus correspondence (§28) | Fagan-inspected code (§9); conformance suite over supported-subset corpus; differential translation tests; source-map fidelity checks; SEC-001 (no app-code execution during extraction) verified in OQ | Defect metrics from inspections feed KPI; every unsoundness report = CAPA (§7) |
| GXP-SQ-06 | Effect Lean as a validated system | Cat-5 system of record | Produces the evidence itself (GXP-AT-06) | Full CSV: URS (§2) → IQ (pinned install) → OQ (policy enforcement, §42, §82) → PQ (pilot KPIs) | Periodic review (§11); revalidation on major change |
| GXP-SQ-07 | External contracts (`proof/Contracts/`) | Hand-authored verified library | Assumed-by-proof models of external systems (SEC-003) | Treated as reviewed, versioned, auditable artifacts per NASA verified-library practice (@.agents/092-ricky-w-butler.md): Fagan inspection + kernel-checked statements + versioned compatibility (§117) | Contract major-version bump forces dependent-proof re-approval (GXP-AT-10) |
| GXP-SQ-08 | CI infrastructure | Category 1 | Runs the pipeline | Isolated verification environments (SEC-005); reproducible runners; access control | Runner config in-repo; drift check against lock files |

---

## 6. Risk Management — FMEA (ICH Q9 style)

Scores: Severity (S), Occurrence (O), Detection difficulty (D) ∈ 1–10 (10 = worst/hardest to detect). RPN = S×O×D. Action threshold: RPN ≥ 100 **or** S ≥ 8 regardless of RPN. The action threshold applies to **pre-mitigation** scores; residuals are re-scored post-mitigation. A residual with RPN ≥ 100 or S ≥ 8 cannot be recorded as plain "accepted": it requires either further mitigation or a formal **accepted-with-controls** record stating (a) a named executive risk owner, (b) the documented compensating controls, and (c) a re-audit date; the record is reviewed at every phase gate (§1.2) and re-signed at PQ ("residual-risk acceptance signed"). GXP-FM-01/05/09/10 carry such records below. Seeded from PRD §90 R1–R8; GXP-FM-09/10 are TCB/integrity risks grounded in §57 and §116 that the register implies but does not enumerate.

| ID | Failure mode (risk seed) | Potential effect | S | Cause | O | Current controls | D | RPN | Mitigation (owner) | Residual S/O/D/RPN |
|---|---|---|---|---|---|---|---|---|---|---|
| GXP-FM-01 | Semantic mismatch: generated model diverges from actual Effect runtime (R1) | Proofs of the wrong model; false assurance | 10 | Unsound extraction; subset leakage; missing effect semantics | 5 | Restricted subset; explicit IR semantics; differential testing; source maps; transparent trust model (§90 R1) | 6 | 300 | Formal correspondence program per §29 L1→L2→L3 (@.agents/040-gerwin-klein.md refinement discipline); differential-test gate in OQ (Extract/Vf team) | 10/3/3 = 270 → drives §29 investment. **Accepted-with-controls**: executive risk owner `<sponsor>`; compensating controls: §29 correspondence program + OQ differential-test gate + PQ closure bar on Level-1-only `critical` claims (§14); re-audit: `<date-placeholder>` |
| GXP-FM-02 | Scope explosion: subset creep stalls delivery (R2) | Business value never lands | 6 | "Support everything" pressure | 6 | Sequential subset tiers; pilot scope freeze | 3 | 108 | Subset changes only via change control with KPI impact note (Product) | 6/3/2 = 36 |
| GXP-FM-03 | Proof maintenance cost exceeds value (R3) | Erodes ROI; proofs abandoned | 6 | Brittle theorems over generated models | 6 | Maintenance measured from day one (G5, KPI) | 4 | 144 | Proof-resilience target (§83): refactor → theorem survives with minimal edits; inspection defect data feeds effort KPIs (Proof lead) | 6/4/2 = 48 |
| GXP-FM-04 | Weak developer adoption (R4) | System bypassed; claims lapse | 5 | Lean perceived inaccessible | 5 | Source-level diagnostics; automation; VS Code; training (§90 R4) | 3 | 75 | `effect-lean check` loop (§114) as the only required interface; DX KPI monitored (DX owner) | 5/3/2 = 30 |
| GXP-FM-05 | False assurance: "verified" read as "everything correct" (R5) | Business decisions on overstated claims | 10 | Report illiteracy; marketing drift | 4 | §58 report fields (model, assumptions, contracts, exclusions); §55 boundaries | 4 | 160 | Not-claims list (§12) mandatory in every report and client deck; kernel-vs-report distinction enforced in tooling (§57) (QA) | 10/2/2 = 40. **Accepted-with-controls**: executive risk owner `<sponsor>`; compensating controls: not-claims list (§12) in every report/deck + kernel-vs-report distinction enforced in tooling (§57); re-audit: `<date-placeholder>` |
| GXP-FM-06 | Effect API evolution breaks extractor (R6) | Verification outage; stale claims | 7 | Effect major versions | 6 | Version adapters; stable IR (§53) | 3 | 126 | Adapter qualification suite per Effect version (GXP-SQ-03); compatibility matrix published (Extract team) | 7/3/2 = 42 |
| GXP-FM-07 | CI performance degrades loop (R7) | Friction; verification skipped | 5 | Proof-check time growth | 6 | Incremental builds; caching; modular proofs (§90 R7) | 3 | 90 | Proof-size/CI-time KPIs with alert thresholds; parallel CI (CI owner) | 5/4/2 = 40 |
| GXP-FM-08 | Weak commercial demand (R8) | Program canceled despite technical success | 7 | Value unproven to clients | 5 | Commercial validation as explicit pilot KPI (§90 R8) | 3 | 105 | Pilot gate reviews KPI evidence before productization (Sponsor) | 7/3/2 = 42 |
| GXP-FM-09 | Kernel/toolchain soundness escape (§57; beyond R1–R8) | All PROVEN claims invalid retroactively | 10 | Kernel bug; misuse of axiom escapes | 2 | Pinned versions; axiom audit; no `sorry` in critical proofs | 9 | 180 | Known-issue watch per release; upgrade requalification (GXP-SQ-01); incident runbook to re-check corpus on disclosed kernel bug (Kernel steward) | 10/2/7 = 140. **Accepted-with-controls** (detection is inherently hard — hence trusted, audited, and versioned, not re-implemented): executive risk owner `<sponsor>`; compensating controls: GXP-SQ-01 known-issue watch + upgrade requalification + incident runbook; re-audit: `<date-placeholder>` |
| GXP-FM-10 | Specification weakening to make proofs pass (§116) | Invariants silently hollowed out | 9 | Schedule pressure; proof gaming | 4 | Spec-change flags in PR (§115); visible diffs | 7 | 252 | Critical spec change ⇒ dual approval + CAPA record (GXP-AT-09); spec-diff highlighted in verification summary (QA + Reviewers) | 9/2/3 = 54. **Accepted-with-controls**: executive risk owner `<sponsor>`; compensating controls: dual approval + CAPA on critical spec change (GXP-AT-09) + spec-diff highlighted in verification summary; re-audit: `<date-placeholder>` |

---

## 7. Deviation & CAPA Workflow

Triggers: CI failure under policy (§42), proof regression PROVEN→UNPROVEN (§82 — CI must fail under mandatory policy; the regression *is* a deviation record, auto-opened), inspection defects (§9), qualification failures (§5), audit findings.

```mermaid
flowchart TD
    T["Trigger: policy CI failure (§42), proof regression PROVEN to UNPROVEN (§82), inspection defect (§9), qualification or audit finding"] --> I["Deviation intake: auto-record with CI evidence, revision, classification tier (§42)"]
    I --> C{"Planned deviation with no GxP impact?"}
    C -->|"yes"| PC["Record as planned deviation with rationale; QA signs; close"]
    C -->|"no"| CO["Containment: block merge under mandatory policy; quarantine affected claims"]
    CO --> IA["Impact assessment: changed source to affected IR nodes to theorem dependencies (§112); list claims to quarantine"]
    IA --> RC{"Root cause identified?"}
    RC -->|"no"| INV["Investigation: Fagan inspection of touched spec/proof (§9), differential tests, extractor repro"]
    INV --> RC
    RC -->|"yes"| CL["Classify cause: human defect, tool defect (GXP-SQ-05), spec drift, contract drift (§117), dependency change (R6)"]
    CL --> CA["Corrective action via change control (§8): fix implementation, proof, or spec; critical spec change needs dual approval (GXP-AT-09)"]
    CA --> PA["Preventive action: checklist/inspection update, extractor fix, policy tightening, contract version bump"]
    PA --> EC["Effectiveness check: N consecutive clean CI runs incl. the guarded invariants across M merged PRs"]
    EC -->|"ineffective"| IA
    EC -->|"effective"| CLS["Closure: e-signed record (GXP-AT-03), evidence committed (§11), claims reinstated only after kernel re-check"]
```

Proof-regression specifics (§82): a PROVEN→UNPROVEN transition on a `critical` invariant can never be closed by policy edits; closure requires either (a) implementation fix and kernel re-acceptance, or (b) a *specification* change processed as a spec-approval event (§115–116) with its own CAPA record. Refactoring-induced breakage is analyzed against the proof-resilience target (§83) and feeds GXP-FM-03 data.

CAPA/deviation record format (one YAML record per deviation, committed per GXP-DR-05):

```yaml
capa: GXP-CAPA-2026-0003
opened: 2026-09-22
trigger: proof-regression            # policy-ci-failure | proof-regression | inspection | qualification | audit
invariant: PaymentIdempotency
classification: critical             # per §42 tier
transition: "PROVEN -> UNPROVEN"     # §82 evidence
containment:
  mergeBlocked: true
  claimsQuarantined: [PaymentIdempotency]
impactAssessment:
  sourceChange: "src/payment.ts:42"
  affectedIrNodes: 2
  theoremDependencies: 3             # §112 closure
rootCause:
  category: implementation-defect    # implementation-defect | tool-defect | spec-weakening | contract-drift | dependency-change
  description: "charge call moved before existence check during refactor"
correctiveAction:
  changeControl: "PR #104"
  kernelRecheck: "PROVEN @ rev <sha>"
preventiveAction:
  inspectionChecklist: "add ordering hazard item to GXP-FI-02 checklist"
effectivenessCheck:
  cleanRuns: 10                      # required: N clean CI runs incl. guarded invariants
  mergedPrs: 5
closure:
  signedBy: <identity>
  evidence: GXP-EV-2026-0011
```


---

## 8. Change Control — source change → re-verification → impact assessment

Every change to sources, specs, contracts, policies, or the toolchain passes one controlled pipeline (PRD §112, §115, §117):

```mermaid
flowchart LR
    SC["Change proposed: code, spec, contract, policy, or toolchain"] --> IA["Impact analysis: affected IR nodes, theorem dependency closure, boundary/contract exposure (§112)"]
    IA --> RV["Review triage with mandatory flags (§115): Specification changed? Contract changed? Proof changed? Generated model changed?"]
    RV --> POL{"Policy evaluation (§42)"}
    POL -->|"critical: must-pass / new unverified critical code fails"| RE["Re-verify changed + dependent obligations; kernel re-check; report regenerated (§58)"]
    POL -->|"important/advisory"| RE2["Re-verify; warnings allowed per policy"]
    POL -->|"experimental"| RE3["Verify; results advisory, quarantined from claims"]
    RE --> SIG{"Approval routing"}
    RE2 --> SIG
    RE3 --> SIG
    SIG -->|"spec or contract changed"| DUA["Dual approval + spec-approval record (GXP-AT-09, GXP-AT-10)"]
    SIG -->|"proof/implementation only"| APP["Standard review approval"]
    DUA --> EV["Evidence commit: new §58 report + hashes + signatures (§11)"]
    APP --> EV
    EV --> KPI["KPI/update feed: regression counts, maintenance cost, coverage (G5)"]
```

Rules: (1) PR verification summary states `N proofs unaffected / M regenerated / K failed` (§112) plus the §115 flags; (2) a failing PR surfaces the source-level reason (§113), and its fix path is the normal developer loop (§114) — the GxP layer adds approval routing, not extra ceremonies (Rushby: disappearing formal methods, @.agents/090-john-rushby.md); (3) toolchain/Effect/TS version bumps are change-control items with qualification hooks (GXP-SQ-01..04); (4) contract major-version changes never silently validate dependent proofs (§117).

---

## 9. Fagan Inspection Protocol (feature files, specs, proofs)

Structured, measured inspection is the mandatory human gate beside proofs and PBT (@.agents/089-michael-e-fagan.md; PRD §17 P6). It applies to: URS/requirement statements and design decision records (GXP-FI-00), BDD feature files, `proof/Spec` specifications, external contracts, hand-authored proofs, and the §58 report content. Inspection-defect data feeds the proof-maintenance KPIs (G5) — the measurement discipline is inseparable from the meeting discipline.

**Roles** (no self-inspection): Author, Moderator (runs process, owns metrics), Reader (paraphrases artifact line-by-line), Recorder (logs defects), plus a Formal-methods reviewer when specs/proofs are in scope (checks assumption completeness per P4 and correspondence framing per §28).

| ID | Gate | Entry criteria | Exit criteria |
|---|---|---|---|
| GXP-FI-00 | URS & design inspection | URS statements SCR-formed (§2); design decisions documented (ARC-* design + API-* design elements, §1.2 DS row) | Every acceptance criterion mechanically checkable; every URS traced to ≥1 FR; design boundaries reviewed; metrics logged |
| GXP-FI-01 | Feature file inspection | Feature references URS IDs; scenario preconditions executable; examples concrete | All scenarios map to ≥1 URS; ambiguity defects closed or deferred via change control; metrics logged |
| GXP-FI-02 | Specification inspection | Spec compiles; assumptions/contracts/exclusions declared (P4); classification tier set (§42) | Every proof obligation traces to a spec statement; assumption list complete against §55 boundaries; spec-approval record drafted (GXP-AT-09) |
| GXP-FI-03 | Proof inspection | Kernel accepts; `#print axioms` within approved base; report fields auto-filled | No unjustified lemma weakening; proof resilient to declared refactor classes (§83 spot-check); approved with scope `spec+proof` or `proof-only` (§115) |
| GXP-FI-04 | Contract inspection (Contracts/) | Contract versioned (§117); statements kernel-checked | Version compatibility documented; dependents enumerated; approver signs contract change record |

**Process:** Planning → Overview → Preparation (offline, rate-limited) → Inspection meeting (defect *identification*, not solution — Fagan's rule) → Rework → Follow-up. Defects are classified by severity (major = would invalidate a claim; minor = clarity/maintenance) and type (omission, incorrect fact, ambiguity, inconsistency, extraneous) and counted for process control.

Defect log format (one file per inspection, committed with the evidence):

```yaml
inspection: GXP-FI-02
artifact: proof/Spec/PaymentIdempotency.lean
revision: 8a31f6c
date: 2026-09-22
moderator: <identity>
attendees: [<identity>, <identity>]
urs: [GXP-URS-01, GXP-URS-06]
defects:
  - id: D-01
    location: "proof/Spec/PaymentIdempotency.lean:41"
    severity: major        # major | minor
    type: omission          # omission | incorrect | ambiguous | inconsistent | extraneous
    description: "Idempotency window stated as unbounded; PaymentGateway contract v2 bounds it to 24h (PRD §117)."
    action: "Scope spec to contract v2 window; flag dependent proofs; spec-approval required."
    owner: <identity>
    status: open            # open | reworked | verified | deferred-by-change-control
metrics:
  loc: 210
  prep_hours: 4.5
  meeting_hours: 1.5
  defects_major: 1
  defects_minor: 3
  defect_density: 19.0      # defects/KLOC, feeds KPI trend
```

---

## 10. Traceability Scheme — URS → FR → DS → BDD → KPI → Evidence

The full ID chain (integration will render the master matrix; prefixes per council ID contract):

```mermaid
flowchart LR
    U["URS: GXP-URS-nn (this doc, §2)"] --> F["FR: functional requirements (API-* requirement-level rows)"]
    F --> D["DS: design elements (ARC-* design decisions + API-* design elements)"]
    D --> B["BDD: scenario IDs (BDD-S*) — living documentation"]
    B --> K["KPI: KPI-nn — measured acceptance"]
    K --> E["Evidence: EV:* tags + GXP-EV-yyyy-nnnn records — committed §58 reports, CI logs, signatures (§11)"]
    E -.->|"audit closure"| U
```

Rules: (1) forward completeness — every URS has ≥1 FR; every FR ≥1 BDD scenario; (2) backward validity — every FR node and every BDD scenario carries an explicit `urs` backlink, and the matrix build fails on asymmetry: each backlink must mirror the referenced URS row's forward links (GXP-FI-00/FI-01 enforce; the link table below is normalized into first-class nodes, not bare string arrays); (3) KPI rows carry the URS acceptance criterion they measure (no orphan metrics); (4) evidence rows are hash-linked to the exact revision (GXP-AT-04). Invariant-level chain: PRD §87's Requirement → Specification → Source Implementation → Effect IR → Lean theorem → Proof-result spine is carried per invariant by the `invariants` records, using PRD §88's data-model fields. Example filled row (foreign IDs illustrative):

| URS | FR | DS | BDD scenario | KPI | Evidence |
|---|---|---|---|---|---|
| GXP-URS-01 (idempotency proof, §7.1 G1) | API-TAC-01 (requirement-level): "charge endpoint idempotent over retry window" | ARC-C4 + API-TAC-02 design element: model retry window as contract v2 parameter | BDD-S02: "duplicate charge within window is a no-op" | KPI-02: proof coverage — critical invariants machine-checked 8/8 (sorryAx-free, ≥ 0.90) | GXP-EV-2026-0007 (EV:invariant-report): el-report/1 report @ rev 8a31f6c, kernel-accepted `Proof/PaymentIdempotency.lean`, contract `PaymentGateway v2` in assumptions (§58) |

Master traceability-matrix data model (single source for the integrated site):

```json
{
  "tmVersion": "1.1.0",
  "artifact": "06-gxp-assurance",
  "generatedAt": "2026-09-22",
  "invariants": [
    {
      "id": "PaymentIdempotency",
      "name": "Charge endpoint idempotent over retry window",
      "description": "Duplicate charge calls within the contract v2 retry window are no-ops.",
      "businessOwner": "<identity>",
      "sourceLocations": ["src/payment.ts:42"],
      "irNode": "IR.Payment.charge",
      "formalSpecification": "proof/Spec/PaymentIdempotency.lean:31",
      "dependencies": ["PaymentGateway.contract@v2"],
      "assumptions": ["GXP-AR-04"],
      "proofFile": "proof/Proof/PaymentIdempotency.lean",
      "status": "PROVEN",
      "lastVerifiedRevision": "8a31f6c"
    }
  ],
  "requirements": [
    {
      "id": "GXP-URS-01",
      "statement": "Machine-checked proofs for declared business invariants",
      "source": "PRD §7.1 G1",
      "classification": "critical",
      "owner": "QA council",
      "acceptance": "Kernel-accepted theorem per critical invariant; axiom base approved; status PROVEN per §58",
      "invariants": ["PaymentIdempotency"],
      "links": {
        "fr": ["API-TAC-01"],
        "ds": ["ARC-C4", "API-TAC-02"],
        "bdd": ["BDD-S02"],
        "kpi": ["KPI-02"],
        "evidence": ["GXP-EV-2026-0007"]
      },
      "status": "verified",
      "reviewDue": "2026-12-22"
    }
  ],
  "frs": [
    {
      "id": "API-TAC-01",
      "statement": "charge endpoint idempotent over retry window",
      "urs": ["GXP-URS-01"],
      "ds": ["API-TAC-02"],
      "bdd": ["BDD-S02"]
    }
  ],
  "bddScenarios": [
    {
      "id": "BDD-S02",
      "urs": ["GXP-URS-01"],
      "fr": ["API-TAC-01"]
    }
  ],
  "evidence": [
    {
      "id": "GXP-EV-2026-0007",
      "type": "verification-report",
      "tag": "EV:invariant-report",
      "path": "evidence/2026/GXP-EV-2026-0007-payment-idempotency/",
      "reportSchema": "el-report/1",
      "sourceRevision": "8a31f6c",
      "toolchainLock": "sha256:…",
      "leanVersion": "pinned-vX",
      "signatures": [{"who": "<identity>", "scope": "spec+proof", "date": "2026-09-22"}],
      "retentionUntil": "2031-09-22"
    }
  ]
}
```

---

## 11. Document & Evidence Register

Naming conventions: evidence IDs `GXP-EV-<year>-<seq4>`; CAPA/deviation record IDs `GXP-CAPA-<year>-<seq4>` (§7), sequenced by QA — year-scoped, monotonic, never reused — and stored per GXP-DR-05; evidence path `evidence/<year>/<id>-<slug>/` containing `report.json`, `report.md`, `ci-run.log`, `toolchain.lock` (hashes per SEC-006), `signatures.yaml`. Documents: council artifacts keep their given names (`NN-<slug>.md`); project docs follow PRD §79's required list — the supported-subset document is flagged mandatory-first (§79).

| ID | Record class | Medium & location | Retention | Periodic review |
|---|---|---|---|---|
| GXP-DR-01 | Verification reports (§58) + raw CI logs | In-repo `evidence/`; exported evidence pack | Project life + 5 years (contract-driven; adjust per client agreement) | Trigger-based: §111 events (below) + annual sweep |
| GXP-DR-02 | Specs, proofs, contracts (`proof/Spec`, `proof/Proof`, `proof/Contracts`) | In-repo, versioned like code (§117) | Life of repo; contract history never pruned | Per §111 triggers: business-requirement change, external-contract change, Effect version change, verification-boundary change |
| GXP-DR-03 | Inspection records + defect metrics (§9) | In-repo `inspections/` | Project life + 5 years | Quarterly metric trend review (feeds GXP-FM-03, KPI) |
| GXP-DR-04 | Qualification records (GXP-SQ-01..08) | `qualification/` + lock files | Life of toolchain version in use + archive after supersession | At every toolchain/Effect/TS upgrade |
| GXP-DR-05 | CAPA/deviation records (§7) | `evidence/capa/` | Project life + 5 years | Open-CAPA review at each phase gate (DP- gates) |
| GXP-DR-06 | Trust model, TCB, assumption register (§13, §57) | `assurance/` docs | Current-only with history in git | Each boundary or contract change; audit-triggered |
| GXP-DR-07 | PRD §79 documentation set (Getting Started … Soundness/Trust Model, Client Verification Report Guide) | `docs/` | Current-only | Release review; supported-subset doc re-validated each subset change (GXP-FM-02 gate) |

Periodic review is trigger-based first (§111's four events), calendar-based second — Rushby's proportionality: the register exists so nothing is "forgotten technical artifact" (§111), not to generate paperwork.

---

## 12. Boundaries & Honesty — what this assurance case does NOT claim

Neumann's editorial rule (@.agents/094-peter-g-neumann.md): state assumptions, bounds, and exclusions explicitly, because overstated assurance is itself a failure mode (GXP-FM-05). Parnas's rule (@.agents/098-david-l-parnas.md): the design process will not actually be rational-linear; the documents must nonetheless be accurate *now*, and retro-fitted honestly. These are binding not-claims attached to every report:

| ID | This assurance case does NOT claim… | Because | Grounding |
|---|---|---|---|
| GXP-NB-01 | …that "verified" means the entire application is correct | PROVEN = kernel-checked theorem about the *generated model*; kernel-checks vs toolchain-reports is preserved in every artifact | §28, §57; @.agents/037-andrew-w-appel.md foundational posture |
| GXP-NB-02 | …that model properties transfer to the actual runtime | `property(model(program))` ≠ `property(actual_runtime(program))` until correspondence is established to the claimed level | §28; R1/GXP-FM-01; @.agents/040-gerwin-klein.md refinement ladder as the closure path |
| GXP-NB-03 | …that external systems behave as contracts assume | Contracts (Database, PaymentGateway, Clock, …) are assumed models, not proven facts about vendors | §55, §56 SEC-003, §117; @.agents/092-ricky-w-butler.md contract-library discipline |
| GXP-NB-04 | …that excluded behavior is safe | EXCLUDED items are outside the claim entirely; each carries a reason | §55, §58; PRD §95 "useful subset too small" as a tripwire |
| GXP-NB-05 | …that proofs replace testing | P6: tests stay mandatory; formal + test evidence are complementary | §17 P6; @.agents/089-michael-e-fagan.md human-gate rule; NIST complementarity |
| GXP-NB-06 | …that tool qualification equals tool correctness | DO-333 credit comes from documented V&V evidence, not from declaring trust | @.agents/093-darren-cofer.md; §57 |
| GXP-NB-07 | …that the FFI/runtime/unverified components inherit proof guarantees | Composition with unverified components needs its own argument; assumptions must be explicit | @.agents/094-peter-g-neumann.md composability reports; P4 |
| GXP-NB-08 | …that the process was (or must fake being) linear | Documents are maintained to be accurate at review time; history stays in git | @.agents/098-david-l-parnas.md rational-design-process honesty |

**Program-level tripwires (PRD §95).** The assurance program itself fails — and claims are withdrawn — if evidence shows: formalization cost persistently exceeds benefit; proofs too brittle to maintain (GXP-FM-03 trend); semantic correspondence untrustworthy for intended claims (GXP-FM-01); unacceptable developer/CI friction (GXP-FM-04/07); clients do not value the assurance (GXP-FM-08); the useful subset is too small for realistic critical workflows. Each §95 criterion maps to a KPI threshold owned by the KPI artifact; crossing a threshold opens a CAPA at sponsor level, not a quiet policy edit.

Tripwire → KPI mapping (thresholds owned by the KPI artifact; illustrative rows show the binding pattern):

| ID | §95 failure criterion | Watched FMEA risk | KPI signal (owner: KPI artifact) | Assurance action on crossing |
|---|---|---|---|---|
| GXP-TP-01 | Formalization cost exceeds plausible benefit | GXP-FM-03 | proof effort vs verified-value trend (G5) | Sponsor-level CAPA; scope re-cut or program stop |
| GXP-TP-02 | Proofs too brittle to maintain | GXP-FM-03 | breakage-per-refactor ratio (§83) | Proof-resilience rework; spec/model coupling review |
| GXP-TP-03 | Semantic correspondence untrustworthy for intended claims | GXP-FM-01 | correspondence-level coverage vs claim tier (§29) | Suspend affected claims (NB-02); downgrade report wording |
| GXP-TP-04 | Unacceptable developer/CI friction | GXP-FM-04/07 | loop time, CI latency, adoption metrics | DX remediation; policy relaxation for advisory tier only |
| GXP-TP-05 | Clients do not value the assurance | GXP-FM-08 | client evidence-pack usage / renewal signals | Commercial review at pilot gate (GXP-FM-08 owner) |
| GXP-TP-06 | Useful subset too small for critical workflows | GXP-FM-02 | coverage of declared critical workflows — source-to-proof traceability per declared critical workflow (§91.7 criterion; workflow-level reformulation of §59.1/§59.2, which define invariant/proof coverage only) | Subset expansion via change control; re-baseline URS |

---

## 13. Assumption Register (seed)

Per P4 and NB-07, every proof's assumptions are registered. Seed entries (to be maintained by QA per GXP-DR-06):

| ID | Assumption | Carried by | Validation |
|---|---|---|---|
| GXP-AR-01 | Lean kernel version <pinned> contains no soundness-affecting known issues | All PROVEN claims | Known-issue review at upgrade (GXP-SQ-01) |
| GXP-AR-02 | Effect runtime on supported subset behaves per adapter's semantic model | All claims involving Effect semantics | Differential testing (GXP-SQ-03, GXP-FM-01) |
| GXP-AR-03 | `tsc` type/AST surfaces used by extractor are stable at pinned version | Extraction fidelity | Snapshot conformance suite (GXP-SQ-04) |
| GXP-AR-04 | External contract vX accurately models vendor behavior over declared scope | Claims citing that contract | Contract inspection (GXP-FI-04) + vendor evidence; scope stated per §117 |

## 14. Open Points for Council

- GXP-FM-01 residual (270) is deliberately left high: correspondence (§29 L1→L3) is a funded workstream, not a closed control; PQ must not be allowed to close on Level-1-only claims for `critical` invariants (ties to NB-02).
- Retention durations (GXP-DR-01) are defaults pending client contract terms (client-facing evidence is PRD §89; §118 governs client-contract claim language only — confirm with commercial council output).
- Signature mechanism (GXP-AT-03) assumes signed-commit infrastructure; if unavailable at pilot, substitute documented dual-approval records and record as a planned deviation (§7).
