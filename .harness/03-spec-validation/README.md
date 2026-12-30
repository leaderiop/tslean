# 03 — Spec Validation, Completion & Gap Detection

> **Document ID:** HARNESS-03 · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This stage *validates* what the authoring stages produced. Its job is to make three properties demonstrable before build effort is spent against a spec: the spec is **complete** (nothing required is missing, and every requirement is bound to behavior, scenario, and evidence), **checkable** (every claim names the mechanism that verifies it), and **honest** (every gap, assumption, and not-claim is registered where a reviewer or auditor will trip over it). qadi's master index states the epigraph this stage enforces: *"This specification is normative. Code follows it; where they disagree, one of them is a defect."* (`../qadi/spec/README.md`).

The stage runs **two channels**, and neither substitutes for the other:

| Channel | Cadence | Finds | Cannot find |
|---|---|---|---|
| **Continuous mechanical** — registry, traceability, link, CCR, verdict, and meta-gates in one `pnpm check` (SPD-C2) | Every commit; `--strict` at merge | Drift: asymmetry, orphans, broken links, budget violations, table-vs-reality mismatches | Omission of an idea nobody wrote down; ambiguity; wrong facts that are *consistently* wrong on both sides |
| **Bounded human** — Fagan inspection per document class (GXP-FI-00..04, artifact 06 §9) | Per document class at its gate; re-triggered by §111 events | Omission, ambiguity, incorrect fact, inconsistency, extraneous material — the classes scripts cannot see | Nothing, if skipped: an uninspected document has no human gate at all |

SPD-NB-4 (artifact 07 §13) is the division of labor in one line: gates catch mechanical drift; Fagan finds the omission/ambiguity/wrong-fact classes scripts cannot. Both stay. The failure this stage exists to prevent is *either channel pretending to have run* — qadi's CCR register records a merge-gate step that was **described but not executed** for eight revisions (CCR-QD-075), and artifact 07 §1 draws the lesson verbatim: *"a gate that is described but not executed is worse than no gate, because it is quoted as evidence."*

**Inputs.** PRD.md (body numbering — see `../10-cross-cutting/traceability.md` for the anchor convention); the `spec/` tree and `features/` produced by stages 01–02 and 06 (`../01-idea/README.md`, `../06-docs-writing/README.md`); the traceability matrix data model (artifact 06 §10); the checker inventory (`../20-appendices/checker-catalog.md`); and the KPI catalog (artifact 05: KPI-16, KPI-20, KPI-G3). Process model: `../00-process-model/README.md`. Evidence discipline: `../10-cross-cutting/evidence-gxp.md`.

## 2. Practices

### VAL-P1: Run the mechanical gate continuously — and never describe a gate you do not execute

**Grounding.** qadi's DoD document records the failure archaeology in its own gate table: step 17 (devtools mutation) was added to the documented table in CCR-QD-075 but had been **running untabled since CCR-QD-067** — the documented gate was weaker than the real one, and the mismatch *misled a reader of the repository into reporting a devtools-only score as the whole picture* (`../qadi/spec/process/definitions-of-done.md`). The inverse case is CCR-QD-026: `check-doc-examples.mjs` ran in `pnpm check` for some time while absent from the table — the safe direction, "and still a defect in a normative document." BDD-AP7 (artifact 04 §7) generalizes: *a gate that can lie is worse than no gate.*

**Mechanism.** One gate, `pnpm check`; CI runs that command and nothing else (SPD-P3), but for a push that changes the plan alone (task files, their trackers, `PROTOCOL.md`): that one runs `node scripts/plan-checks.mjs`, which the gate runs too, and says that the code was not checked (T-P6-601). A CI workflow enumerating its own steps would be a second definition of done and would drift from the DoD table — which is why `check-dod-table` exists as a *meta-gate* verifying the table equals the chain actually run (qadi step 11). Every checker prints a PASS/FAIL/SKIP table and supports `--strict`, where SKIP must fail (SPD-C4). Gate numbering is append-only; renumbering is a CCR event updating every citation (SPD-C5; qadi CCR-QD-108 records the cost of getting this wrong). A gate is added only when the artifact it protects exists (SPD rollout anti-scope rule: qadi added `check-api-surface` only after `overview.md` drifted twice); aspirational gates are listed in the DoD doc as *planned with their trigger*, never scaffolded empty. Anything outside the gate (format:check, benchmarks) is recorded as a **standing gap with a dated count** — qadi records 207-of-376 format failures that way rather than leaving them to be discovered (SPD-C2).

**Precedent.** `../qadi/spec/process/definitions-of-done.md` (24-step table + meta-gate); `.reports/council/07-specs-docs-authoring.md` §6 SPD-C1..C5; failure archaeology CCR-QD-075, CCR-QD-026, CCR-QD-036 (CI added as one workflow running `pnpm check` and nothing else).

### VAL-P2: Gate every document class through bounded Fagan inspection — identification, not solution

**Grounding.** Fagan's controlled experiments showed inspected-and-measured review outperforms ad hoc review and that defect measurement is inseparable from the meeting discipline (@.agents/089-michael-e-fagan.md, 1976/1986). Artifact 06 §9 makes inspection the mandatory human gate beside proofs and PBT; artifact 07 §9 (SPD-G2) maps the gates onto document classes.

