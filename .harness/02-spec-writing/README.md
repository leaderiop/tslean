# 02 — Spec Writing: authoring every normative document class

> **Document ID:** HARNESS-02-SPEC · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This stage turns an idea record (`../01-idea/README.md`) into the normative documents everything downstream consumes: URS rows, behavior docs, invariant entries, ADRs, and per-component feature-spec sets. Its output is what stage 03 inspects (`../03-spec-validation/README.md`), stage 04 automates against (`../04-behavior-testing/README.md`), stage 05 implements against (`../05-implementation/README.md`), and stage 06 projects into user docs (`../06-docs-writing/README.md`). qadi states the relationship in one sentence: **"This specification is normative. Code follows it; where they disagree, one of them is a defect"** (`../qadi/spec/README.md`).

Inputs:

| Input | Source | Used for |
|---|---|---|
| Idea record, Proposed ADRs, scope boundary | `../01-idea/README.md` | Component spec sets, first ADR drafts |
| PRD body numbering (§11–16 use cases, §32–33 specs/conditions, §42 tiers, §57–58, §80–84, §111–117) | `PRD.md` | URS anchors, condition categories, tier-proportional depth |
| GXP-URS-01..12 + SCR requirements model GXP-RM-01..08 | `EL-COUNCIL-06` §2 | URS seed rows; monitored/controlled variable vocabulary |
| SPD-T1..T8 templates, SPD-I identifiers, SPD-C checkers | `EL-COUNCIL-07-SPECS` §§4–6 | Every skeleton and gate below; templates live in `../20-appendices/templates.md` |
| Precedent repos | `../qadi/`, `../hex-di/` | Format, allocation, lifecycle, and failure archaeology |
| Tier classification (§42) | artifact 06 §1 | Depth dial: `experimental` gets a paragraph, `critical` gets the full chain (SPD-P6, @.agents/090-john-rushby.md) |

Non-goals: human validation depth and gap analysis are stage 03; scenario automation is stage 04; the checker scripts themselves are cataloged in `../20-appendices/checker-catalog.md`, not built here. This document fixes what authors must produce so those stages have something to check.

## 2. Practices

### SPEC-P1: Write each URS statement as a single verifiable sentence over declared variables

**Grounding:** SCR's four-variable model — monitored inputs, controlled outputs, and requirements stated over them — is the regulated-industry precedent for pinning invariants at the spec layer before any Lean generation (`@.agents/091-constance-heitmeyer.md`, IEEE Software 1998 + TAME bridging requirements models to provers). `EL-COUNCIL-06` §2 seeds URS-EL with GXP-URS-01..12 and the vocabulary contract GXP-RM-01..08: monitored variables are what the system observes (source revision, runtime version, toolchain locks, external contract versions), controlled variables are what it decides (invariant status, policy tier, report, boundary declaration). Template: `../20-appendices/templates.md` (SPD-T2).

**Mechanism:** one requirement per URS entry: a heading that is the statement, a 2–4 sentence body over named variables, a `Rationale:` citing the PRD anchor and any predecessor defect, and an `Acceptance:` that is *the sentence a CI job or inspection checklist executes to decide PASS/FAIL* (SPD-T2). Words like "reasonable", "user-friendly", "as appropriate" are banned — they cannot be executed. Each statement quantifies over variables from the GXP-RM table; if it needs a variable the model does not declare, the model row comes first.

**Precedent:** GXP-URS-02's acceptance criterion defines "re-implementation" mechanically (a `.lean` file outside `proof/` declaring application logic, counted per CI run) — that is what "mechanical" means; a prose adjective would not survive it. GXP-URS-12's acceptance is directly executable: "Injected regression on a `critical` invariant blocks merge". qadi's URS-QD-003 shows the statement register: "the guarded operation must not run at all — not merely have its result discarded", rationale: "guarding a deletion must actually prevent the deletion" (`../qadi/spec/urs.md` §3).

### SPEC-P2: Structure the URS document for honesty: scope, assumptions, traceability, known gaps

**Grounding:** qadi's `spec/urs.md` is the reference structure (SPD-T2 elaboration): §1 purpose containing the retroactive-honesty statement, §1.1 in-scope/out-of-scope table, §5 Assumptions, §6 Traceability (`Requirement | Satisfied by | Verified by`), §7 Known gaps. Parnas's honesty rule — documents are maintained accurate-at-review-time, never pretending the process was linear — is why the structure is mandatory, not decorative (`@.agents/098-david-l-parnas.md`; SPD-P7; `../10-cross-cutting/evidence-gxp.md`).

