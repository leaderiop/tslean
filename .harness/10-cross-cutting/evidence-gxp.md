# 10 — Evidence & GxP

> **Document ID:** HARNESS-XX-EVID · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

Every stage of this harness (01–06) emits evidence, and the evidence is the product (`../00-process-model/README.md` MODEL-D3). This file is the layer those emissions must satisfy: what counts as evidence, how it is recorded, signed, retained, reviewed, and — equally load-bearing — what it may never be claimed to show. It elaborates the council's GxP assurance case (`EL-COUNCIL-06`, whole) into stage-level practice, under the authoring system's integration rules (`EL-COUNCIL-07-SPECS` §9, SPD-G1..G6).

The operating model, in brief:

| Decision | Posture | Source |
|---|---|---|
| GAMP Category 5 | The effect-lean toolchain is bespoke software whose output is relied on as verification evidence; the whole CSV lifecycle stays Cat-5. Each verified-target deployment re-runs its configuration-specific OQ on top of the qualified core — deployments are never down-scoped to a "Category 4 use". | `EL-COUNCIL-06` §1.1 GXP-OP-01 |
| DO-333 evidence taxonomy | Verified goals, assumptions, and traceability data are **first-class, reviewable artifacts** — not console output. Concretely: `EV:invariant-report` records are the verified goals; the assumption register (GXP-AR) + `proof/Contracts/` are the assumptions; `spec/traceability.md` (RTM) is the traceability data. All three are committed, inspected, and versioned like code. | `EL-COUNCIL-06` §1.1 GXP-OP-05; @.agents/093-darren-cofer.md (DO-333 is "THE document defining how formal proofs earn certification credit") |
| Rushby proportionality | Process burden scales with the §42 criticality tier of the invariant (`critical > important > advisory > experimental`), never with the author's enthusiasm. The register exists so nothing is a "forgotten technical artifact" (§111), not to generate paperwork. | `EL-COUNCIL-06` §1; @.agents/090-john-rushby.md (*Formal Methods and the Certification of Critical Systems*, SRI-CSL-93-07) |
| Disappearing formal methods | FM evidence is ordinary process evidence: the GxP layer adds approval routing to the normal PR/CI loop, not a parallel bureaucracy. A failing PR surfaces its source-level reason through the normal developer loop (§113–114). | `EL-COUNCIL-06` §8 rule 2; @.agents/090-john-rushby.md (FM as "invisible tooling inside existing process") |
| Kernel-trust anchor | The final claim reduces to: *the Lean kernel accepted a proof term whose statement mentions only the declared IR semantics and the approved axiom base*. Everything upstream is untrusted production of what gets checked — which is why evidence records must carry revision + lock hashes, not vibes. | `EL-COUNCIL-06` §5 (Werner/Appel); @.agents/092-ricky-w-butler.md (contracts as reviewed, versioned, auditable artifacts) |

Inputs read for this document: `EL-COUNCIL-06` (whole), `EL-COUNCIL-04-BDD` §3 (EV:* vocabulary, BDD-T9), `EL-COUNCIL-07-SPECS` (§1–2, §6, §9, §12), `@.agents/089`, `@.agents/090`, `@.agents/092`, `@.agents/093`, `@.agents/094`, the precedent repos `../qadi/` (CCR register) and `../hex-di/` (audit-trail ADR, verification report), and `../00-process-model/README.md`. Sibling layers this file links to but does not duplicate: [traceability.md](./traceability.md) (the ID spine), [measurement.md](./measurement.md) (GQM/KPI feed), [change-control.md](./change-control.md) (CCR/ADR lifecycle), [`../20-appendices/evidence-catalog.md`](../20-appendices/evidence-catalog.md) (failure archaeology index), [`../20-appendices/checker-catalog.md`](../20-appendices/checker-catalog.md).

## 2. Practices

### EV-P1: Treat verified goals, assumptions, and traceability data as first-class reviewable artifacts

**Grounding.** DO-333 (Cofer) makes evidence taxonomy an objective in itself: what earns certification credit is not "we ran it" but reviewable records of the goal verified, the assumptions relied on, and the trace connecting them (`EL-COUNCIL-06` §1.1 GXP-OP-05; @.agents/093-darren-cofer.md). Neumann adds the editorial standard: every claim carries explicit assumptions, bounds, and exclusions, because overstated assurance is itself a failure mode (@.agents/094-peter-g-neumann.md; `EL-COUNCIL-06` §12).

**Mechanism.** Every claim a stage makes decomposes into exactly three artifact classes, each with a committed home: (1) *verified goal* — a GXP-EV record carrying an `el-report/1` report whose `status` came from the Lean kernel; (2) *assumption* — a GXP-AR entry or `proof/Contracts/` version, each carrying its own validation method (`EL-COUNCIL-06` §13); (3) *traceability data* — an RTM row in `spec/traceability.md` linking URS → FR → DS → BDD → KPI → Evidence, with backlinks that must mirror forward links or the build fails (`EL-COUNCIL-06` §10 rule 2). Console output, chat messages, and PR descriptions are none of these and are never cited as evidence.