**Mechanism.** Roles: **Author, Moderator** (runs process, owns metrics), **Reader** (paraphrases the artifact line-by-line), **Recorder** (logs defects), plus an FM reviewer when specs/proofs are in scope. **No self-inspection** for `critical` artifacts. Process: **Planning → Overview → Preparation (offline, rate-limited) → Inspection meeting → Rework → Follow-up.** In the meeting, defects are *identified*, not solved — Fagan's rule; solving happens in Rework. Gates (artifact 06 §9, condensed):

| Gate | Scope | Exit criterion |
|---|---|---|
| GXP-FI-00 | URS & design records | Every acceptance criterion mechanically checkable; every URS traced to ≥1 FR; boundaries reviewed; metrics logged |
| GXP-FI-01 | Feature files | All scenarios map to ≥1 URS; ambiguity defects closed or deferred via change control; metrics logged |
| GXP-FI-02 | `spec/` behavior/invariant docs, component specs | Every proof obligation traces to a spec statement; assumptions complete against boundaries; spec-approval drafted |
| GXP-FI-03 | Proofs | No unjustified lemma weakening; resilient to declared refactor classes; approval scope `spec+proof` or `proof-only` |
| GXP-FI-04 | Contracts | Version compatibility documented; dependents enumerated; contract change record signed |

Inspection depth scales with the §42 criticality tier (SPD-G1; @.agents/090-john-rushby.md: proportionality — the register exists so nothing is forgotten, not to generate paperwork).

**Precedent.** `.reports/council/06-gxp-assurance.md` §9; `.reports/council/07-specs-docs-authoring.md` §9 SPD-G2, §10 (Fagan node in the authoring workflow); @.agents/089-michael-e-fagan.md.

### VAL-P3: Classify and count every defect with the taxonomy — density per KLOC feeds process control

**Grounding.** The defect taxonomy is the shared vocabulary between the two channels: a machine gate finding is logged in the same record, with the same fields, as an inspection finding. Measurement is the point — Fagan's data-driven case (@.agents/089-michael-e-fagan.md) and artifact 07 §12's KPI row "defects/KLOC per inspection," whose threshold action is: rising density on `critical` ⇒ authoring-quality CAPA (GXP-FM-03 feed).

**Mechanism.** One YAML record per inspection, committed with the evidence (artifact 06 §9 format). Every defect carries severity × type × location × owner × status (`open | reworked | verified | deferred-by-change-control`); the record carries `loc`, `prep_hours`, `meeting_hours`, and `defect_density` (defects/KLOC). Effect-lean severity definitions:

| Severity | Effect-lean definition | Consequence |
|---|---|---|
| **major** | Would invalidate or overstate a verification claim: breaks the trace chain, orphans a requirement, names an enforcement mechanism that does not exist, or makes a claim broader than its evidence | Blocks stage exit; fix or defer via change control with CAPA record |
| **minor** | Clarity/maintenance only; cannot change any verdict, trace edge, or claim scope | May batch into a sweep CCR; still counted — density is a process signal, not a filter |

| Type | Definition | Precedent instance (all read 2026-09-22) | Typical detector |
|---|---|---|---|
| **omission** | Required content absent | URS-QD-033 carried no traceability row for its whole life until CCR-QD-095 (urs.md Rev 1.22 note; the requirement was added by CCR-QD-073 without one); `@qadi/http` shipped with no behavior doc, no BEH ids, no traceability rows (CCR-QD-059) | Machine (traceability/registry checks) + inspection |
| **incorrect** | Fact stated wrong | `spec/overview.md` missing ten exports and a whole package six commits after a prior fix (CCR-QD-034); `SWITCH_BUDGET` claimed two deliberate exceptions when there were four (CCR-QD-039) | Machine (api-surface, budgets) + inspection |
| **ambiguous** | Interpretable two ways, or unverifiable as written | Six documents claimed examples were "type-checked in CI" when no CI existed (CCR-QD-035); SCR bans "reasonable / as appropriate / user-friendly" (SPD-T2) | Inspection (checkability review) |
| **inconsistent** | Two statements disagree | Glossary `Revision` field drifted from its own latest Change History entry (CCR-QD-043); DoD table weaker or stronger than the real `pnpm check` chain (CCR-QD-026, CCR-QD-075) | Meta-gates + inspection |
| **extraneous** | Material present that the evidence does not support | Roadmap "current state" stale the day a release landed, caught by an adoption audit (roadmap.md Rev 1.30); URS scope table kept a stale "durable, tamper-evident" claim against ADR-QD-056's narrowing (urs.md Rev 1.21) | Inspection + not-claims review (VAL-P8) |

**Precedent.** `.reports/council/06-gxp-assurance.md` §9 (YAML record); `../qadi/spec/README.md` Document history (CCR-QD-034/035/039/043/059); `../qadi/spec/urs.md` Change History; `.reports/council/07-specs-docs-authoring.md` §12 (defect-density KPI row); `../10-cross-cutting/measurement.md`.

Worked record (effect-lean IDs, artifact 06 §9 field-for-field):