**Mechanism:** the URS document carries all five sections from birth. Scope is drawn as a table and a boundary sentence of the qadi form "Qadi decides. It does not authenticate, persist, or administer" — anything the system cannot do correctly it does not offer. Assumptions are caller obligations stated as facts the design relies on. Every URS row appears in the traceability table with ≥1 satisfier and ≥1 verifier — `check-traceability` enforces ≥2 references per URS (SPD-C1 #2). Known gaps records requirements found asserted-but-unverified, with their closure records; it is kept after closure "because how they were found matters more than that they are fixed".

**Precedent:** qadi's §1 states plainly: "Requirements are written retroactively against a working implementation… They are therefore a faithful description of what exists, and a weaker instrument for discovering what is missing" (`../qadi/spec/urs.md` §1). Writing the document surfaced URS-QD-012 (a span emitted but never asserted — no test) and URS-QD-010 (short-circuit verified for attribute resolution only, not the more expensive relationship lookups); both closed with tests, and §7 keeps the record (CCR-QD-009/010). The traceability table itself drifts without the practice: URS-QD-033 shipped without its §6 row (added belatedly by CCR-QD-095, `../qadi/spec/urs.md` Change History 1.22).

### SPEC-P3: Author every behavior document from the fixed skeleton, in the same change as the behavior

**Grounding:** the qadi behavior template (`../qadi/spec/behaviors/06-services.md`; SPD-T3) — Document Control header, `## BEH-EL-NNN: <Title>` headings, reference blockquote, ASCII requirement fences, corrected-narrative asides, prev/next footer. Each document hides one capability's contract so a reader needs no other document to use it correctly (Parnas information hiding, `@.agents/098-david-l-parnas.md`; SPD-P8). Canonical skeleton: `../20-appendices/templates.md`.

**Mechanism:** every behavior doc has, in order:

````markdown
# NN — <Topic>
> **Document Control** (SPD-T1 table: ID / Revision / Effective Date / Status /
> Author role / Classification / Change History — every history entry cites a CCR-EL)
---
## BEH-EL-0NN: <Title>
> **Invariant:** [INV-EL-…](../invariants.md#…) · **See:** [ADR-EL-…](../decisions/…) · **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The <subject> SHALL/MUST … — one requirement per fence, RFC-2119 verbs.
```

<prose, tables, one worked example in a ```typescript fence that check-doc-examples compiles>
---
_Previous: [NN-1](…) | Next: [NN+1](…)_
````

The heading blockquote is not optional decoration: it is how `check-traceability` walks Behavior → Invariant → Decision → DoD in both directions (qadi §5 of the ID scheme: "The graph is therefore navigable in both directions"). Corrections land **in place** as dated `> **Corrected (CCR-EL-nnn).**` asides stating what the doc previously got wrong — never silent rewrites (SPD-P7). Revision and Effective Date must equal the latest Change History entry. And the doc changes in the **same change** as the behavior it describes — the qadi AGENTS §11 rule, loop-back obligation L1 in `../00-process-model/README.md`.

**Precedent:** the cost of skipping this document class is qadi's worst finding: `@qadi/http` shipped with **no behavior doc, no BEH-QD identifiers, no traceability rows** — "it entered the chain at the Decision link, so nothing normative sat between the ADR's prose and the code. That is how it came to contradict its own ADR in the place the ADR was most explicit", producing a served unannotated endpoint and two fail-opens (CCR-QD-058/059, `../qadi/spec/README.md` Document history). Revision drift is smaller but instructive: qadi's glossary Revision field lagged its own history for six revisions (CCR-QD-043). The corrected-aside format is BEH-QD-045's rewritten denial row (CCR-QD-114), which records the old false sentence, why it was false ("a wired resolver may answer `Unknown` too"), and what the new sentence claims instead.

### SPEC-P4: State universal claims as every-execution claims; state the space and the invariant before the transitions

**Grounding:** a `REQUIREMENT` fence is a universal claim over all executions, so it must be shaped to decompose: Floyd's discipline attaches a proof obligation to each edge of the flowgraph (`@.agents/055-robert-w-floyd.md`, *Assigning Meanings to Programs* 1967), and the Hoare triple `{P} op {Q}` is the spec layer's unit of meaning (`@.agents/054-c-a-r-hoare.md`, 1969 — "the shortest complete statement of what the spec layer compiles into"; monitors 1974 for the invariant-per-operation pattern). Lamport's workflow — specify the state space and the invariant first, then reason about behavior — is the ordering rule (`@.agents/058-leslie-lamport.md`, *Specifying Systems*). Artifact 07 SPD-T3 makes both explicit; BDD-D2 already binds scenarios to the triple shape.

**Mechanism:** two rules for every behavior doc that concerns stateful semantics:

| Rule | Statement | Consequence |
|---|---|---|
| Every-execution phrasing | Universal claims are written so one execution violating them is a counterexample — never as claims about the cases tested | The claim decomposes into per-edge proof obligations the Lean backend can discharge (Floyd); a claim phrased as test instances proves nothing beyond its examples |
| State-before-transitions | The doc states the state space and its invariants first, then the transitions, matching how the Lean model will carry them | Transitions are checked as invariant-preserving events (Event-B shape, SPEC-P12) instead of being reasoned about in isolation |

A BDD scenario is then just one `{P} op {Q}` instance of the fence: Given = P, When = op, Then = Q. If you cannot say what P and Q are for a fence, the fence is not yet a requirement — send it back to the three-amigos ritual (artifact 04 BDD-D2).

**Precedent:** qadi's fences read exactly this way: "`Qadi.enforce` never starts the effect it wraps unless the policy allows" (INV-QD-009) is an every-execution claim whose Source names the structural reason (`enforce` is `Effect.flatMap(permitted, () => self)`), and INV-QD-021 is titled "every policy explains" — universal by construction (`../qadi/spec/invariants.md`). The failure the phrasing prevents is the tested-instances trap qadi's mutation sweep exposed: every generated row held a well-typed integer, so both the property test and the unit test missed a coercion survivor; a single numeric string was the discriminator (ADR-QD-025 Context, E7 finding).

### SPEC-P5: An invariant entry is property + enforcement mechanism + implication — or it is not an invariant

**Grounding:** qadi's invariants document opens: "Properties that hold for every execution. Each names the mechanism that enforces it, **because an invariant nobody enforces is a wish**" (`../qadi/spec/invariants.md`). Format INV-QD-001, adopted as SPD-T4; artifact 06's evidence-register discipline is the same rule at program scale (`../10-cross-cutting/evidence-gxp.md`).

**Mechanism:** every `## INV-EL-0NN: <property name>` entry has exactly five parts:

| Field | Content | Standard |
|---|---|---|
| Property | One-line statement, universal over executions | Falsifiable by one counterexample (SPEC-P4) |
| **Source** | File + the mechanism that *structurally* enforces it | Not "the tests"; the schema, the type, the guard system that makes violation unrepresentable |
| **Implication** | The defect class it forecloses | Named concretely, with the predecessor defect where one exists |
| **Enforcement** | Test / property / `REQ-EL` scenario / gate script | Required field; missing = the entry is a wish, not an invariant |
| **Related** | Back-links to BEH/ADR | Keeps the graph navigable in both directions |

Scope changes are recorded as scoping, never absorbed: when a property's domain narrows, the entry says so with the change record ("Scoped, not universal, since CCR-QD-027", INV-QD-005). Where a checker's protection is partial, the entry says exactly what would slip past it.

**Precedent:** INV-QD-003's Source was corrected from "the one-directional type assertion" to the layered guard system that actually forecloses the gap, because "assignability checks one direction" and a union variant added without a schema member would still satisfy the assertion (`../qadi/spec/invariants.md` Rev 1.39). INV-QD-008's honesty paragraph is the model for checker limits: its gate is "a regex, not an AST match, so `crypto["randomUUID"]()`, an aliased import, or a hand-rolled id built from `crypto.getRandomValues` would pass it silently. Nothing else in the toolchain checks this property." And when `DecisionHistory` legitimately weakened reproducibility, the restatement ("given the same history") landed **in the change that shipped the port**, "on the grounds that left alone it would not become false loudly — it would weaken silently, and everything citing it would go on citing it" (CCR-QD-016).

### SPEC-P6: The ADR title is the decision sentence; the body answers context, alternatives, and consequences

**Grounding:** hex-di's ADR form (`../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md`, SPD-T5) — the title is a complete declarative sentence ("AuditTrailPort is mandatory for every guard() call; auditTrailAdapter is required in createGuardGraph(); logger and tracing remain optional soft dependencies"), so the index file reads as the decision record without opening a single file. qadi's index confirms the pattern works at scale: all 59 titles are sentences ("A cache stores the trace, not the decision, and the key is the security boundary", ADR-QD-031, `../qadi/spec/decisions/index.yaml`). Parnas: one document, one hidden decision (SPD-P8).

**Mechanism:** ADR body, in order:

| Section | Content | Standard |
|---|---|---|
| Blockquote | `Status / Date / Extracted-from` (provenance when extracted during a restructure) | Status field mirrored in `decisions/index.yaml` (SPEC-P7) |
| `## Context` | The question and the forces, including what went wrong before | Written so the decision is forced, not styled |
| `## Decision` | One paragraph + code where the shape *is* the decision | Title already states it; body justifies it |
| `## Alternatives considered` | Each rejected alternative **with the reason it lost** | Naming them is what makes the decision reviewable later |
| `## Consequences` | `**Positive** / **Negative** / **Trade-off accepted**` bullets | Negative bullets are mandatory; an ADR with no cost is a slogan |

Templates: `../20-appendices/templates.md`.

**Precedent:** recording alternatives is what caught qadi's fail-open: ADR-QD-036's Alternatives section rejected "annotate-and-forget" **by name** — "it inverts this library's fail-closed posture … by making the *absence* of a permission requirement mean 'unguarded'" — and the rejected alternative shipped anyway with a test asserting it correct (CCR-QD-059); the written alternative is what made the contradiction provable. ADR-QD-025 shows the consequences register done right, including the negative: threshold 80 chosen because "the threshold should be the bar the project committed to, not the number it happens to hit", and a measured table naming `Evaluate.ts` at 77.85% — the most important file with the least meaningful assertions — "recorded rather than fixed here" so the finding would not be buried in the tooling commit.

### SPEC-P7: Run ADR status as a lifecycle: Proposed until behavior+invariant+scenario exist; narrowing chains in both directions

**Grounding:** qadi's status narrative (`../qadi/spec/README.md`): ADR-QD-018..024 were each written *Proposed* first — recording a decision whose implementation had not landed — and moved to Accepted "when the capability shipped with its behaviour, invariant and scenario". Qualified statuses and narrowing chains are encoded in the Status line **and** mirrored in `decisions/index.yaml` (SPD-I4/T5). `../10-cross-cutting/change-control.md` owns the general CCR/ADR lifecycle; this practice is the spec-writing side.

**Mechanism:**

| Status | Meaning | Citation rule |
|---|---|---|
| `Proposed` | Implementation has not landed; may record a decision the roadmap requires settled before code | **May not be cited as evidence of behavior** (qadi: "nothing may cite a Proposed decision as evidence of behaviour") |
| `Accepted` | Capability exists with behavior, invariant, and scenario | Citable |
| `Accepted — implementation deferred` | Decided, not built (ADR-QD-049) | Citable for direction, never for shipped behavior |
| `Accepted — narrows ADR-EL-0NN` | Accepted and implemented as a scoped narrowing of an earlier decision (ADR-QD-054/056) | Reader must follow the chain; "citing any of the three as evidence of shipped behaviour means reading its Status line, not just its top-level status word" |
| `Accepted — narrowed by ADR-EL-0NN` | The original decision, annotated forward when superseded in substance | Mandatory forward pointer on the narrowed ADR |

Narrowing is recorded **in both directions** — the narrow ADR says `narrows`, the broad ADR says `narrowed by` — and both Status fields live in the ADR file *and* `index.yaml`; `check-registries` fails on file/registry divergence (SPD-I4). ADR change history notes record status edits with their reason.

**Precedent:** the forward pointer is the part that fails without a rule: ADR-QD-008 was superseded in substance for eleven error tags by ADR-QD-060/072, but "this entry had received no equivalent forward pointer" until the 100-lens audit added one — the index had already recorded the pattern for the newer pair, the older ADR was the one left stale (`../qadi/spec/decisions/008-error-taxonomy.md` header). Staleness compounds: ADR-QD-025 needed a correction blockquote (CCR-QD-119) because both halves of its decision sentence had gone stale — six Stryker runs instead of one, and mutation no longer the last gate step. Both directions matter: the chain ADR-QD-059 ("narrowed by ADR-QD-074") ↔ ADR-QD-074 ("narrows ADR-QD-059") is how the Node-floor change stays findable from the original gate-placement decision (`../qadi/spec/decisions/index.yaml`).

### SPEC-P8: Specify each component as a versioned feature-spec set with continuous global section numbers

**Grounding:** hex-di's feature-spec lifecycle (`../hex-di/spec/tooling/playground/`: IDEA → README → 01-overview → domain files → 09-definition-of-done → tasks → planning/orchestration.yml → verifications/final-verification.md), adopted as SPD-T6 for each toolchain component (extractor, IR, Lean backend, CLI, BDD harness) under `spec/components/<slug>/` with `SPEC-EL-<slug>` IDs and an `index.yaml` registry. Basili's experience-factory logic is why the set is versioned and reusable rather than per-project ad hoc (`@.agents/096-victor-r-basili.md` via artifact 07; `../10-cross-cutting/measurement.md`).

**Mechanism:** the lifecycle, one row per file:

| Stage | File | Discipline |
|---|---|---|
| Idea | `IDEA.md` | Raw pitch: What / Key Goals / Non-Goals / Dependencies. Deliberately informal; **no IDs yet** |
| Index | `README.md` | Metadata (Packages / Version / Status), Summary, ToC mapping every file to its **continuous global section numbers** |
| Overview | `01-overview.md` | §1.1 What Is · §1.2 Goals · §1.3 Non-Goals · §1.4 Version Scope ("Everything described here is in scope for \<phase\>") |
| Domain | `02..N-*.md` | Section numbers continue across files; **each section is the traceability target for tasks and tests** |
| DoD | `NN-definition-of-done.md` | See SPEC-P9 |
| Tasks | `tasks.md` | See SPEC-P10 |
| Dispatch | `planning/orchestration.yml` | See SPEC-P10 |
| Verification | `verifications/final-verification.md` | See SPEC-P10 |

The numbering rule is the load-bearing part: sections are allocated globally across the set, so splitting a file never renumbers what tasks and tests cite. hex-di's playground proves the convention survives a 10-file set: file `01` holds sections 1–4, and the DoD file `09` holds sections 43–46 — "43 Test Requirements for `@hex-di/devtools-ui`, 44 for `@hex-di/playground`" (`../hex-di/spec/tooling/playground/README.md` ToC). Component specs enter the DP-phase GxP gates via artifact 06 §1.2's DS row.

### SPEC-P9: Draw the boundary first: Contains / Does-NOT-Contain tables and DoD test tables with declared mutation targets

**Grounding:** hex-di `01-overview.md` §3.2 Package Boundaries (Contains vs Does-NOT-Contain per package) and `09-definition-of-done.md` (per-area DoD tables + mutation targets) — Parnas information hiding "made checkable by eye" (SPD-T6; `@.agents/098-david-l-parnas.md`). Mutation floors from artifact 07 SPD-C7: inherit qadi's `break: 80`, component specs may raise it.

**Mechanism:** two tables before any behavior prose:

1. **Boundary table** — per package/module: Contains vs Does NOT Contain, hex-di style: `@hex-di/devtools-ui` contains "Panels, graph/tree/timeline renderers, theme system… `InspectorDataSource` interface" and does NOT contain "WebSocket code, connection management, code editor, sandbox, CLI". A capability appearing in neither column is a spec gap; appearing in both is a boundary violation.
2. **DoD test tables** — test-file-convention tree first, then `#### DoD <section>.<n>: <contract>` tables (columns: # / Test / Description), one per area, each ending with a declared mutation target. hex-di: "DoD 40.2.1: InspectorDataSource Contract", 5 tests, "**Mutation testing target**: >95%"; panel work enumerated as "7 panels × 5 tests = 35 component tests", ">90% per panel" (`../hex-di/spec/tooling/playground/09-definition-of-done.md`). Type-level sections (`.test-d.ts`) get their own rows.

The declared target is what turns a mutation score into an acceptance criterion: a survivor is a finding against a number, not a vibe.

**Precedent:** qadi's `break: 80` with "**no ignore list**: a mutant that cannot be killed is a finding to record, not a number to suppress. If one becomes necessary it needs an ADR of its own" (ADR-QD-025) — and its first run produced exactly the kind of finding the target exists to force: 1345 mutants, 141 survived, and the distribution was the finding — "`Evaluate.ts` 77.85% … **the most important file in the library has the least meaningful assertions**". hex-di's per-area targets (>95% for contract-critical seams, >90% for rendering) show the target scaling with criticality, the same proportionality as SPD-P6.

### SPEC-P10: Tasks cite spec sections; dispatch is data; the verification report states the truth

**Grounding:** hex-di's execution half of the lifecycle — `tasks.md`, `planning/orchestration.yml`, `verifications/final-verification.md` (SPD-T6). The exact-pointer convention makes task→spec→test traceability trivial for both humans and dispatching agents.

**Mechanism:**

1. **Tasks** carry two pointers in the body: `**Spec:** <file> Section N` and `**Tests (k):** Spec Section <DoD id>`. hex-di Task 5: "`**Spec:**` `02-shared-infrastructure.md` Section 5.4 (third implementation)" … "`**Tests (5):**` Spec `09-definition-of-done.md` Section 43.2.1" (`../hex-di/spec/tooling/playground/tasks.md`). File header: `## Context` (spec path + key decisions) and `## Parallelization` as an ASCII DAG (hex-di: Phases 1-2 ∥ 3-4 after Phase 0, Phase 5 merges both tracks).
2. **Dispatch** is data, not prose: `task_groups: [{name: "Phase N: … (Tasks A-B)", claude_code_subagent: implementer}]` — the same schema our `task` subagent dispatch consumes; a group name maps 1:1 to a phase header in tasks.md ("Phase 1: Shared Data Layer - devtools-ui (Tasks 4-8)", `../hex-di/spec/tooling/playground/planning/orchestration.yml`).
3. **Verification report** closes the set with a header (Spec / Date / Verifier / **Status: Passed | Passed with Issues | Failed**), an Executive Summary, and numbered sections: Tasks Verification · Documentation Verification · Test Suite Results · E2E verification with evidence paths · Architecture Verification (artifact 07 SPD-T6; artifact 06 report discipline, §58). A pre-existing failure is named as pre-existing with its expected/actual values — the status word must survive an auditor reading section 4.

**Precedent:** hex-di's report demonstrates the honesty clause live: Status "Passed with Issues", 206/206 playground tests but "140/141 … 1 pre-existing theme token failure unrelated to this spec", with the exact mismatch named (`--hex-bg-primary` expected `#1e1e2e`, implementation `#1a1a2a`) and E2E claims backed by screenshot paths (`../hex-di/spec/tooling/playground/verifications/final-verification.md`). "Evidence or it did not happen" is the same ALCOA+ contemporaneity rule the evidence layer applies everywhere else (`../10-cross-cutting/evidence-gxp.md`, GXP-DI-03).

### SPEC-P11: Allocate identifiers at writing time: registry-first, permanent, contiguous, blocks of eight

**Grounding:** qadi's `spec/process/requirement-id-scheme.md` (§2 registry, §3 allocation rules as REQUIREMENT fences, §5 reference syntax, §6 directory registries) elaborated by SPD-I1..I4; the ID spine itself is documented in `../10-cross-cutting/traceability.md`. Artifact 07's authoring workflow puts allocation **before drafting**: "Allocate IDs (URS/BEH/INV + REQ-EL) → register in index.yaml → Draft" (§10 flow).

**Mechanism:**

| Rule | Statement | Enforcement |
|---|---|---|
| Registry-first | One table (the ID scheme doc) is the single source of prefix truth; every `spec/` subdirectory carries `index.yaml`; a file on disk but not in the registry — or the reverse — fails verification | `check-registries` |
| Writing-time allocation | IDs are allocated when the document is drafted, not retrofitted; new IDs enter `index.yaml` **and** the RTM in the same change | `check-traceability` (every URS/INV/ADR in the RTM; ≥2 refs per URS) |
| Permanent | A withdrawn requirement keeps its ID marked `Withdrawn`; numbers are never reused — "Reuse would silently repoint every existing cross-reference" | Withdrawal recorded; gaps only via recorded withdrawal |
| Contiguous + blocks of 8 | Allocation is contiguous within a series; BEH IDs are allocated in blocks of eight per file "so that later sub-requirements can be inserted without renumbering a neighbouring file" | `check-registries` + KNOWN_SKIPS-style budgets that **fail in both directions** (SPD-I2) |
| Reference syntax | Cross-references are relative links whose text is the ID: `[INV-EL-003](../invariants.md#inv-el-003-…)` | `check-links`; the anchor *fragment* is **not verified** — say so in the scheme doc rather than pretend otherwise (SPD-I3) |

The `MOD-EL` series stays the one **non-normative** series: planning records carry it "precisely so that describing a capability cannot be mistaken for having verified one" (`../qadi/spec/README.md`); a record becomes normative only by acquiring BEH/INV/REQ IDs.

**Precedent:** the block discipline is visible in qadi's own ranges — file 01 uses BEH-QD-001–006 of block 001–008, file 02 uses 009–012 of 009–016, file 06 uses 041–044 of 041–048 (`../qadi/spec/README.md` Behaviors table): neighbors never renumber. Number-permanence is number-, not spelling-, permanence: the infix rename EG→QD (CCR-QD-005) re-spelled `BEH-EG-001` → `BEH-QD-001` "and no number was reused or withdrawn" (`../qadi/spec/process/requirement-id-scheme.md` §1). The registry rule exists because its absence had a name already: it is "the mechanism the predecessor specification lacked, which allowed orphaned documents to accumulate" (§6).

### SPEC-P12: Constrain every normative sentence: RFC-2119 verbs, PRD §33 condition shapes, requires/ensures form

**Grounding:** PRD §32 — a specification may define Precondition, Postcondition, Invariant, Refinement, State transition, Assumption, Contract — with the governing principle quoted verbatim: "Specifications should remain close to business terminology and not force developers to encode every requirement directly as low-level Lean." PRD §33 fixes the six condition categories with canonical shapes. The formal anchors: Dafny's requires/ensures ergonomics and Boogie-level contract language (`@.agents/059-k-rustan-m-leino.md`); VDM's proof-obligation taxonomy — satisfiability and invariant preservation per operation — as "an operational checklist for the obligation generator" (`@.agents/061-cliff-b-jones.md`); Event-B machines/contexts/events with guards, invariants preserved by every event, per-event obligation status (`@.agents/060-jean-raymond-abrial.md`); wp as the mechanical derivation of `requires` from `ensures` (`@.agents/056-edsger-w-dijkstra.md`); Gries for the onboarding path — write the spec, derive the invariant, prove before coding (`@.agents/057-david-gries.md`).

**Mechanism:**

| Device | Rule | Source |
|---|---|---|
| Normative verbs | RFC-2119 `MUST`/`MUST NOT`/`SHOULD`/`MAY` inside `REQUIREMENT`/`RECOMMENDED` fences; one requirement per fence | qadi fences; SPD-T3 |
| Preconditions | Stated as predicates over named variables, e.g. `amount > 0` | PRD §33.1 |
| Postconditions | `success → receipt.paymentId = input.paymentId` shape — outcome ⇒ observable fact | PRD §33.2 |
| State invariants | `∀ reachable state s, balance(s) ≥ 0` — quantified over *reachable* states | PRD §33.3 |
| Relational properties | `same request + same idempotency key → equivalent observable result` | PRD §33.4 |
| Conservation / authorization | `successful transfer → total ledger value preserved`; `successful sensitive operation → permission was present` | PRD §33.5–33.6 |
| Contracts | `spec({ name, requires: […], ensures: […] })` — business terms; `requires` may be derived from `ensures` mechanically (wp), but the author writes both when derivation is not obvious | PRD §32; Dafny/Boogie shape |
| Obligations | Every operation carries the VDM pair — satisfiability + invariant preservation — and every Event-B-style event carries guard-preservation; the generator emits them per §34, the author never hand-invents them | Jones; Abrial |

**Precedent:** qadi's fences use exactly this register with the enforcement named in the same breath: "Services MUST be declared with `Context.Service<Self, Shape>()(...)`; `Effect.Service`, `Context.Tag` and `Context.GenericTag` MUST NOT be used" (`../qadi/spec/behaviors/06-services.md`, BEH-QD-041). NFR-QD-002 shows the statement/enforcement pairing done backwards-and-forwards: "Public APIs must not require `any` or type assertions to use. The codebase itself contains none: `scripts/check-house-style.mjs` fails the build on them" (`../qadi/spec/urs.md` §4). The counter-example discipline is the budget rule: house-style exceptions are *counts in a table* that fail in both directions, because the un-scripted version claimed two exceptions where there were four (CCR-QD-039).

## 3. Machine enforcement

Every practice above has a gate; the full inventory and per-script details live in `../20-appendices/checker-catalog.md` (SPD-C1). The writing-stage view:

| Practice | Gate | Fails when |
|---|---|---|
| SPEC-P2, P11 | `check-registries.mjs` | `index.yaml` entry without file, file without entry, ID outside its registry table |
| SPEC-P1, P2, P5, P11 | `check-traceability.mjs` | URS/INV/ADR missing from the RTM; URS with <2 references; `@REQ-EL-*` tag undefined; five-anchor binding incomplete (BDD-G1) |
| SPEC-P3, P6 | `check-links.mjs` | Any relative markdown link in `spec/`+`docs/` unresolved — **gitignored targets count as broken** |
| SPEC-P3 | `check-doc-examples.mjs` | Any TypeScript example fence in `spec/`+`docs/` that does not compile or import what it uses |
| SPEC-P3, P8 | `check-api-surface.mjs` | `spec/overview.md` missing an export, naming a non-existent one |
| SPEC-P9, P10 | `check-dod-table.mjs` | The DoD table ≠ the actual `pnpm check` chain (the meta-gate that makes the table un-lying) |
| SPEC-P12 | `check-house-style.mjs` | Budgeted exceptions (allowed switches, allowed untraced paths) over or under budget — **both directions** |
| SPEC-P3, P6, P7 | `check-ccr.mjs` | CCR-EL cited anywhere but absent from the register, or vice versa; stale KNOWN_SKIPS |
| SPEC-P1 | `check-prd-anchors.mjs` | Any "PRD §n" citation resolving to zero or multiple headings in body numbering (SPD-C8) |
| SPEC-P9 | `stryker run` per package | Mutation score < 80 (`break: 80`) once packages exist; survivors escalate to ADRs, never ignored |

Ordering and ergonomics (SPD-C2/C4/C5): cheap doc gates run before slow suites so a drifted document fails before anything expensive starts; every checker prints a PASS/FAIL/SKIP table and takes `--strict` (SKIP must fail at the merge gate, default-leniency for local iteration); gate numbers are append-only stable anchors — insertion renumbers and is a CCR event updating every citation.

What the gates deliberately do **not** verify (SPD-C3): structure, registries, links, compilability, binding — not semantic truth. Truth comes from proofs (kernel), tests, and inspection (stage 03's Fagan gates GXP-FI-00/02 for URS/spec docs, no self-inspection on `critical`). A normative statement that nothing checks is either inspected or declared unchecked in the doc's own limits section (SPD-P2) — "a gate that is described but not executed is worse than no gate, because it is quoted as evidence" (ADR-QD-025, CCR-QD-075).

## 4. Artifacts produced

| Artifact | Location | ID series | Consumed by |
|---|---|---|---|
| URS entries + scope/assumptions/gaps sections | `spec/urs.md` | `URS-EL-NNN` / `NFR-EL-NNN` | Stage 03 inspection; RTM; KPIs |
| Requirements-model variable rows | `EL-COUNCIL-06` §2.1 continuation | `GXP-RM-*` | Spec authors, proof obligations |
| Behavior documents | `spec/behaviors/NN-*.md` | `BEH-EL-NNN` (blocks of 8) | Stage 04 scenarios; stage 05 same-change rule |
| Invariant entries | `spec/invariants.md` | `INV-EL-NNN` | Proof gate (stage 05); RTM |
| ADRs + status registry | `spec/decisions/NNN-*.md` + `index.yaml` | `ADR-EL-NNN` | Every stage; auditors |
| Component feature-spec sets | `spec/components/<slug>/` (8 files per SPEC-P8) | `SPEC-EL-<slug>` | Stage 04 test tables; stage 05 tasks + dispatch; orchestration |
| Registry updates | per-directory `index.yaml` | — | `check-registries` |
| Traceability rows | `spec/traceability.md` | — | RTM spine (`../10-cross-cutting/traceability.md`) |
| CCR-EL rows | `spec/README.md` document history | `CCR-EL-NNN` | Audit trail (SPD-C6; `../10-cross-cutting/change-control.md`) |

Every normative edit to any of the above opens a CCR-EL row in the same change — dated, one-paragraph narrative of what changed and what defect or decision motivated it (SPD-C6); trivial typos batch into a sweep CCR.

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Feature ships with no normative doc between ADR prose and code; the ADR's *rejected* alternative ships and is asserted correct (fail-open endpoint) | qadi `@qadi/http`: no behaviors entry, no BEH IDs, no traceability rows (CCR-QD-058/059) | SPEC-P3 (same-change skeleton) + loop-back L1 |
| Gate described in docs but never executed — and quoted as evidence | qadi mutation gate history: "A gate that is described but not executed is worse than no gate" (ADR-QD-025; CCR-QD-075) | §3 single-gate rule; `check-dod-table` meta-gate |
| Six documents claim examples are "type-checked in CI" when no CI existed | qadi repo-wide drift sweep (CCR-QD-035) | SPEC-P3 (evidence claims only for executed checks) + `check-doc-examples` |
| Behavior doc's own tables drift from reality — twice — while tests stayed green ("four services" → "five" when there were six) | qadi BEH-QD-042 heading history; `check-api-surface` built after the second drift, caught 94 on first run (CCR-QD-025/034) | SPEC-P3 + `check-api-surface` |
| Superseding decision leaves the original ADR stale; contradiction discoverable only by audit | ADR-QD-008 narrowed by ADR-QD-060/072 with no forward pointer until the 100-lens audit | SPEC-P7 (narrowing in both directions, registry-mirrored) |
| ADR's decision sentence rots against the toolchain (one Stryker run → six; "last step" → step 16-21) | ADR-QD-025 Rev 1.2 correction (CCR-QD-119); step-number drift fixed by naming position not index (CCR-QD-038) | SPEC-P7 + CCR discipline (SPD-C6) |
| House rule "enforced by memory": budget claims 2 exceptions, code contains 4 | qadi `SWITCH_BUDGET` (CCR-QD-039) | SPEC-P12 + `check-house-style` both-direction budgets |
| New requirement lands without its traceability row; discovered only in a later audit | URS-QD-033 missing from §6 since CCR-QD-073, backfilled by CCR-QD-095 | SPEC-P2 + `check-traceability` |
| Invariant's Source cites a mechanism weaker than claimed (one-directional type assertion; wrong collection named) | INV-QD-003 restatement; INV-QD-033 `HashSet`→`Set` correction (Rev 1.39) | SPEC-P5 (Source = the structural mechanism) |
| Invariant weakens silently when a feature lands; everything citing it keeps citing it | INV-QD-008 restated "given the same history" in the shipping change (CCR-QD-016) | SPEC-P5 (scope changes recorded as scoping, in the same change) |
| Document Control fields drift from the doc's own history | qadi glossary Revision lagged its latest entry for six revisions (CCR-QD-043) | SPEC-P3 (revision/date = latest history entry, checked) |
| Verification report claims a clean pass; the one failure is real and unexplained | hex-di playground report instead names its 1 pre-existing failure with expected/actual — the positive precedent (`verifications/final-verification.md`) | SPEC-P10 (status word + named issues) |

## 6. Stage exit criteria

A writing-stage change is done when all of the following hold — machine-checked items are marked ⚙ and run in `pnpm check` (SPD-C2); human-checked items route to stage 03:

- [ ] ⚙ Every new document carries the Document Control header; Revision and Effective Date equal the latest CCR'd history entry.
- [ ] ⚙ Every new ID was allocated before drafting, is contiguous in its series, sits in its block of 8 (BEH), and appears in `index.yaml` **and** the RTM.
- [ ] ⚙ Every `## BEH-EL` heading carries the Invariant/See/DoD blockquote; every REQUIREMENT fence holds exactly one RFC-2119 requirement; every TypeScript example compiles.
- [ ] ⚙ Every `INV-EL` entry names Source mechanism, Implication, Enforcement, and Related back-links; scoped invariants carry their scoping CCR.
- [ ] ⚙ Every ADR title is the decision sentence; Status fields agree between file and `index.yaml`; every narrowing appears in both directions; no `Proposed` ADR is cited as behavior evidence anywhere.
- [ ] ⚙ Every component spec set: ToC section numbers continuous across files; boundary tables present; DoD tables carry mutation targets; tasks cite `Spec: <file> Section N` + `Tests (k)`; `orchestration.yml` groups match phase headers; `final-verification.md` status truthful with evidence paths.
- [ ] ⚙ Every URS row has a mechanical acceptance criterion and ≥2 traceability references; scope/assumptions/known-gaps sections exist and are current.
- [ ] ⚙ Every CCR-EL cited anywhere exists in the register, and the register has no uncited entries.
- [ ] GXP-FI-00 (URS & design records) and GXP-FI-02 (spec docs & component specs) inspection scheduled for `critical`-tier documents, with an inspector who is not the author.
- [ ] Universal claims phrased as every-execution claims; stateful docs ordered state-space → invariants → transitions; each fence maps to a `{P} op {Q}` the FM engineer accepts.
- [ ] Known gaps discovered while writing are recorded in the URS §7-equivalent section with closure records or open entries — never dropped.

## 7. Evidence index

| Claim | Source |
|---|---|
| "Normative; code follows it; disagreement is a defect" + load-bearing-ADR table + status narrative | `../qadi/spec/README.md` |
| URS structure: retroactive honesty (§1), scope table (§1.1), Assumptions (§5), Traceability (§6), Known gaps (§7); NFR acceptance-by-script (NFR-QD-002/004/005) | `../qadi/spec/urs.md` |
| URS gaps found by writing: URS-QD-012 (no test), URS-QD-010 (half-verified); traceability row backfill | `../qadi/spec/urs.md` §7 + Change History 1.22 (CCR-QD-009/010/095) |
| Behavior template: Document Control, ref blockquotes, REQUIREMENT fences, corrected asides, prev/next footer, service-table drift narrative | `../qadi/spec/behaviors/06-services.md` (BEH-QD-041..045; CCR-QD-114) |
| Invariant format + "an invariant nobody enforces is a wish"; Source/Implication/Enforcement/Related; honest checker limits; scoping records | `../qadi/spec/invariants.md` (INV-QD-001/003/005/008; Rev 1.39 history) |
| ADR anatomy: title-as-sentence, Context/Decision/Alternatives/Consequences with measured table + threshold reasoning | `../qadi/spec/decisions/008-error-taxonomy.md`, `../qadi/spec/decisions/025-mutation-testing.md` |
| Title-is-the-sentence + Extracted-from provenance | `../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md` |
| Status lifecycle (Proposed→Accepted), qualified statuses, narrowing chains both directions, registry status fields | `../qadi/spec/README.md` (Decisions section); `../qadi/spec/decisions/index.yaml` (ADR-QD-008/049/054/056/059/072/074) |
| ID scheme: registry table, permanence, contiguity, blocks of 8, reference syntax + unverified anchors, directory registries, MOD non-normativity | `../qadi/spec/process/requirement-id-scheme.md` §1–6; `../qadi/spec/README.md` (identifier scheme + MOD note) |
| Feature-spec lifecycle: README ToC with continuous sections (DoD file 09 = sections 43–46), version-scope sentence, boundary tables, DoD test tables with mutation targets, `.test-d.ts` | `../hex-di/spec/tooling/playground/README.md`, `01-overview.md`, `09-definition-of-done.md` |
| Tasks citing spec sections; parallelization DAG; orchestration task_groups schema; final-verification honesty (Passed with Issues, named pre-existing failure, screenshot evidence) | `../hex-di/spec/tooling/playground/tasks.md`, `planning/orchestration.yml`, `verifications/final-verification.md` |
| URS seed + SCR monitored/controlled variables + modes | `EL-COUNCIL-06` §2, §2.1 (GXP-URS-01..12, GXP-RM-01..08) |
| Templates SPD-T1..T8, identifiers SPD-I1..I4, checkers SPD-C1..C8, workflow §10, KPIs §12, boundaries §13 | `EL-COUNCIL-07-SPECS` (`.reports/council/07-specs-docs-authoring.md`) |
| Specification-condition categories and canonical shapes; spec API principle | `PRD.md` §32–33 (body numbering, lines 1809–1902) |
| Hoare triples/monitors; Floyd per-edge obligations; state-space-first; Dafny requires/ensures + Boogie; VDM obligation taxonomy; Event-B machines/events; wp derivation; Gries pedagogy | `@.agents/054-c-a-r-hoare.md`, `@.agents/055-robert-w-floyd.md`, `@.agents/058-leslie-lamport.md`, `@.agents/059-k-rustan-m-leino.md`, `@.agents/061-cliff-b-jones.md`, `@.agents/060-jean-raymond-abrial.md`, `@.agents/056-edsger-w-dijkstra.md`, `@.agents/057-david-gries.md` |
| SCR method and TAME requirements-to-prover bridge; documented assumptions/information hiding | `@.agents/091-constance-heitmeyer.md`, `@.agents/098-david-l-parnas.md` |
| Where this stage sits in the loop; loop-back obligations L1–L6; roles | `../00-process-model/README.md` |

Sibling references: templates `../20-appendices/templates.md` · checkers `../20-appendices/checker-catalog.md` · failure archaeology `../20-appendices/evidence-catalog.md` · ID spine `../10-cross-cutting/traceability.md` · evidence layer `../10-cross-cutting/evidence-gxp.md` · change control `../10-cross-cutting/change-control.md` · metrics `../10-cross-cutting/measurement.md`.