**Precedent.** qadi's fail-open endpoint existed because nothing normative sat between the ADR's prose and the code — the package "entered the chain at the Decision link" with no behavior doc and no traceability rows (`../qadi/spec/README.md` CCR-QD-058/059). The traceability spine is the fix: a claim with no RTM row is not a claim, it is a hope.

### EV-P2: Apply ALCOA+ to every artifact class — all nine attributes, by policy, not memory

**Grounding.** `EL-COUNCIL-06` §3 fixes the attribute→policy table (GXP-DI-01..09); `EL-COUNCIL-07-SPECS` SPD-G4 extends the same nine attributes to documents themselves. An attribute no one enforces is enforced by memory alone — and memory demonstrably loses track (qadi's switch-budget rule claimed two exceptions where there were four, `../qadi/spec/README.md` CCR-QD-039).

**Mechanism — evidence policy (verbatim discipline from `EL-COUNCIL-06` §3):**

| ID | Attribute | Meaning for verification evidence | Concrete policy |
|---|---|---|---|
| GXP-DI-01 | **Attributable** | Every claim tied to who produced/approved it | Author = git commit author (signed commits); approver = PR approval with identity; CI evidence tagged with run URL, runner, trigger event ID. Anonymous or shared accounts prohibited on `proof/Spec` and `proof/Proof` |
| GXP-DI-02 | **Legible** | Readable now and later, by humans and machines | Reports are schema-versioned JSON + rendered Markdown (`el-report/1`, content per §58); Lean proofs plain text; source-mapped diagnostics reference `src/...:L-C`. No binary-only evidence |
| GXP-DI-03 | **Contemporaneous** | Recorded when the activity happens | Evidence emitted by CI at commit/PR time; back-filled or hand-edited reports invalid; late-changing fields (review decision) append, never rewrite |
| GXP-DI-04 | **Original** | First-capture record, or certified true copy | Raw CI job logs and kernel exit records are the originals; the §58 report is a derived view linking to originals; regeneration only via the pinned pipeline, producing a new dated record |
| GXP-DI-05 | **Accurate** | Reflecting what actually happened | Counts computed by the tool from kernel results; `PROVEN` only when the Lean kernel accepted the theorem (§57 distinction); no manual status override |
| GXP-DI-06 | **Complete** | Nothing silently dropped | Report enumerates *all* declared invariants including EXCLUDED (§58, §55); failed re-check appends, not replaces; excluded items carry the exclusion reason |
| GXP-DI-07 | **Consistent** | Same format/sequence across records and runs | Single report schema across runs and projects; invariant IDs stable; schema version bump is a change-control event |
| GXP-DI-08 | **Enduring** | Controlled media for the full retention period | Evidence committed in-repo (`evidence/` tree) — plain text + hashes survive tool/vendor churn; retention per GXP-DR-01 |
| GXP-DI-09 | **Available** | Retrievable on demand | PR-comment surfacing (§113); client evidence-pack export; index in the evidence register |

**Extension — documents themselves (SPD-G4, `EL-COUNCIL-07-SPECS` §9):** Attributable = Document Control `Author` is a *role*, signed commits, PR approval records reviewer · Legible = Markdown only in `spec/`+`docs/`, tables over prose where Parnas-style tabular expression fits · Contemporaneous = Change History updated **in the same commit** as the change; back-fills are CCR-marked corrections, never silent · Original = council artifacts and inspection YAMLs are originals; derived views (docs pages, maps) link · Accurate = machine checks verify registries, links, exports, anchors; `PROVEN`-class claims must cite an EV record · Complete = withdrawn content stays visible (`Withdrawn` status, "Explicitly not planned" with reasons) · Consistent = one template set, one ID scheme, one gate · Enduring = plain text in-repo; no doc lives only in an external tool · Available = reading tiers + generated indexes; auditor path renders the evidence pack.

**Precedent.** qadi's glossary Revision field drifted from its own history (CCR-QD-043, `../qadi/spec/README.md`) — precisely the Contemporaneous/Consistent failure the same-commit rule forecloses. Its CCR register back-fill (CCR-QD-112–117) records the register "had fallen behind **again**" — the reason late evidence appends as a dated correction rather than pretending it was timely.

### EV-P3: Mint evidence only as GXP-EV records with the fixed layout, hash-linked to the source revision

**Grounding.** `EL-COUNCIL-06` §11 fixes naming and layout: evidence IDs `GXP-EV-<year>-<seq4>`, year-scoped, monotonic, **never reused**, sequenced by QA; CAPA records likewise `GXP-CAPA-<year>-<seq4>`. Hash-linking is GXP-AT-04: signatures reference artifact content hashes (report hash, toolchain lock hash, source revision), so a signature copied to another revision fails verification.

**Mechanism.** One directory per record, five files, committed in the same PR as the change that produced them:

```text
evidence/2026/GXP-EV-2026-0007-payment-idempotency/
├── report.json      # §58 verification report, schema el-report/1 (the verified goal)
├── report.md        # rendered human view — derived, links to report.json (GXP-DI-02/04)
├── ci-run.log       # raw CI job log — the ORIGINAL (GXP-DI-04), carries run URL + trigger ID
├── toolchain.lock   # hash-pinned Lean/TS/Effect + effect-lean versions (SEC-006)
└── signatures.yaml  # hash-linked approvals: who, scope, date, meaning (GXP-AT-03/04)
```

The register index row (in `spec/traceability.md` §Evidence, data model per `EL-COUNCIL-06` §10) carries: `id`, `type`, `tag` (the `EV:*` type), `path`, `reportSchema`, `sourceRevision`, `toolchainLock`, `leanVersion`, `signatures[]`, `retentionUntil`. `retentionUntil` defaults to project life + 5 years (GXP-DR-01). A record missing any of the five files, or whose hashes do not resolve at the recorded revision, is not evidence — it fails the gate (§3).

**Precedent.** qadi's production-readiness sweep found five claims the library made that were not true — including a changeset config that would have failed the first real publish with 402, because "nothing had ever run" (`../qadi/spec/README.md` CCR-QD-057). Unrun claims are the default state of a repo; the five-file record is what converts "it worked on my machine" into a reviewable artifact.

### EV-P4: Keep the EV:* vocabulary closed — one evidence type per scenario, allocated once

**Grounding.** `EL-COUNCIL-04-BDD` §3 BDD-T9 binds every scenario to a GxP evidence category via an `@EV:type` tag plus a `[GXP-xx]` placeholder; the placeholder resolves at integration into a concrete `GXP-EV-*` id, after which `check-traceability` fails any doc citing a nonexistent EV id *and* any EV record unreferenced by the RTM (SPD-G5, `EL-COUNCIL-07-SPECS` §9).

**Mechanism.** The vocabulary is a closed set of seven (`EL-COUNCIL-04-BDD` §3, ALCOA+ notes verbatim):

| Evidence type | Artifact produced | ALCOA+ notes |
|---|---|---|
| `EV:invariant-report` | per-invariant verification report: verdict, obligation, theorem path | attributable, contemporaneous (CI-generated) |
| `EV:gate-log` | CI gate decision log incl. PROVEN↔UNPROVEN transitions (§82) | complete, consistent, enduring |
| `EV:golden-diff` | golden fixture diff report (§47) | accurate, available |
| `EV:differential-log` | Effect-vs-Lean execution comparison log (§46) | attributable, contemporaneous |
| `EV:diagnostic-log` | refusal diagnostics with location and reason (§48) | complete, legible |
| `EV:verification-report` | module classification report (§80) | complete, consistent |
| `EV:inspection-record` | Fagan inspection minutes + defect log (BDD-G1) | attributable, original |

Adding an eighth type is a registry event: new table row here, runner binding-table entry, checker coverage, and a CCR-EL row — in one change. Feature files carry `[GXP-xx]` placeholders only until integration; unresolved placeholders at merge time are a gate failure.

**Precedent.** qadi allocates IDs permanently, contiguously, never reused, with gap budgets that fail in both directions (`EL-COUNCIL-07-SPECS` SPD-I2, from `../qadi/spec/process/requirement-id-scheme.md` §3); its own register once carried a numbering skip nobody used (CCR-QD-118, recorded in the CCR-QD-112–117 back-fill row of `../qadi/spec/README.md`). Evidence IDs inherit the same discipline — a gap in `GXP-EV-*` sequencing must be a recorded withdrawal, not an accident.

### EV-P5: Run the record-classes register — retention plus trigger-based periodic review

**Grounding.** `EL-COUNCIL-06` §11 GXP-DR-01..07. Review is trigger-based first (the four §111 events: business-requirement change, external-contract change, Effect version change, verification-boundary change), calendar-based second — Rushby's proportionality: the register exists so nothing is a forgotten technical artifact, not to generate paperwork.

**Mechanism.** The register, verbatim discipline:

| ID | Record class | Medium & location | Retention | Periodic review |
|---|---|---|---|---|
| GXP-DR-01 | Verification reports (§58) + raw CI logs | In-repo `evidence/`; exported evidence pack | Project life + 5 years (contract-driven; adjust per client agreement) | Trigger-based: §111 events + annual sweep |
| GXP-DR-02 | Specs, proofs, contracts (`proof/Spec`, `proof/Proof`, `proof/Contracts`) | In-repo, versioned like code (§117) | Life of repo; contract history never pruned | Per §111 triggers (business-requirement, contract, Effect version, boundary change) |
| GXP-DR-03 | Inspection records + defect metrics | In-repo `inspections/` | Project life + 5 years | Quarterly metric trend review (feeds GXP-FM-03, KPI) |
| GXP-DR-04 | Qualification records (GXP-SQ-01..08) | `qualification/` + lock files | Life of toolchain version in use + archive after supersession | At every toolchain/Effect/TS upgrade |
| GXP-DR-05 | CAPA/deviation records | `evidence/capa/` | Project life + 5 years | Open-CAPA review at each DP- phase gate |
| GXP-DR-06 | Trust model, TCB, assumption register | `assurance/` docs | Current-only with history in git | Each boundary or contract change; audit-triggered |
| GXP-DR-07 | PRD §79 documentation set | `docs/` | Current-only | Release review; supported-subset doc re-validated each subset change (GXP-FM-02 gate) |

Each executed review is itself a CCR-EL record (SPD-G6). hex-di's precedent is the mandatory-with-explicit-opt-out shape: `auditTrailAdapter` is required in `createGuardGraph()`, and going audit-free is a *named* choice (`createNoopAuditTrailAdapter()`), never a silent default (`../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md`). "We decided not to keep that record" is a decision record, not an omission.

### EV-P6: Sign approvals as hash-linked records with an explicit review scope

**Grounding.** `EL-COUNCIL-06` §4, GXP-AT-01..10 under 21 CFR Part 11 / EU Annex 11. The signature semantic: *an approval is a signed, attributed, immutable record that a named human reviewed a named artifact revision and accepted a stated meaning* (Cofer's independence discipline, @.agents/093-darren-cofer.md).

**Mechanism — the ten expectations, digested:**

| ID | Expectation | Control | Evidence artifact |
|---|---|---|---|
| GXP-AT-01 | Time-stamped audit trail, no obscuring previous values | Git history + PR timeline + CI run records; force-push and history rewrite blocked on protected branches | Commit graph + PR audit events |
| GXP-AT-02 | Retention & retrieval for full period | Evidence tree in-repo + exported archive; plain-text/hash formats | `evidence/` tree, register index |
| GXP-AT-03 | Signature = name + date/time + meaning | Signed commits; PR approval records reviewer, timestamp, review scope; key fingerprint recorded | Signed commits; approval metadata |
| GXP-AT-04 | Signatures linked to records, not excisable or copyable | Signature commits reference content hashes (report, lock, revision); copying to another revision fails verification | Hash-linked signature records |
| GXP-AT-05 | Access control, authority checks | Branch protection; CI isolation (SEC-005); §42 tiers gate which approvals suffice | Branch rules; CI config |
| GXP-AT-06 | Validation of record-creating systems | The CSV lifecycle; the toolchain itself qualified (GXP-SQ-06) | IQ/OQ/PQ evidence |
| GXP-AT-07 | Human-readable + electronic copies for inspection | §58 report exported as Markdown/JSON evidence pack | Client/auditor evidence pack |
| GXP-AT-08 | Openness to inspection | Pack is self-contained: reports + pinned hashes + reproduction instructions (P5) | Reproduction runbook |
| GXP-AT-09 | Approval for critical spec changes | Explicit reviewer approval recorded before merge; unapproved ⇒ CI gate fails | Spec-approval record |
| GXP-AT-10 | Contract version changes are controlled records | Contracts versioned like code; proof pinned to contract major; v1→v2 never silently valid | Contract change record |

**Approval semantics for a "verified" claim** (`EL-COUNCIL-06` §4 closing): approved only when (a) the theorem is **kernel-accepted** at the recorded revision (§57); (b) the §58 report lists assumptions/contracts/exclusions (P4); and (c) a reviewer approved with scope **`spec+proof`** when the spec changed, or **`proof-only`** otherwise — the §115 distinction is mandatory metadata, not a nicety. The §116 anti-pattern (implementation fails proof → weaken spec → proof succeeds) is a *signature-event*: spec changes on `critical` invariants always require the higher-scope approval, dual approval (GXP-AT-09 + GXP-FM-10), and a CAPA-linked CCR.

**Precedent.** hex-di made audit-trail capability mandatory-with-explicit-opt-out at the API level (ADR-GD-012, path above) — the same "no silent defaults" posture as scope-required approvals. qadi's ADR records the shape of an excision-proof narrative: corrections land as dated `> Corrected (CCR-QD-NNN).` asides exactly where the wrong claim stood, never as silent rewrites (`../qadi/spec/behaviors/06-services.md`, CCR-QD-114 aside) — GXP-AT-01's "does not obscure previous values", in markdown.

### EV-P7: Auto-open deviations on the four triggers; close CAPA only on proven effectiveness

**Grounding.** `EL-COUNCIL-06` §7. Triggers: policy CI failure (§42); proof regression PROVEN→UNPROVEN (§82 — under mandatory policy the regression *is* a deviation record, auto-opened); inspection defects (§9); qualification failures (§5); plus audit findings.

**Mechanism.** Intake is automatic with CI evidence, revision, and §42 tier attached. Containment blocks merge and quarantines affected claims; impact assessment walks source → IR nodes → theorem-dependency closure (§112); root cause classifies as `implementation-defect | tool-defect | spec-weakening | contract-drift | dependency-change`; corrective action rides change control; preventive action updates checklists/policy; effectiveness check = **N consecutive clean CI runs including the guarded invariants across M merged PRs**; closure is e-signed, evidence committed, claims reinstated only after kernel re-check. A PROVEN→UNPROVEN transition on a `critical` invariant can never be closed by policy edits — closure requires (a) implementation fix + kernel re-acceptance, or (b) a spec change processed as a spec-approval event (§115–116) *with its own CAPA record*.

The record format, reproduced from `EL-COUNCIL-06` §7:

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

**Precedent.** qadi's CCR register reads like a forensic log precisely because each defect spawned a *preventive* artifact, not just a fix: the fail-open audit (CCR-QD-058/059) produced behavior doc + fail-closed endpoint; the drift audits produced `check-api-surface.mjs` and `check-dod-table.mjs` (CCR-QD-034/075, `../qadi/spec/README.md`). That is the preventiveAction field, working.

### EV-P8: Carry the not-claims register into every report, deck, and doc

**Grounding.** `EL-COUNCIL-06` §12, GXP-NB-01..08 (Neumann's editorial rule; Parnas's accuracy-at-review-time rule). Overstated assurance is itself a failure mode (GXP-FM-05, RPN 160 / S=10).

**Mechanism.** The eight not-claims are binding copy-text attached to every report and client deliverable — quoted, not paraphrased, wherever a claim could be over-read:

| ID | This evidence layer does NOT claim… | Because |
|---|---|---|
| GXP-NB-01 | …that "verified" means the entire application is correct | PROVEN = kernel-checked theorem about the *generated model*; kernel-checks vs toolchain-reports preserved in every artifact |
| GXP-NB-02 | …that model properties transfer to the actual runtime | `property(model(program))` ≠ `property(actual_runtime(program))` until correspondence is established to the claimed level |
| GXP-NB-03 | …that external systems behave as contracts assume | Contracts are assumed models, not proven facts about vendors |
| GXP-NB-04 | …that excluded behavior is safe | EXCLUDED items are outside the claim entirely; each carries a reason |
| GXP-NB-05 | …that proofs replace testing | P6: tests stay mandatory; formal + test evidence are complementary |
| GXP-NB-06 | …that tool qualification equals tool correctness | DO-333 credit comes from documented V&V evidence, not from declaring trust |
| GXP-NB-07 | …that FFI/runtime/unverified components inherit proof guarantees | Composition with unverified components needs its own argument; assumptions explicit |
| GXP-NB-08 | …that the process was (or must fake being) linear | Documents are maintained accurate at review time; history stays in git |

Plus the authoring system's own boundary (SPD-NB-1, `EL-COUNCIL-07-SPECS` §13): machine-checked docs are not *true* docs — checkers verify structure, registries, links, binding; truth comes from the kernel, tests, and inspection. Checker limits are documented in the checker's own entry ([`../20-appendices/checker-catalog.md`](../20-appendices/checker-catalog.md)) — qadi's traceability doc states what its script does *not* validate, and that honesty is what lets an auditor trust the rest (SPD-C3).

**Precedent.** qadi's roadmap honesty: the root `README.md` said "nothing here is stable yet" while the library carried 459 tests and ten gates — fixed in the same sweep as the six phantom-CI claims (CCR-QD-035, `../qadi/spec/README.md`). Under-claiming and over-claiming are the same defect class: a status field nobody reconciled with reality.

### EV-P9: Emit evidence in CI, or do not claim it

**Grounding.** ALCOA+ Contemporaneous + Original (GXP-DI-03/04): the only accepted evidence currency is CI-reproducible runs from repo + pinned toolchain (`EL-COUNCIL-06` §1, P5). `EL-COUNCIL-07-SPECS` §1 records qadi's sharpest lesson: "a gate that is described but not executed is worse than no gate, **because it is quoted as evidence**."

**Mechanism.** A GXP-EV record is valid only if `ci-run.log` carries a real run URL, runner identity, and trigger event ID resolvable in the CI system; `check-regression-evidence` additionally requires that a claimed regression scenario (S04-class, `@verdict:UNPROVEN`) has its recorded failing log committed under `evidence/` **before** its fix merges (`EL-COUNCIL-07-SPECS` §6, checker #11). Hand-written reports, pasted logs without run metadata, and "trust me, it passed locally" are not evidence and fail the gate. Flake is a compliance property, not just DX: a flaky scenario erodes the evidence value of every green run, so the zero-tolerance flake policy applies (SPD-B8, from `../hex-di/docs/guides/test-pyramid.md`).

**Precedent.** The canonical failure: **six documents claimed examples were "type-checked in CI", and there is no CI** (qadi CCR-QD-035, `../qadi/spec/README.md`) — plus its sibling, `pnpm check`'s comment reading "as CI runs it" before CI existed. The fix was two-sided: create the single CI workflow running `pnpm check` and nothing else (CCR-QD-036 — a workflow enumerating its own steps would be a second definition of done), and correct every document to name the gate that actually runs it.

### EV-P10: Scale ceremony with the §42 tier — proportionality is a compliance property

**Grounding.** Rushby (@.agents/090-john-rushby.md): verification effort proportional to criticality; FM as ordinary process. `EL-COUNCIL-06` §1; SPD-G1 (`EL-COUNCIL-07-SPECS` §9): document ceremony scales with the §42 tier of what is specified, never with the author's enthusiasm.

**Mechanism.** Tier (`critical | important | advisory | experimental`) drives: inspection depth (`@criticality` tag, BDD-T4), Fagan mandatory vs recommended, approval scope (GXP-AT-09), and record depth — an `experimental` behavior gets a paragraph and an advisory-tier evidence row; a `critical` invariant gets the full chain: SCR-formed requirement, inspection record, kernel-accepted proof, five-file EV record, dual-approval capability. What is *never* tiered away: attribution, hash-linking, and the closed vocabulary — those are properties of the register itself, not of the claim's importance. Anti-scope rule (SPD-C2): anything not in `pnpm check` is recorded as a standing gap with a dated count (qadi records its 207-of-376 `format:check` failures exactly this way), never left for someone to discover.

**Precedent.** qadi added each gate only when the artifact it protects existed — `check-api-surface.mjs` only after `spec/overview.md` drifted twice (CCR-QD-034: fixed once, and six commits later it was missing ten exports and a whole package). Aspirational gates are listed as *planned with their trigger*, never scaffolded empty (`EL-COUNCIL-07-SPECS` §11).

## 3. Machine enforcement

All rules below are steps of the one merge gate (`pnpm check`), per SPD-C2/P3 — an evidence policy that lives anywhere else is CCR-QD-035 waiting to happen. Full specs live in [`../20-appendices/checker-catalog.md`](../20-appendices/checker-catalog.md); this table fixes the evidence-specific obligations:

| # | Checker / rule | Evidence obligation enforced | Grounding |
|---|---|---|---|
| 1 | `check-verdicts` | For every runner-executed scenario: `report.json` top-level `status`/`gate` equal the scenario's `@verdict:`/gate anchor — the report, not the tag, is the truth | BDD-D6 (`EL-COUNCIL-04-BDD` §3) |
| 2 | `check-regression-evidence` | Claimed regression scenario has its failing log committed under `evidence/` before the fix merges | SPD-C1 #11; GXP-DI-03 |
| 3 | `check-traceability` (EV rows) | Every doc citing an EV/KPI id resolves; every GXP-EV record is referenced by the RTM; `@EV:` tags are in the closed vocabulary; `[GXP-xx]` placeholders do not survive to merge | SPD-G5; BDD-T9 |
| 4 | Signature verification | `signatures.yaml` hashes (report, `toolchain.lock`, source revision) recompute against the record at the recorded revision; a signature moved to another revision fails | GXP-AT-04 |
| 5 | Record completeness | GXP-EV directory has all five files; `ci-run.log` carries run URL + runner + trigger ID; `retentionUntil` set; id sequence gap ⇒ recorded withdrawal or failure | GXP-DI-01/08; EV-P3/P4 |
| 6 | Register bidirectionality | Evidence/capa ID registries fail in both directions: id cited but unregistered, and registered but unused | SPD-I2; qadi verify-check 7 pattern |
| 7 | CAPA gates | Open CAPA with `mergeBlocked: true` blocks merges of touched claims; CAPA without effectiveness-check numbers cannot close | GXP-DR-05; EV-P7 |
| 8 | Not-claims presence | Report renderer + doc template include the GXP-NB table; a `PROVEN`-class claim without the kernel-vs-report distinction is a build failure | GXP-NB-01/02; SPD-G5 |

Limits, stated honestly (SPD-C3): the checkers verify structure, hashes, and linkage — not that a signature's *human* actually understood the artifact (that is Fagan's job, `EL-COUNCIL-06` §9), and not semantic correctness of docs (kernel/tests/inspection). CI wall-clock share of the evidence gates is watched on the KPI dashboard, never asserted in scenarios (AP5).

## 4. Artifacts produced

**Record IDs:** `GXP-EV-<year>-<seq4>` (evidence), `GXP-CAPA-<year>-<seq4>` (deviations), `GXP-FI-<nn>` inspections (one YAML per inspection in `inspections/`), GXP-SQ qualifications (`qualification/`), GXP-AR assumptions (`assurance/`), GXP-DR register classes (§2, EV-P5). Sequencing: year-scoped, monotonic, never reused; gaps only via recorded withdrawal.

**Per-stage emission — what each stage mints (CSV classes per `EL-COUNCIL-06` §1.2):**

| Stage | CSV class | Evidence minted | EV:* tags | Record home | Minted by |
|---|---|---|---|---|---|
| 01 idea (`../01-idea/`) | Boundary seed (§55) | Idea record, Proposed ADRs, GQM frame, scope-boundary declaration seed | — (planning records are non-normative until they acquire BEH/INV/REQ ids) | `spec/decisions/`, `spec/components/<slug>/IDEA.md` | Three-amigos invariant sentence |
| 02 spec-writing (`../02-spec-writing/`) | URS + FS | SCR-formed URS rows, BEH/INV entries, ADRs, REQ-EL tags, component-spec sections, CCR-EL rows | `[GXP-xx]` placeholders allocated (BDD-T9), resolve at integration | `spec/urs.md`, `spec/behaviors/`, `spec/decisions/` | GXP-FI-00 entry |
| 03 spec-validation (`../03-spec-validation/`) | FS → DS | Inspection YAML + defect metrics (density feeds KPI), assumption-register entries, gap registers | `EV:inspection-record` | `inspections/`, `assurance/` | GXP-FI-00/02 exit |
| 04 behavior-testing (`../04-behavior-testing/`) | OQ (test class) | Scenario run records, golden diffs, differential logs, refusal diagnostics, mutation reports | `EV:golden-diff`, `EV:differential-log`, `EV:diagnostic-log` | `evidence/<year>/<GXP-EV-id>-<slug>/`, `fixtures/` | BDD-G1; mutation `break: 80` |
| 05 implementation (`../05-implementation/`) | IQ + OQ | `toolchain.lock`, `el-report/1` reports, gate logs incl. PROVEN↔UNPROVEN transitions, regression failing-logs, `signatures.yaml` | `EV:invariant-report`, `EV:gate-log`, `EV:verification-report` | `evidence/<year>/<GXP-EV-id>-<slug>/` | `pnpm check` + BDD-G2 proof gate |
| 06 docs-writing (`../06-docs-writing/`) | PQ packaging | Doc-gate logs (compiled examples, api surface, anchors), doc CCR rows, client evidence-pack export (reports + pinned hashes + reproduction runbook, GXP-AT-07/08) | `EV:gate-log` (doc class), `EV:inspection-record` (critical docs) | `evidence/<year>/…/`, `docs/` | Doc gates; release review |

CAPA records (`evidence/capa/`) may be minted at any stage, automatically, on the EV-P7 triggers. The client evidence pack (PQ) is assembled only from committed records — never from dashboards or chat (GXP-AT-07/08).

**`signatures.yaml` minimal schema** (elaboration of GXP-AT-03/04 + the `EL-COUNCIL-06` §10 signature fields):

```yaml
record: GXP-EV-2026-0007
sourceRevision: 8a31f6c
reportHash: sha256:…
toolchainLockHash: sha256:…
signatures:
  - who: <identity>            # signed-commit identity, never a shared account
    scope: spec+proof          # spec+proof | proof-only (§115; mandatory metadata)
    meaning: >-                # the stated meaning the signer accepted (GXP-AT-03)
      Reviewed spec rev and proof at 8a31f6c; assumptions/contracts/exclusions
      complete per §58; kernel-accepted.
    date: 2026-09-22
    keyFingerprint: <fingerprint>
```

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Claims quoted as evidence that nothing executed ("type-checked in CI" ×6, no CI existed) | `../qadi/spec/README.md` CCR-QD-035 | EV-P9 (CI-emitted or unclaimed); `check-regression-evidence`; run-URL metadata in `ci-run.log` |
| Gate described but not executed — worse than no gate, "because it is quoted as evidence" | `EL-COUNCIL-07-SPECS` §1, on qadi CCR-QD-075 (`../qadi/spec/README.md`: gates for documents nothing checked — the registry of gates was one of them) | §3: every rule here is a `pnpm check` step; DoD table equals the actual chain |
| Behavior shipped with no normative layer between ADR prose and code → fail-open endpoint | `../qadi/spec/README.md` CCR-QD-058/059 (package entered the chain at the Decision link, no traceability rows) | EV-P1 (traceability data first-class); RTM backlink symmetry |
| Doc drift, twice, before a checker existed (`spec/overview.md` vs exports) | `../qadi/spec/README.md` CCR-QD-034 (+ CCR-QD-036: CI added so gates cannot fork from the table) | EV-P4 closed vocabularies; register bidirectionality; preventive-action checklist updates (EV-P7) |
| Spec weakened to make the proof pass | `EL-COUNCIL-06` §6 GXP-FM-10 (§116 anti-pattern) | EV-P6 approval scope `spec+proof` + dual approval + CAPA-linked CCR |
| Revision/status field drifts from own history | `../qadi/spec/README.md` CCR-QD-043 (glossary Revision field) | EV-P2 Contemporaneous: Change History in the same commit |
| Rule enforced by memory alone (claimed 2 exceptions, there were 4) | `../qadi/spec/README.md` CCR-QD-039 | §3 machine enforcement; budgets fail in both directions |
| Register falls behind, back-filled "again" | `../qadi/spec/README.md` CCR-QD-112–117 back-fill row | EV-P2 append-only corrections, dated; EV-P5 executed reviews are CCR records |
| Overstated assurance read by clients ("verified = everything correct") | `EL-COUNCIL-06` §6 GXP-FM-05 (S=10) | EV-P8 not-claims table in every report/deck; kernel-vs-report distinction enforced in tooling |
| Evidence not reproducible at audit time (tool drift, unpinned deps) | `EL-COUNCIL-06` §5 GXP-FM-09 + §1 P5 | EV-P3 `toolchain.lock` hashes; GXP-AT-08 reproduction runbook; upgrade requalification |

## 6. Stage exit criteria

Universal (every stage): no claim without a resolving EV record or an explicit not-claim; no unresolved `[GXP-xx]`/`[KPI-xx]` placeholders; register rows appended in the same change; open CAPA with `mergeBlocked: true` on touched claims blocks exit (GXP-DR-05 review at every DP- gate).

| Stage | Exits only when |
|---|---|
| 01 idea | Scope-boundary seed (§55) and Proposed ADRs committed and registered; the three-amigos invariant sentence exists as a reviewable record, not chat |
| 02 spec-writing | Every URS row SCR-formed with mechanical acceptance criterion; every new id in `spec/traceability.md` + `index.yaml`; CCR-EL row per normative edit; GXP-FI-00 entry criteria met |
| 03 spec-validation | Inspection YAML committed with defect metrics (major/minor, density); every major defect closed or `deferred-by-change-control`; assumption register updated against §55 boundaries |
| 04 behavior-testing | Every scenario's five anchors bound incl. `@EV:` tag; runner records + golden diffs committed as EV records; mutation score at target; zero flake (or quarantined per SPD-B8 with issue + date) |
| 05 implementation | GXP-EV record complete (five files, hashes resolve at recorded revision); `signatures.yaml` with correct review scope; gate log shows required policy outcome; regression failing-log preceded the fix (if any) |
| 06 docs-writing | Doc-gate logs committed; evidence pack exported and self-contained (reports + hashes + reproduction runbook); not-claims table present in every client-facing page |

## 7. Evidence index

| Claim | Source |
|---|---|
| GAMP Cat-5 posture; DO-333 taxonomy; SCR; DP-gates; supplier assessment | `.reports/council/06-gxp-assurance.md` §1.1 (GXP-OP-01..05) |
| CSV lifecycle ↔ stage mapping (URS/FS/DS/IQ/OQ/PQ) | `.reports/council/06-gxp-assurance.md` §1.2 |
| ALCOA+ nine-attribute policy table (GXP-DI-01..09) | `.reports/council/06-gxp-assurance.md` §3 |
| Audit-trail expectations + approval semantics (`spec+proof` vs `proof-only`) | `.reports/council/06-gxp-assurance.md` §4 (GXP-AT-01..10) |
| CAPA triggers, flow, YAML record format, effectiveness N×M | `.reports/council/06-gxp-assurance.md` §7 |
| Evidence register: naming, five-file layout, GXP-DR-01..07 | `.reports/council/06-gxp-assurance.md` §11 |
| Not-claims GXP-NB-01..08; §95 tripwires | `.reports/council/06-gxp-assurance.md` §12 |
| RTM data model: evidence row fields, signatures array, backlink symmetry | `.reports/council/06-gxp-assurance.md` §10 |
| EV:* vocabulary + ALCOA+ notes; BDD-T9 anchor; `[GXP-xx]` placeholder resolution | `.reports/council/04-bdd-strategy.md` §3 (BDD-T8/T9, evidence table), §8 open point |
| SPD-G4 document ALCOA+ rows; SPD-G5 doc evidence linkage; SPD-G1 proportionality; SPD-G6 trigger-based review | `.reports/council/07-specs-docs-authoring.md` §9 |
| Checker inventory incl. `check-regression-evidence`; single-gate rule; standing-gap honesty (207/376) | `.reports/council/07-specs-docs-authoring.md` §6 (SPD-C1..C4), §11 |
| "Gate described but not executed is quoted as evidence"; fail-open narrative; phantom-CI sweep | `.reports/council/07-specs-docs-authoring.md` §1; `../qadi/spec/README.md` CCR-QD-075, CCR-QD-035 |
| Fail-open endpoint (no normative layer) | `../qadi/spec/README.md` CCR-QD-058/059 |
| Drift → gate pipeline (api-surface, dod-table, CI-as-only-gate) | `../qadi/spec/README.md` CCR-QD-034, CCR-QD-036 |
| Memory-enforced rule (switch budget 2-vs-4); revision-field drift | `../qadi/spec/README.md` CCR-QD-039, CCR-QD-043 |
| Corrected-narrative asides (append-only honesty) | `../qadi/spec/behaviors/06-services.md` (CCR-QD-114 aside) |
| Mandatory audit trail with explicit opt-out | `../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md` |
| Flake policy as compliance property | `../hex-di/docs/guides/test-pyramid.md` (via `.reports/council/07-specs-docs-authoring.md` §7 SPD-B8) |
| Verification-report shape (header, status, evidence paths) | `../hex-di/spec/tooling/playground/verifications/final-verification.md` |
| Proportionality; disappearing formal methods | `@.agents/090-john-rushby.md`; `.reports/council/06-gxp-assurance.md` §1 |
| DO-333 evidence taxonomy; tool qualification "to the degree output is not independently checked" | `@.agents/093-darren-cofer.md`; `.reports/council/06-gxp-assurance.md` §5 |
| Contracts as reviewed, versioned, auditable artifacts | `@.agents/092-ricky-w-butler.md`; `.reports/council/06-gxp-assurance.md` §5 GXP-SQ-07 |
| Assumptions/bounds/exclusions editorial standard; composability honesty | `@.agents/094-peter-g-neumann.md`; `.reports/council/06-gxp-assurance.md` §12 |
| Inspection as mandatory measured human gate; defect classification | `@.agents/089-michael-e-fagan.md`; `.reports/council/06-gxp-assurance.md` §9 |
| Stage names, gates, per-stage evidence column | `.harness/00-process-model/README.md` §2–3 |