```yaml
inspection: GXP-FI-01
artifact: features/payment/payment.feature
revision: 3f9c21a
date: 2026-09-22
moderator: <identity>
attendees: [<identity>, <identity>]   # author absent from reviewers: no self-inspection on critical
urs: [URS-EL-001, URS-EL-006]
defects:
  - id: D-01
    location: "features/payment/payment.feature:31"
    severity: major                    # major | minor
    type: omission                     # omission | incorrect | ambiguous | inconsistent | extraneous
    description: "Scenario asserts a receipt but no REQ-EL tag binds it to URS-EL-006; unbound scenario (BDD-AP7 class)."
    action: "Add @REQ-EL-006; add RTM row; re-run check-traceability."
    owner: <identity>
    status: open                       # open | reworked | verified | deferred-by-change-control
  - id: D-02
    location: "features/payment/payment.feature:44"
    severity: minor
    type: ambiguous
    description: "'Timely confirmation' has no executable acceptance sentence."
    action: "Rewrite Then as observable state with bound; sweep CCR may batch."
    owner: <identity>
    status: reworked
metrics:
  loc: 180
  prep_hours: 3.0
  meeting_hours: 1.0
  defects_major: 1
  defects_minor: 1
  defect_density: 11.1                 # defects/KLOC -> KPI store (VAL-P3 feed)
```

### VAL-P4: Check traceability in both directions — the matrix build fails on asymmetry

**Grounding.** Artifact 06 §10 rules 1–2: *forward completeness* — every URS has ≥1 FR, every FR ≥1 BDD scenario; *backward validity* — every FR node and every BDD scenario carries an explicit `urs` backlink, and **the matrix build fails on asymmetry**: each backlink must mirror the referenced URS row's forward links. The link table is normalized into first-class nodes (`frs[].urs`, `bddScenarios[].urs` in the §10 JSON data model), not bare string arrays, so the comparison is mechanical. BDD-D1 (artifact 04 §1) states the same rule for the BDD layer: a missing link on either side is an inspection defect (BDD-G1).

**Mechanism.** The `check-traceability` gate + the traceability-matrix job (KPI-20) implement four assertions:

1. **Forward**: for every URS row, `links.fr` non-empty; for every FR, its BDD set non-empty (artifact 06 §10 rule 1; GXP-FI-00 exit "every URS traced to ≥1 FR").
2. **Backward**: for every `frs[i]` and `bddScenarios[j]`, the `urs` backlink set equals exactly the set of URS rows whose forward links name it — mirror or fail (artifact 06 §10 rule 2).
3. **No orphan metrics**: every KPI row carries the URS acceptance criterion it measures (§10 rule 3).
4. **Hash-linked evidence**: every evidence row cites the exact revision (§10 rule 4; GXP-AT-04).

Worked asymmetry case (the failure the mirror check exists for):

| Direction | State | Matrix build |
|---|---|---|
| Forward only | URS-EL-006 `links.bdd: [BDD-S07]`, but `bddScenarios[BDD-S07].urs: []` | **FAIL** — backlink does not mirror; the scenario is unreachable from its requirement |
| Backward only | `frs[API-TAC-03].urs: [URS-EL-009]`, but URS-EL-009's `links.fr` omits API-TAC-03 | **FAIL** — an FR claims a parent that does not acknowledge it |
| Symmetric | both directions agree | pass; the edge exists as two first-class nodes, not one string |

Threshold posture comes from artifact 05: KPI-20 (evidence completeness, URS→FR→DS→BDD→KPI→Evidence chain) is a phase-exit hard gate at **= 1.00** (KPI-G3, from P1); "a missing link fails; no waiver without CAPA record."

**Precedent.** `.reports/council/06-gxp-assurance.md` §10 (rules + data model); `.reports/council/05-kpis-metrics.md` §4 KPI-20, §5.1 KPI-G3; `.reports/council/04-bdd-strategy.md` §1 BDD-D1, §2 BDD-G1.

### VAL-P5: Enforce registry↔disk bidirectionality and ID closure — enumerate the checks, keep them enumerated

**Grounding.** qadi's `verify-traceability.sh` exists because "the predecessor specification allowed orphaned documents to accumulate because nothing checked that the files on disk matched the declared registry" (script header). Its **eight actual checks** are the template; effect-lean re-implements each as a named checker (`../20-appendices/checker-catalog.md`):

| # | qadi check (verbatim scope) | Effect-lean heir |
|---|---|---|
| 1 | Every `index.yaml` entry resolves to a file on disk, **and vice versa** — registry↔disk bidirectionality | `check-registries` (SPD-C1 #1) |
| 2 | Every `INV-QD-NNN` in `invariants.md` appears in `traceability.md` | `check-traceability` (SPD-C1 #2) |
| 3 | Every ADR file maps to an `ADR-QD-NNN` present in `traceability.md` | `check-traceability` |
| 3b | **Every `URS-QD-NNN` declared in `urs.md` appears in its traceability table — the double-reference rule**: the heading declares the requirement; the table is where it is tied to a behavior and a test; *"a requirement added without a row is a requirement nobody has to satisfy"* (script comment). SPD-C1 restates as: every URS has ≥2 references (heading + traceability row) | `check-traceability` |
| 4 | Every `REQ-QD-NNN` tag used in a `.feature` file is defined in `traceability.md` — **the REQ-tag definition check**: an undefined tag silently produces scenarios with no requirement | `check-traceability` + `@REQ-EL-*` cross-check (SPD-B4) |
| 5 | No broken relative markdown links; links inside fenced code blocks skipped; **a target that exists but is gitignored counts as broken** — three `.scratch/` links shipped in ADR-QD-036/037, resolved on the author's machine, red CI for five commits: "`-e` alone asks 'can *I* read this', the wrong question for a document others must read" | `check-links` (SPD-C1 #3) |
| 6 | Every test-file path cited in the traceability §4 table exists on disk — **existence only**, with the limits stated in the script: not the `Covers` cells, not behavior ranges, not coverage percentages (honesty rule, SPD-C3) | `check-traceability` (existence tier) |
| 7 | Every `CCR-QD-NNN` cited anywhere under `spec/` or `AGENTS.md` appears in the `spec/README.md` register; `KNOWN_SKIPS` (recorded numbering skips) and `KNOWN_GAPS` (cited-but-unbackfilled ids, an exact closed list) **fail in both directions** | `check-ccr` (SPD-C1 #9) |

**Mechanism.** `--strict` treats SKIP as FAIL at merge; default leniency for local iteration (SPD-C4; qadi usage line). Bidirectionality is the property that makes orphaned documents unmergeable in both directions — a file not in its registry, or a registry entry with no file (SPD-I4).

**Precedent.** `../qadi/spec/scripts/verify-traceability.sh` (all 8 checks read this session); `.reports/council/07-specs-docs-authoring.md` §4 SPD-I2/I4, §6 SPD-C1 rows 1/2/3/9.

### VAL-P6: Make every requirement and invariant checkable — an acceptance criterion a job or checklist can execute

**Grounding.** SCR discipline (@.agents/091-constance-heitmeyer.md): each requirement is a verifiable statement over defined monitored/controlled variables, and its acceptance criterion is "checkable without interpretation" (GXP-OP-03). Artifact 07's URS template (SPD-T2) operationalizes it: the `Acceptance:` field holds *"the sentence a CI job or inspection checklist executes to decide PASS/FAIL."* The invariant template (SPD-T4) has an `Enforcement:` field because *"an invariant nobody enforces is a wish."*

**Mechanism.** Three closure rules at validation time:

1. **Every URS/NFR acceptance criterion names its executor** — a CI job, a gate script, or a numbered inspection-checklist item. "Mechanically checkable" with no named mechanism fails GXP-FI-00. Ban list for requirement wording: "reasonable", "user-friendly", "as appropriate" (SPD-T2) — each is an acceptance criterion nobody can execute.
2. **Every INV names its enforcement mechanism** — test / property / REQ-EL scenario / gate script (SPD-T4), and the named thing must exist: qadi's NFR-QD-002 is enforceable because "`scripts/check-house-style.mjs` fails the build on them" (`../qadi/spec/urs.md` §4), not because someone intends it.
3. **Acceptance criteria name a business observable** — `Then the command exits 0` with nothing else is BDD-AP3: it gates nothing and manufactures false confidence. The checkable form binds verdict to observable state (artifact 04 §7).

The SCR pilot model (artifact 06 §2.1, GXP-RM-01..08) supplies the variable vocabulary; mode classes (`NORMAL` / `REGRESSION` / `DRIFT`) each carry a defined entry condition — the same "checkable without interpretation" bar applied to states.

**Precedent.** `.reports/council/06-gxp-assurance.md` §1.1 GXP-OP-03, §2, §2.1; `.reports/council/07-specs-docs-authoring.md` §5 SPD-T2/T4; `.reports/council/04-bdd-strategy.md` §7 BDD-AP3; @.agents/091-constance-heitmeyer.md; `../qadi/spec/urs.md` §4 NFR rows.

### VAL-P7: Keep gap registers that fail in both directions — known gaps, standing gaps, budgets

**Grounding.** A gap that exists only in someone's memory is a defect scheduled for rediscovery. qadi's URS document carries a permanent **§7 Known gaps** section whose stated rule is that *how a gap was found matters more than that it was fixed*: URS-QD-012 had no test and URS-QD-010 was verified only for attribute resolution — "both were discovered by writing the requirement down, not by writing code" (`../qadi/spec/urs.md` §7; closed as CCR-QD-010 and CCR-QD-009, and closing the second surfaced a further unrecorded gap — `RelationshipResolveError` propagation tested for attribute failures by test, relationship failures only by inspection). The roadmap applies the same honesty to itself: it "carries measured numbers and is maintained by hand, so it is the one to distrust first" (`../qadi/spec/roadmap.md`), and qadi records undecided states as standing gaps with dated counts instead of tidying them away (207-of-376 format failures, `../qadi/spec/process/definitions-of-done.md`).

**Mechanism.** Four registers, each with a both-directions failure mode:

| Register | Lives in | Fails when… |
|---|---|---|
| **KNOWN_GAPS** — cited-but-unbackfilled CCR ids, exact closed list (`KNOWN_GAPS="078 079 … 137"` in qadi) | verify script | A newly-cited id is missing (must be added *deliberately*, a reviewed admission) — or a backfilled id is still listed (stale budget). "Rather than this list quietly rotting stale in either direction" (`verify-traceability.sh` check 7 comment) |
| **KNOWN_SKIPS** — ids that never existed (numbering skips) | verify script | An id appears in prose without a row, or a skip becomes used without removal |
| **Known-gaps section** in normative docs (qadi urs.md §7 pattern) | each spec doc | A known limitation is documented nowhere, or a closed gap is not retired with its CCR |
| **Standing gaps in the DoD doc** (SPD-C2) | `spec/process/definitions-of-done.md` | Anything outside the gate exists without a dated count |

Budget-style enforcement generalizes qadi's `SWITCH_BUDGET` (CCR-QD-039): declare each exception *file → exact count* and fail in both directions, so a new exception needs a written reason and a removed one needs the document updated — because a rule "enforced by memory alone" had two documented exceptions where four existed.

Roadmap honesty adds the planning/spec boundary: qadi's roadmap states plainly "Nothing below is required for the library to be correct. These are gaps in confidence, ergonomics or reach," and its model documents carry `MOD-` ids precisely so "describing a capability cannot be mistaken for having verified one" (`../qadi/spec/README.md`) — inherited as MOD-EL, the one non-normative series (SPD-I1).

**Precedent.** `../qadi/spec/urs.md` §7; `../qadi/spec/roadmap.md`; `../qadi/spec/scripts/verify-traceability.sh` check 7; `../qadi/spec/README.md` (MOD rationale); CCR-QD-039; `.reports/council/07-specs-docs-authoring.md` §4 SPD-I2, §6 SPD-C2/C3.

### VAL-P8: Register every assumption; attach not-claims to every claim

**Grounding.** Neumann's editorial rule (@.agents/094-peter-g-neumann.md, *Computer-Related Risks* / RISKS): state assumptions, bounds, and exclusions explicitly, **because overstated assurance is itself a failure mode** — tracked as risk GXP-FM-05 with severity 10 (artifact 06 §6). Parnas adds the temporal rule (@.agents/098-david-l-parnas.md, *A Rational Design Process*): documents are maintained accurate *at review time*; the process was not linear and the docs must not pretend otherwise (GXP-NB-08; qadi urs.md §1 states its own retroactive authorship "plainly rather than disguising" it). Cofer supplies the auditor's frame (@.agents/093-darren-cofer.md, DO-333): verified goals, assumptions, and traceability data are first-class reviewable artifacts — not console output.

**Mechanism.** Two artifacts, both load-bearing at validation:

1. **Assumption register** (artifact 06 §13, seed GXP-AR-01..04; owned per GXP-DR-06): every row carries `Assumption | Carried by | Validation` — e.g. GXP-AR-04 "External contract vX accurately models vendor behavior over declared scope," carried by every claim citing that contract, validated by contract inspection (GXP-FI-04) + vendor evidence. Validation-time rule: every external system, pinned tool, or contract named in a spec resolves to an AR row with a non-empty Validation method; an assumption with no validation path is a major defect (VAL-P3 taxonomy: omission).
2. **Not-claims block** (artifact 06 §12, GXP-NB-01..08): binding on every report and client deck. SPD-G5 fixes the wording policy: the kernel-vs-report distinction (NB-01/02) is **copy-text, not paraphrase**. Also enforced here: `Proposed` ADRs may not be cited as evidence of behavior (qadi rule — status lines distinguish "Accepted — implementation deferred" and narrowing ADRs); `PROVEN`-class claims must cite an EV record (SPD-G4 "Accurate"); excluded behavior stays visible with reasons (GXP-DI-06, NB-04).

**Precedent.** `.reports/council/06-gxp-assurance.md` §12 (NB table + tripwires), §13 (AR seed), §3 GXP-DI-06, §5 GXP-SQ-07; `.reports/council/07-specs-docs-authoring.md` §9 SPD-G4/G5; @.agents/094-peter-g-neumann.md; @.agents/098-david-l-parnas.md; @.agents/093-darren-cofer.md; `../qadi/spec/README.md` (Proposed-status rule); `../qadi/spec/urs.md` §1 (retroactive honesty).

### VAL-P9: Close the stage with a verification report — evidence or it did not happen

**Grounding.** hex-di's component lifecycle ends at `verifications/final-verification.md`, and its real example (`../hex-di/spec/tooling/playground/verifications/final-verification.md`) shows the two properties that make such reports completion evidence rather than ceremony: a **status vocabulary** that survives bad news (`Status: Passed with Issues`, with the one failing test named, expected-vs-actual given, and attributed "pre-existing … unrelated to this spec"), and **evidence citations for every claim** (per-suite test counts, screenshot paths, file paths, section-by-section pointers). Rushby's certification posture (@.agents/090-john-rushby.md): structure verification reports so an auditor grants credit — FM as ordinary process evidence, not a parallel bureaucracy.

**Mechanism.** Report skeleton (SPD-T6 verification row, concretized from hex-di):

| Section | Content discipline |
|---|---|
| Header | Spec path · Date · Verifier · **Status: `Passed` / `Passed with Issues` / `Failed`** |
| Executive Summary | What was verified end-to-end, in counts (tasks, tests, examples) — hex-di's names all 38 tasks and 206+141 tests |
| Tasks Verification | Every task `[x]` with its phase; an explicit "Incomplete or Issues" list, even when the entry is `None` |
| Documentation Verification | Spec docs verified present; "Missing Documentation" section, even when `None` |
| Test Suite Results | Per-package pass/fail counts; every failure named with expected/actual and pre-existing-or-not attribution |
| E2E / live verification | What ran against the real surface, with evidence paths (screenshots, logs, report files) |
| Architecture Verification | Component hierarchy and pipeline as verified in source, with key implementation file paths |

Effect-lean status semantics: `Passed with Issues` is legal only when every issue is enumerated with attribution and none invalidates a `critical` claim; `Failed` must list blockers as exit-criteria items (§6). The report is contemporaneous evidence (GXP-DI-03: emitted at CI/verification time; back-filled reports invalid), committed into the evidence register as `GXP-EV-*` with the §58 `el-report/1` record, and the KPI gate pack renders into it (artifact 05 §5.2 archive rule). Completion vocabulary is qadi's, adopted verbatim: *"A requirement is not done because code exists that appears to satisfy it. It is done when a test would fail if the behaviour regressed"* (`../qadi/spec/process/definitions-of-done.md`) — plus, for this program, the proof gate accepting the invariant and the evidence record existing.

**Precedent.** `../hex-di/spec/tooling/playground/verifications/final-verification.md` (structure, status vocabulary, evidence citations); `.reports/council/07-specs-docs-authoring.md` §5 SPD-T6; `.reports/council/06-gxp-assurance.md` §3 GXP-DI-03, §11 GXP-DR-01; `.reports/council/05-kpis-metrics.md` §5.2; @.agents/090-john-rushby.md; `../qadi/spec/process/definitions-of-done.md` ("What 'done' excludes").

## 3. Machine enforcement

### 3.1 Gate table for this stage

Full inventory with script-by-script detail: `../20-appendices/checker-catalog.md`. The rows this stage owns:

| Gate | Verifies | Practice | Precedent |
|---|---|---|---|
| `check-registries` | index.yaml ↔ disk, both directions | VAL-P5 | qadi check 1 |
| `check-traceability` | INV/ADR/URS in RTM; URS double-reference (3b); `@REQ-EL-*` tags defined; five-anchor binding; forward ≥1 FR ≥1 scenario | VAL-P4, VAL-P5 | qadi checks 2/3/3b/4; artifact 06 §10 rule 1 |
| traceability-matrix build (KPI-20 job) | Backlinks mirror forward links — **fails on asymmetry**; chain = 1.00 at KPI-G3 | VAL-P4 | artifact 06 §10 rule 2; artifact 05 §4/§5.1 |
| `check-links` | Relative links resolve; gitignored targets are broken | VAL-P5 | qadi check 5 (`.scratch/`, five red commits) |
| `check-ccr` | CCR closure both ways; KNOWN_SKIPS/KNOWN_GAPS both-direction budgets | VAL-P7 | qadi check 7 |
| `check-dod-table` | DoD table ≡ actual `pnpm check` chain (meta-gate) | VAL-P1 | CCR-QD-075/026 |
| `check-verdicts` | `report.json` status/gate ≡ scenario `@verdict:` anchors | VAL-P9 | BDD-D6, artifact 04 §5.1 |
| `check-regression-evidence` | Claimed failing-run log committed before fix merges | VAL-P9 | GXP-DI-03 (SPD-C1 #11) |
| `check-prd-anchors` | Every `PRD §n` citation resolves uniquely (body numbering) | VAL-P5 | SPD-C8 collision finding |
| axiom audit (KPI-19) | No `sorryAx`/unapproved axioms in gated proofs | VAL-P8 | artifact 05 §4, = 0 absolute |
| `gate-check` (merge / phase scopes) | KPI gates; fail-closed on missing data; PENDING fails | VAL-P1 | artifact 05 §5.3 |

### 3.2 Execution semantics

- **One gate.** `pnpm check` is the definition of done; CI runs it and nothing else, but for a push of the plan alone (SPD-P3; qadi `.github/workflows/check.yml`, CCR-QD-036). The meta-gate keeps the DoD table honest, so the table can be quoted as evidence — which is only safe because it cannot drift (CCR-QD-075 lesson).
- **Strictness.** Doc checkers print PASS/FAIL/SKIP; `--strict` (merge context) counts SKIP as FAIL; local iteration defaults lenient (SPD-C4).
- **Ordering.** Milliseconds-cheap doc gates run before slow suites, so a drifted document fails before anything expensive starts (qadi placement rule: `check-api-surface` before the ninety-second mutation runs, "so a drifted document fails fast").
- **Fail-closed.** Missing measurement data is a FAIL, never a pass (artifact 05 §1); un-ratified thresholds hold at fail-closed PENDING (KPI-05/07 posture).
- **Numbering.** Gate numbers are stable anchors; append-only; renumbering is a CCR event with every citation updated (SPD-C5; qadi CCR-QD-108).
- **Declared limits.** Each checker documents what it does *not* verify in the DoD doc (SPD-C3; qadi check 6's "existence only" note). Honesty about gaps is what makes the rest believable.

### 3.3 Gap-detection checklist — what to run when you suspect a spec is incomplete

1. **Run the strict gate first.** `pnpm check` doc-gate subset with `--strict`. Asymmetries, orphans, broken links, and budget violations surface mechanically before any reading (VAL-P5; qadi checks 1–7).
2. **Forward-walk a sample.** Pick 5 random URS ids; walk URS → FR → scenario → evidence. Every hop must be an ID link, not prose. A hop that dead-ends is exactly qadi check 3b's "requirement nobody has to satisfy."
3. **Backward-walk a sample.** Pick 5 evidence records and 5 `.feature` tags; walk back to a URS row. Anything that cannot reach a requirement is an orphan (VAL-P4 backward validity).
4. **Diff registries against disk.** Every spec file in its `index.yaml`; every registry entry resolving. One-directional drift in either direction fails (VAL-P5).
5. **Sweep for unexecutable wording.** `grep -nE "reasonable|user-friendly|as appropriate" spec/` — each hit is an acceptance criterion no job can execute (VAL-P6, SPD-T2 ban).
6. **Sweep for automation claims and verify each names its gate.** Any "checked in CI / verified by tests / type-checked" phrase must cite the gate step that runs it — six qadi documents claimed CI existed when none did (CCR-QD-035). No named gate ⇒ major defect.
7. **Audit the budgets.** KNOWN_GAPS entries still cited-but-unbackfilled? KNOWN_SKIPS still unused? Any budget entry that is now wrong in either direction is a defect (VAL-P7).
8. **Check assumption closure.** Every external system, pinned tool, and contract named in the spec resolves to an AR row with a validation method (VAL-P8).
9. **Check not-claims.** Does the doc say what it does *not* claim? Are `Proposed` ADRs cited as if shipped? Does every `PROVEN`-class sentence cite an EV record? (VAL-P8.)
10. **If suspicion survives all of the above, inspect.** Schedule a Fagan inspection (VAL-P2) with a moderator and reader who did not author the artifact — no self-inspection. Omission of an idea nobody wrote down is found by a prepared reader, not by a script; qadi's own §7 gaps were found by writing requirements down, not by writing code.

## 4. Artifacts produced

| Artifact | Location | Format | Practice |
|---|---|---|---|
| Inspection record | `inspections/GXP-FI-0n-<slug>.yaml` | Artifact 06 §9 YAML: header (gate, artifact, revision, attendees, URS refs), `defects[]` (id, location, severity, type, description, action, owner, status), `metrics` (loc, prep/meeting hours, defects major/minor, density per KLOC) | VAL-P2, VAL-P3 |
| Updated traceability matrix | `spec/traceability.md` + matrix JSON | Artifact 06 §10 data model with mirrored `links`/backlink fields | VAL-P4 |
| Registry updates | `spec/**/index.yaml` | SPD-I4 schema; bidirectionally resolving | VAL-P5 |
| Gap-register deltas | verify-script budgets; urs/roadmap known-gaps sections; DoD standing-gaps | Exact closed lists; dated counts | VAL-P7 |
| Assumption-register rows | `assurance/` (GXP-DR-06) | GXP-AR row: Assumption / Carried by / Validation | VAL-P8 |
| Not-claims block | every report/deck | GXP-NB wording, copy-text for kernel-vs-report | VAL-P8 |
| Verification report | `spec/components/<slug>/verifications/final-verification.md` | §2 VAL-P9 skeleton; status vocabulary; evidence paths | VAL-P9 |
| Evidence records | `evidence/<year>/GXP-EV-*/` | report.json/md, ci-run.log, toolchain.lock, signatures.yaml (artifact 06 §11) | VAL-P9 |
| KPI feed rows | metrics store | Defect density (VAL-P3), KPI-16 ambiguity log, KPI-20 chain completeness | VAL-P3, VAL-P4 |

## 5. Failure modes

| Failure | Real precedent (read 2026-09-22) | Preventing practice |
|---|---|---|
| Gate described but not executed; readers quote the description as evidence | CCR-QD-075: devtools mutation in `pnpm check` since CCR-QD-067, tabled only at 075; misled a reader into reporting a partial score as whole | VAL-P1 (meta-gate `check-dod-table`; one gate, CI runs nothing else for a push with code) |
| Document drifts twice, then a third fix is an edit instead of a gate | CCR-QD-034: `overview.md` fixed, drifted again six commits later; gate caught 94 drifts on first run | VAL-P1 (a repeated drift is a gate trigger, not an edit) |
| Docs claim automation that does not exist | CCR-QD-035: six documents claimed "type-checked in CI"; no CI existed | VAL-P6 rule 1 + checklist step 6 (every claim names its gate) |
| Requirement heading exists; nobody has to satisfy it | URS-QD-033 without a traceability row from CCR-QD-073 until CCR-QD-095 | VAL-P5 check 3b (URS double-reference rule) |
| Links resolve on the author's machine, red CI everywhere else | Three `.scratch/` links (ADR-QD-036/037), gitignored targets, five red commits | VAL-P5 check 5 (gitignored = broken) |
| Change register falls behind the citations, repeatedly | Register backfills CCR-QD-112–117/119–122; CCR-QD-152 found freshly missing while the check was written | VAL-P7 (KNOWN_GAPS exact list, fails both directions) |
| Rule enforced by memory alone | CCR-QD-039: `switch` ban named two exceptions; four existed | VAL-P7 (file→exact-count budgets) |
| Shipped code with nothing normative between ADR prose and behavior | CCR-QD-058/059: `@qadi/http` fail-open endpoint; no behavior doc, no BEH ids, no traceability rows | VAL-P4 (backward validity — shipped behavior must reach a requirement row) + VAL-P2 (FI-02) |
| Evidence nobody else can reproduce | Hand-run mutation passes quoted into ADRs (CCR-QD-026/ADR-QD-025) | VAL-P1 (gates execute; evidence is CI-reproduced) + VAL-P9 (evidence paths in reports) |
| Known gaps quietly dropped instead of recorded | qadi urs §7: URS-QD-010/012 recorded because "how they were found matters more than that they are fixed" | VAL-P7 (known-gaps sections mandatory, retirement needs CCR) |
| Overstated assurance read as total correctness | GXP-FM-05 (S=10); NB-01..08; `Date.now()` predecessor shipped untestable evidence | VAL-P8 (assumption register + not-claims attached to every claim) |
| Verification report hides bad news in a green stamp | hex-di final-verification.md: "Passed with Issues" with the failing test named and attributed | VAL-P9 (status vocabulary semantics; issues enumerated or status is `Failed`) |

## 6. Stage exit criteria

All three heads must hold; each is checkable:

**Inspection.**
- [ ] Every document class touched this stage passed its gate (GXP-FI-00..02 minimum for specs/features; 03/04 when proofs/contracts changed), with a committed YAML record in `inspections/`.
- [ ] Metrics logged (loc, hours, defects by severity/type, density per KLOC) and fed to the KPI store.
- [ ] Zero open **major** defects — each is fixed or `deferred-by-change-control` with a CAPA-linked CCR.
- [ ] No self-inspection on `critical` artifacts (roster of attendees in each record).

**Machine gates.**
- [ ] `pnpm check` green, doc-gate subset under `--strict` (SKIP = FAIL).
- [ ] Traceability matrix builds with **zero asymmetry**: every backlink mirrors its URS row's forward links; forward chain URS ≥1 FR ≥1 scenario holds for every row; KPI-20 chain completeness = 1.00 (or the KPI-G3 deviation is a documented CAPA).
- [ ] Registry↔disk bidirectional on every `spec/` subdirectory; no gitignored link targets.
- [ ] Meta-gate confirms the DoD table equals the gate chain actually run.

**Gap registers populated.**
- [ ] KNOWN_GAPS and KNOWN_SKIPS current in both directions (no undeclared gap; no stale entry).
- [ ] Every known limitation of a touched document recorded in a known-gaps section (qadi urs §7 pattern) with its discovery note.
- [ ] Assumption register: every external/contract/tool assumption named by touched specs has a row with a validation method (GXP-AR format).
- [ ] Not-claims block attached to every produced report/deck; no `Proposed` ADR cited as behavior evidence; `PROVEN`-class sentences cite EV records.

**Completion evidence.**
- [ ] A verification report exists per validated component spec in the §2 VAL-P9 skeleton, with status from the fixed vocabulary and evidence paths for every claim; `Failed` reports enumerate blockers as the next stage's entry items.

## 7. Evidence index

| Claim | Source (read 2026-09-22) |
|---|---|
| Fagan roles, no self-inspection, process steps, identification-not-solution, defect log YAML, gates FI-00..04 entry/exit | `.reports/council/06-gxp-assurance.md` §9 |
| Severity (major/minor) and type taxonomy; defects/KLOC metric | `.reports/council/06-gxp-assurance.md` §9 (YAML `defect_density` field) |
| Forward completeness + backward validity; matrix fails on asymmetry; matrix JSON data model | `.reports/council/06-gxp-assurance.md` §10 |
| Evidence register classes, retention, GXP-DR-01..07 | `.reports/council/06-gxp-assurance.md` §11 |
| Not-claims GXP-NB-01..08; Neumann false-assurance rule; GXP-FM-05 | `.reports/council/06-gxp-assurance.md` §12, §6 |
| Assumption register GXP-AR-01..04; GXP-DR-06 ownership | `.reports/council/06-gxp-assurance.md` §13, §11 |
| SCR acceptance criteria; GXP-OP-03; RM variables/modes | `.reports/council/06-gxp-assurance.md` §1.1, §2, §2.1 |
| URS double-reference, REQ-tag check, registry bidirectionality, gitignored-links, CCR budgets, existence-only limits, `--strict` | `../qadi/spec/scripts/verify-traceability.sh` (checks 1, 2, 3, 3b, 4, 5, 6, 7) |
| Gate-described-not-executed (CCR-QD-075); weaker-than-real gate (CCR-QD-026); CI-runs-nothing-else; standing 207/376 gap; "done" excludes; check-api-surface origin (CCR-QD-034); SWITCH_BUDGET (CCR-QD-039); renumbering cost (CCR-QD-108) | `../qadi/spec/process/definitions-of-done.md`; `../qadi/spec/README.md` Document history |
| Normativity epigraph; MOD non-normativity; Proposed-not-evidence rule | `../qadi/spec/README.md` |
| Six docs claimed CI (CCR-QD-035); register backfills; CCR-QD-152; glossary drift (CCR-QD-043) | `../qadi/spec/README.md` (Rev 1.63 note, CCR rows 034/035/043) |
| Known-gaps section; retroactive honesty; URS-QD-010/012 gap stories; URS-QD-033 missing row; NFR enforcement examples | `../qadi/spec/urs.md` §1, §4, §7, Change History |
| "The one to distrust first"; stale current-state audit; standing-gap phrasing | `../qadi/spec/roadmap.md` |
| Verification report structure, status vocabulary, per-test evidence citations | `../hex-di/spec/tooling/playground/verifications/final-verification.md` |
| Checker inventory SPD-C1; single gate SPD-C2; declared limits SPD-C3; ergonomics SPD-C4; append-only numbering SPD-C5; URS/INV templates SPD-T2/T4; component lifecycle SPD-T6; Fagan mapping SPD-G2; doc-ALCOA+ SPD-G4; NB-4 division of labor; authoring-workflow gates | `.reports/council/07-specs-docs-authoring.md` §5, §6, §9, §10, §13 |
| BDD-G1 gate; BDD-D1 missing-link rule; BDD-AP3/7 anti-patterns | `.reports/council/04-bdd-strategy.md` §1, §2, §7 |
| KPI-20 = 1.00 gate, KPI-G3, fail-closed posture, `gate-check` semantics, waiver = CAPA | `.reports/council/05-kpis-metrics.md` §1, §4, §5 |
| Inspected-and-measured review; defect measurement | @.agents/089-michael-e-fagan.md |
| Reports/assumption registers for auditor credit; disappearing FM | @.agents/090-john-rushby.md |
| SCR method; checkable-without-interpretation | @.agents/091-constance-heitmeyer.md |
| DO-333 evidence taxonomy (goals, assumptions, traceability as reviewable artifacts) | @.agents/093-darren-cofer.md |
| RISKS false-assurance editorial standard | @.agents/094-peter-g-neumann.md |
| Rational-design-process honesty; documented assumptions | @.agents/098-david-l-parnas.md |
