# Effect Lean Council — Artifact 07: Specification & Documentation Authoring System

> **Document ID:** EL-COUNCIL-07-SPECS · **Version:** 0.1-draft · **Date:** 2026-09-22 · **Status:** Draft for council ratification
> **Scope:** The authoring system for every specification and document the Effect Lean program produces: repository doc architecture, identifier scheme, document templates, machine checks ("specs scripting"), BDD adoption, fixture discipline, GxP integration, the authoring workflow, rollout, and the KPIs that measure the doc system itself.
> **Relation to prior artifacts:** Artifact 04 defines the BDD loop, five-anchor binding, and runner contract; artifact 06 defines the GxP operating model (URS, ALCOA+, Fagan gates, evidence register). This artifact defines **how documents get written, organized, checked, and changed** so that 04's loop and 06's operating model are enforceable from day one.
> **Basis (PRD body numbering, per artifacts 04/06):** §11–§16 use cases, §17 P1–P6, §32–33 specs & conditions, §42 policy tiers, §55 boundaries, §57 TCB, §58 report, §59–60 coverage & KPIs, §80–84 verdicts & proof resilience, §111–117 change control & contracts.
> **Precedent studies (evidence-first):** `../qadi/` — a normative, mechanically-verified spec system with 24-step merge gate, Gherkin BDD on `@effect-cucumber/vitest`, and CCR change control. `../hex-di/` — an audience-split docs system with a feature-spec lifecycle, per-entity spec triples, and layered fixture infrastructure. Roster clusters C7 (spec engineering), C11 (testing & review), C12 (GxP assurance), C13 (delivery & process) via `@.agents/`.

## Contributors

| Persona | File | What this artifact takes from them |
|---|---|---|
| David L. Parnas | @.agents/098-david-l-parnas.md | Each spec document hides one design decision; documented assumptions as first-class artifacts; docs maintained accurate-at-review-time, never pretending the process was linear (SPD-P7, SPD-A2). |
| Victor R. Basili | @.agents/096-victor-r-basili.md | GQM derivation of every doc-system metric; experience-factory reuse of proven invariant patterns (SPD-K). |
| Watts S. Humphrey | @.agents/100-watts-s-humphrey.md | Authoring effort and doc-defect escape rates are measured before being improved (SPD-K). |
| Michael E. Fagan | @.agents/089-michael-e-fagan.md | Inspection gates per document class, defects classified and counted (SPD-G2; artifact 06 §9). |
| Constance Heitmeyer | @.agents/091-constance-heitmeyer.md | SCR-style requirements: each URS statement verifiable over defined variables (SPD-T2; artifact 06 §2). |
| John Rushby | @.agents/090-john-rushby.md | Proportionality: doc discipline scales with criticality tier; FM evidence as ordinary process, not parallel bureaucracy (SPD-P6, SPD-G1). |
| Leslie Lamport / C.A.R. Hoare | @.agents/058-leslie-lamport.md, @.agents/054-c-a-r-hoare.md | State-space and invariant stated before behavior; a scenario is `{P} op {Q}` in business clothing (SPD-T2/T3). |
| John Hughes / Koen Claessen | @.agents/085-john-hughes.md, @.agents/084-koen-claessen.md | Property taxonomy and generator/shrink discipline for the PBT supplement; shrunk failures become fixtures (SPD-F4). |
| Matthew Flatt | @.agents/099-matthew-flatt.md | Documentation as a language-tower product: reading tiers, navigability, diagnostics-quality applied to docs (SPD-A3). |
| Grigore Roșu | @.agents/071-grigore-rosu.md | One specification, many projections — carried from BDD-D1 into the whole doc system (SPD-P1). |

---

## 1. Purpose and provenance

Artifacts 04 and 06 already fix the *normative loops* (three-amigos → inspection → automation → proof gate; URS → ALCOA+ → evidence register). What neither fixes is the **document production system**: where documents live, how they are identified, which conventions they follow, what mechanically prevents them from drifting, and how a change to one document obligates changes to others. Both precedent repos solved this problem, differently and instructively:

| Question | qadi's answer (adopted) | hex-di's answer (adopted) |
|---|---|---|
| What stops docs from drifting? | Every claim mechanically checked: `spec/scripts/verify-traceability.sh --strict` (8 checks), `check-doc-examples.mjs`, `check-api-surface.mjs`, `check-dod-table.mjs` — all steps of one merge gate, `pnpm check`, which "CI runs and nothing else" | Source-of-truth hierarchy + generated indexes ("Auto-generated … Do not edit manually") where drift cannot be hand-introduced |
| How are documents identified? | Permanent prefix IDs (`BEH-/INV-/ADR-/REQ-/URS-/MOD-/CCR-QD-NNN`), contiguous, never reused, allocated in blocks of 8 per file | Global entity namespaces (`PG/STR/CMP/ACT/EVT`, `BEH-SF-NNN`) with YAML `$ref` linking |
| How do docs relate? | Traceability hub `spec/traceability.md`: Behavior → Source → Test → Invariant → Decision → Scenario; every `## BEH` heading carries an `Invariant/See/DoD` ref blockquote; every invariant carries `Related:` back-links | `docs/spec-map.md` + `onboarding-map.md` routers; tiered persona reading paths (User / Contributor / AI agent / Auditor) |
| What is the unit of change control? | `CCR-QD-NNN` change-control records registered in `spec/README.md`, cited by every doc's Change History; script-enforced register coverage | ADR `Extracted-from` provenance lines; superseding updates the original ADR's Status |
| How is BDD wired? | `@effect-cucumber/gherkin + @effect-cucumber/vitest`; `SharedWorld` = `Context.Service` holding one `Ref<WorldState>`; step files split domain×keyword; `.feature` tags carry `@REQ-QD-NNN` joining the traceability chain | Cucumber tier inside a 6-tier pyramid; SpecForge `.feature` steps reference global entity IDs, "validated against the YAML graph, not freeform" |
| How are features specified before build? | — (spec-first normative docs) | Full lifecycle: `IDEA.md → 01-overview … 0N-definition-of-done.md → tasks.md → planning/orchestration.yml → verifications/final-verification.md`, continuous section numbers across files |
| Where do test fixtures live? | BDD package with `Bridge.ts` world methods; pinned golden/negative corpora feeding the toolchain gates | `@hex-di/testing` (builders, partial mocks that throw on unstubbed, graph snapshots) + per-lib `testing/` packages + cross-library pre-wired fixture graphs with `reset()` |

Both repos also document their own failures, which is the strongest evidence of all: qadi's CCR register records a shipped fail-open HTTP endpoint that existed because "nothing normative sat between the ADR's prose and the code" (CCR-QD-058/059), and a merge gate that was *described but not executed* (CCR-QD-075) — "a gate that is described but not executed is worse than no gate, because it is quoted as evidence." These two failure modes — **unwritten normative layer** and **undescribed-enforced gate** — are precisely what this artifact's machine checks exist to prevent.

**SPD-D1 — the authoring system adopts qadi's enforcement skeleton, hex-di's audience architecture, and keeps artifact 04/06 decisions supreme.** Where a precedent practice conflicts with an existing council decision (e.g. qadi's plain `Scenario:` style vs artifact 04's `Rule:`/`Scenario Outline:` conventions), the council artifact governs and the conflict is recorded in §14 (open points), not silently resolved.

---

## 2. Principles

| ID | Principle | Grounding |
|---|---|---|
| SPD-P1 | **One specification, many projections.** The Lean model is machine truth; `spec/` is its human-normative statement; Gherkin features are business projections; `docs/` are usage projections. Two independently maintained statements of one rule are a defect by construction. | BDD-D1 (artifact 04); @.agents/071-grigore-rosu.md |
| SPD-P2 | **Not machine-checked ⇒ not normative.** A rule that nothing enforces is enforced by memory alone (qadi's `SWITCH_BUDGET` finding: a rule claiming two exceptions when there were four). Every normative statement in `spec/` is either checked by a script, inspected under GXP-FI, or explicitly declared unchecked in the doc's own limits section. | qadi `check-house-style.mjs` CCR-QD-039; `verify-traceability.sh` |
| SPD-P3 | **One merge gate.** `pnpm check` *is* the definition of done; CI runs it and nothing else. A CI workflow enumerating its own steps would be a second definition of done and drift from the DoD table exactly as qadi's `spec/overview.md` drifted from its exports — twice, producing `check-api-surface.mjs` and `check-dod-table.mjs`. | qadi `spec/process/definitions-of-done.md` CCR-QD-034/036 |
| SPD-P4 | **Identifiers are permanent.** A withdrawn requirement keeps its ID marked `Withdrawn`; numbers are never reused; allocation is contiguous; behavior IDs are allocated in blocks of eight per file so neighbors never renumber. | qadi `process/requirement-id-scheme.md` §3 |
| SPD-P5 | **Audience-split with declared precedence.** `spec/` for contributors, AI agents, auditors (contract-oriented, ID-cross-referenced); `docs/` for users (task-oriented, example-heavy). On conflict: `spec/` wins on design truth, `docs/` wins on prose quality — stated in one place (`docs/spec-map.md`). | hex-di `docs/spec-map.md`, `docs/onboarding-map.md` |
| SPD-P6 | **Proportionality.** Document ceremony scales with the §42 criticality tier of what is specified (`critical > important > advisory > experimental`), never with the author's enthusiasm. An `experimental` behavior gets a paragraph; a `critical` invariant gets the full chain. | @.agents/090-john-rushby.md; PRD §42; artifact 06 §1 |
| SPD-P7 | **Corrected, never silently rewritten.** Doc history is append-only: corrections land as dated `> Corrected (CCR-EL-nnn).` asides recording what the doc previously got wrong and why, exactly where the wrong claim stood. Git keeps the rest. | qadi corrected-narrative asides (e.g. `behaviors/06-services.md` CCR-QD-114); GXP-AT-01; @.agents/098-david-l-parnas.md |
| SPD-P8 | **Each document hides one design decision.** `spec/` decomposes by information hiding — a behavior doc hides its capability's contract; an ADR hides one decision and its alternatives — so a reader of one document needs no others to use it correctly. | @.agents/098-david-l-parnas.md; @.agents/099-matthew-flatt.md |
| SPD-P9 | **Fixtures and examples are evidence.** A golden fixture, a world builder, a compiled doc example: each is pinned, deterministic, traced to an ID, and CI-executed. Documentation examples that are not compiled are folklore (qadi: six documents claimed examples were "type-checked in CI" when no CI existed — CCR-QD-035). | qadi CCR-QD-035; hex-di frozen fixture archetypes |
| SPD-P10 | **The doc system measures itself.** Gate catches, inspection defect densities, binding coverage: collected as GQM metrics (§12), reviewed like any other quality data, feeding the same KPI artifact as proof-maintenance cost. | @.agents/096-victor-r-basili.md; @.agents/100-watts-s-humphrey.md |

---

## 3. Repository documentation architecture

**SPD-A1 — tree.** One repository, two doc roots, one gate. `spec/` is normative (contributor/agent/auditor-facing); `docs/` is user-facing; everything machine-generated has a designated home.

```text
effect-lean/
├── PRD.md                        # product requirements (body numbering is the citation target; see SPD-C8)
├── spec/                         # NORMATIVE — contributors, AI agents, auditors
│   ├── README.md                 # master index + CCR-EL register (qadi QADI-00 pattern)
│   ├── urs.md                    # SCR-style URS (GXP-URS rows move here from artifact 06 §2 at DP-0 close)
│   ├── overview.md               # toolchain API surface, gate-checked by check-api-surface
│   ├── glossary.md               # terms of art + where Effect Lean narrows an industry sense
│   ├── invariants.md             # INV-EL entries: property + enforcement mechanism
│   ├── behaviors/                # BEH-EL normative behavior docs + index.yaml
│   ├── decisions/                # ADR-EL records + index.yaml (status field authoritative)
│   ├── subset/                   # supported-subset adoption records (MOD-EL) — planning, never normative
│   ├── components/               # per-component feature specs (SPD-T6 lifecycle) + index.yaml
│   ├── traceability.md           # RTM hub: URS → FR → DS → BDD → KPI → Evidence + per-ID tables
│   ├── process/                  # requirement-id-scheme.md, definitions-of-done.md + index.yaml
│   └── scripts/                  # verify-traceability.sh + check-* gate scripts
├── docs/                         # USER-FACING (PRD §79 set; hex-di taxonomy)
│   ├── README.md  spec-map.md  onboarding-map.md  glossary.md  architecture.md
│   ├── getting-started/  guides/  api/  patterns/
│   ├── runbook.md  debug-playbook.md
│   └── test-pyramid.md           # tier → script → CI mapping + flake policy (SPD-B8)
├── features/                     # BDD use-case layer: *.feature + step-definitions/ (SPD-B2..B4)
├── fixtures/                     # golden/ negative/ worlds/ apps/ (SPD-F1)
├── tools/bdd/run.sh              # deterministic step-map runner (artifact 04 §5.1, BDD-D5)
├── proof/                        # Spec/ Contracts/ Generated/ Proof (PRD §17 P3 layout)
├── evidence/                     # GXP-EV records, capa/, toolchain locks (artifact 06 §11)
├── inspections/                  # GXP-FI inspection records, one YAML per inspection
├── qualification/                # GXP-SQ supplier/tool qualification records
├── assurance/                    # trust model, TCB, assumption register (GXP-DR-06)
└── .reports/                     # council artifacts (design-stage record) + review/ inspection defect logs
```

**SPD-A2 — precedence chain** (hex-di's source-of-truth hierarchy, one sentence each): `spec/` is canonical for what the toolchain *is and guarantees*; `docs/` is canonical for how to *use* it; `PRD.md` is canonical for *why it exists and what it must not claim*; `AGENTS.md`/`CONTRIBUTING.md` are canonical for *how we work*, and summarize — never restate — rules that live in `spec/process/`. Where the same fact appears twice, exactly one location is marked authoritative and the other links to it; `check-registries` (SPD-C1) fails orphan duplicates.

**SPD-A3 — reading tiers.** `docs/spec-map.md` carries the tiered paths: *User* (docs/README → getting-started → guides → patterns), *Contributor* (architecture → `spec/<area>/overview` → behaviors → decisions), *Auditor/Compliance* (assurance/ → evidence/ → `spec/traceability.md` → artifact 06), and an *AI-agent* path (AGENTS.md → `spec/process/` → `spec/traceability.md` → component spec) since agents are a first-class audience of this repo.

**SPD-A4 — council artifact migration.** At DP-0 close, artifacts 01–07 are the *design-stage record* under `.reports/council/`; the living normative documents they seed (URS rows, BDD conventions, GxP policy) are extracted into `spec/` and `features/`, and each extraction is one CCR-EL record citing the artifact it came from. The `.reports/bdd/features/*.feature` files move to `features/` verbatim (they are already the automation source of record per BDD-D8); `.reports/council/` is then frozen as the design archive — its value is historical, and GXP-DR rules keep it retrievable.

---

## 4. Identifier scheme

**SPD-I1 — registry.** Infix `EL`. One table in `spec/process/requirement-id-scheme.md` is the single source of ID truth; the checker (SPD-C2) enforces it.

| Prefix | Meaning | Defined in | Notes |
|---|---|---|---|
| `URS-EL-NNN` / `NFR-EL-NNN` | User / non-functional requirement | `spec/urs.md` | Seed = artifact 06 §2 `GXP-URS-01..12` (renumber once, cross-map in CCR-EL-001; the GXP IDs remain the assurance-case references) |
| `BEH-EL-NNN` | Functional behavior requirement | `spec/behaviors/NN-*.md` headings | Blocks of 8 per file |
| `INV-EL-NNN` | Runtime invariant | `spec/invariants.md` | Each names its enforcement mechanism |
| `ADR-EL-NNN` | Architecture decision | `spec/decisions/NNN-*.md` | Status lives in the file **and** `decisions/index.yaml` |
| `REQ-EL-NNN` | BDD-testable acceptance requirement | `features/**/*.feature` tags | Joins the traceability chain; scenario identity stays `BDD-Snn` per BDD-T1 |
| `MOD-EL-NNN` | Supported-subset / model adoption record | `spec/subset/NN-*.md` | **The one non-normative series** — "describing a capability cannot be mistaken for having verified one"; a record becomes normative only by acquiring BEH/INV/REQ IDs |
| `SPEC-EL-<slug>` | Component feature spec | `spec/components/<slug>/` | SPD-T6 lifecycle documents |
| `DoD n` | Definition-of-done gate number | `spec/process/definitions-of-done.md` | Stable anchors; append, never insert (SPD-C7) |
| `CCR-EL-NNN` | Change control record | `spec/README.md` document history | The doc-level change record (SPD-G3) |
| `EL-*` | Document ID | Document Control headers | Every `spec/` and `docs/` page carries one |
| `BDD-Snn`, `BDD-Tn`, `BDD-Dn`, `BDD-Pn`, `KPI-nn`, `EV:*`, `GXP-*` | Already owned by artifacts 04/05/06 | — | This artifact only *links* to them |

**SPD-I2 — allocation rules** (qadi §3 verbatim discipline): permanent; contiguous; gaps only via recorded withdrawal; `KNOWN_SKIPS`/`KNOWN_GAPS` budgets in the verify script fail **in both directions** (an undeclared gap fails, and so does a stale budget entry).

**SPD-I3 — reference syntax.** Cross-references are relative markdown links whose text is the identifier: `[INV-EL-003](../invariants.md#inv-el-003-...)`. Heading anchors are GitHub slugs; the anchor *fragment* is not verified (qadi states this limitation in its own scheme doc — we repeat the honesty rather than pretend otherwise).

**SPD-I4 — registries.** Every `spec/` subdirectory carries `index.yaml`:

```yaml
kind: behaviors
package: effect-lean
infix: EL
entries:
  - id: "BEH-EL-001"
    file: "01-extraction.md"
    title: "01 — Extraction"
```

Decisions add `status:` with narrowing chains recorded in both directions (`Accepted — narrows ADR-EL-024` / `narrows ADR-EL-016`), exactly as qadi encodes ADR-QD-054/056. The registry is authoritative: a file on disk but not in the registry — or the reverse — is a verification failure. This is the mechanism that makes orphaned documents unmergeable.

---

## 5. Document templates

**SPD-T1 — Document Control header (every `spec/` and `docs/` page).** A blockquote table directly under the title:

```markdown
> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-BEH-06 |
> | Revision       | 1.3 |
> | Effective Date | 2026-10-01 |
> | Status         | Effective |          <!-- Draft | Effective | Withdrawn -->
> | Author         | <role, not just name> |
> | Classification | Functional Specification |   <!-- or Process / User Documentation / Planning -->
> | Change History | 1.3 (2026-10-01): <what and why> (CCR-EL-014)<br>1.2 (…): … (CCR-EL-009) |
```

Every Change History entry cites a CCR-EL number; `check-ccr` (SPD-C6) fails any citation absent from the register. Revision and Effective Date must match the latest history entry (qadi's glossary drifted exactly here — CCR-QD-043).

**SPD-T2 — URS entry** (SCR-formed, per artifact 06 §2; @.agents/091-constance-heitmeyer.md):

```markdown
### URS-EL-013 — <single verifiable statement over defined variables>
<2–4 sentence statement. Named monitored/controlled variables per the SCR model
(GXP-RM-01..08). No "reasonable", "user-friendly", "as appropriate".>
Rationale: <why; cite the PRD anchor and any predecessor defect>
Acceptance: <mechanically checkable criterion — the sentence a CI job or inspection
checklist executes to decide PASS/FAIL>
```

**SPD-T3 — behavior document** (`spec/behaviors/NN-<topic>.md`, qadi template):

````markdown
# NN — <Topic>
> Document Control (SPD-T1)
_Previous: [NN-1 — …](./…) | Next: …_
---
## BEH-EL-0NN: <Title>
> **Invariant:** [INV-EL-0NN](../invariants.md#…) · **See:** [ADR-EL-0NN](../decisions/…) · **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The extractor SHALL … RFC-2119 verbs. One requirement per fence.
RECOMMENDED: …
```

<prose, tables, one worked example — a ```typescript fence that check-doc-examples compiles>
````

State-space and invariant before behavior (Lamport): where the behavior concerns stateful semantics, the doc states the state space and invariants first, then transitions — matching how the Lean model will carry them. Universal claims are stated as *every execution* claims so they decompose into per-edge proof obligations (Floyd), not just tested instances (Hoare-triple shape: Given = P, When = op, Then = Q — BDD-D2 already binds scenarios to this).

**SPD-T4 — invariant entry** (`spec/invariants.md`):

```markdown
## INV-EL-0NN: <property name>
<One-line property statement.>
**Source**: <file + mechanism that structurally enforces it>
**Implication**: <the defect class it forecloses>
**Enforcement**: <test / property / REQ-EL scenario / gate script — "an invariant
nobody enforces is a wish">
**Related**: [BEH-EL-0NN](…), [ADR-EL-0NN](…)
```

**SPD-T5 — ADR** (`spec/decisions/NNN-<slug>.md`). Title **is the decision sentence** (hex-di ADR-GD-012 pattern). Body: blockquote `Status / Date / Extracted-from (provenance)`; `## Context` (the question, including forces); `## Decision`; `## Alternatives considered` (each rejected alternative with the reason it lost); `## Consequences` with `**Positive** / **Negative** / **Trade-off accepted**` bullets. Lifecycle: `Proposed` ADRs record decisions whose implementation has not landed and **may not be cited as evidence of behavior** (qadi rule); `Accepted` requires the capability to exist with behavior, invariant, and scenario; qualified statuses (`Accepted — implementation deferred`, `Accepted — narrows ADR-EL-024`) are stated in the Status line and mirrored in `index.yaml`. For proof-bearing decisions, add the artifact 06 §5 kernel-trust framing: what the kernel guarantees vs what the toolchain merely reports.

**SPD-T6 — component feature-spec lifecycle** (hex-di pipeline, GxP-gated). Each toolchain component (extractor, IR, Lean backend, CLI, BDD harness) gets `spec/components/<slug>/`:

| Stage | File | Content discipline |
|---|---|---|
| Idea | `IDEA.md` | Raw pitch: What / Key Goals / Non-Goals / Dependencies. Deliberately informal; no IDs yet. |
| Index | `README.md` | Metadata block (Packages/Version/Status), Summary, ToC mapping every file to its **continuous global section numbers** |
| Overview | `01-overview.md` | `1.1 What Is` · `1.2 Goals` · `1.3 Non-Goals` · `1.4 Version Scope` ("Everything described here is in scope for <phase>") · Architecture with **Contains / Does-NOT-Contain** boundary tables (Parnas information hiding, made checkable by eye) |
| Domain | `02..N-*.md` | Numbered sections continue across files (hex-di: DoD file `09` holds sections 43–44). Each section is the traceability target for tasks and tests. |
| DoD | `NN-definition-of-done.md` | Test-file-convention tree; `#### DoD <section>.<n>: <contract>` tables (`| # | Test | Description |`); **mutation-testing target per area** (>80% initial, per SPD-C7's gates when the package exists); `.test-d.ts` type-level sections |
| Tasks | `tasks.md` | `## Context` (spec path + key decisions) · `## Parallelization` ASCII DAG · phase headers · checkbox tasks whose body cites `**Spec:** <file> Section N` and `**Tests (k):** Spec Section <DoD id>` — the exact-pointer convention that makes task→spec→test traceability trivial for both humans and dispatching agents |
| Dispatch | `planning/orchestration.yml` | `task_groups: [{name: "Phase N: … (Tasks A-B)", claude_code_subagent: implementer}]` — same schema for our `task` subagent dispatch |
| Verification | `verifications/final-verification.md` | Header (Spec/Date/Verifier/**Status: Passed / Passed with Issues / Failed**) · Executive Summary · numbered sections: Tasks Verification · Documentation Verification · Test Suite Results · E2E verification with evidence paths · Architecture Verification. Evidence or it did not happen. |

Component specs carry `SPEC-EL-<slug>` IDs, are registered in `spec/components/index.yaml`, and enter the DP-phase gates of artifact 06 §1.2 (the DS row: "design decisions documented … assumption documentation complete").

**SPD-T7 — `docs/` page types** (hex-di taxonomy, PRD §79 set): getting-started (installation, core-concepts, first-application), guides (per integration; incl. `testing-strategies.md` and `test-pyramid.md`), api/ (generated where possible; exports must appear in `spec/overview.md` anyway), patterns/, plus the four hubs (`spec-map.md`, `onboarding-map.md`, `glossary.md` — inline only the ~7 cross-cutting terms and link per-area glossaries — and `architecture.md` opening with a key-decisions table linking the ~10 load-bearing ADRs). Docs carry frontmatter (`title`, `description`) and a Document Control footer linking the governing spec doc.

**SPD-T8 — feature files.** Governed entirely by artifact 04 §3: first-line ID comment, five-anchor tags, `Rule:` per business rule, `Scenario Outline` + `Examples` for data-driven cases, business-language purity for use-case scenarios, `@REQ-EL-NNN` feature-level tag joining the traceability chain (SPD-B4). A docstring paragraph under each `Feature:` states the invariant in one sentence. The Gherkin in artifact 04 §4 mirrors files on disk byte-for-byte (BDD-D8) — after SPD-A4 migration, `features/` on disk is the source of record and the council mirror is the archived copy.

---

## 6. Machine checks — "specs scripting"

**SPD-C1 — the checker inventory.** Every row is a doc-invariant with a script; the table lives in `spec/process/definitions-of-done.md` next to the gate that runs it. "A gate that is described but not executed is worse than no gate."

| # (DoD n) | Script | Doc-invariant enforced | Precedent |
|---|---|---|---|
| 1 | `check-registries.mjs` | Every `index.yaml` entry resolves on disk; no orphan `.md` outside its registry (README exempt) | qadi verify-traceability checks 1+5 |
| 2 | `check-traceability.mjs` | Every INV/ADR/URS appears in the RTM; every URS has ≥2 references (heading + traceability row); every `@REQ-EL-*` tag in `features/` is defined in the RTM; every `BDD-Snn` has a §6 row consistent with artifact 04's skeleton; five-anchor binding completeness per BDD-D1 | qadi checks 2/3/3b/4 + BDD-G1 binding linter |
| 3 | `check-links.mjs` | Every relative markdown link in `spec/` + `docs/` resolves; **gitignored targets count as broken** ("can I read this" is the wrong question for a document others must read) | qadi check 6 |
| 4 | `check-doc-examples.mjs` | Every ` ```typescript ` fence in `spec/` + `docs/` compiles and imports what it uses; ` ```ts ` is reference-only by convention | qadi DoD step 9; AGENTS §12 fence-language rule |
| 5 | `check-api-surface.mjs` | `spec/overview.md` names every export of every public package; every named export is real | qadi DoD step 13 (built after the doc drifted twice) |
| 6 | `check-verdicts.mjs` | For every scenario executed by the runner: `report.json` top-level `status`/`gate` equal the scenario's `@verdict:`/gate anchor (BDD-D6) | artifact 04 §5.1 |
| 7 | `check-dod-table.mjs` | The DoD table equals the actual `pnpm check` chain — the meta-gate that makes the table un-lying | qadi DoD step 11 |
| 8 | `check-house-style.mjs` | Budgeted exceptions (e.g. allowed `switch` dispatches, allowed untraced paths) fail in both directions | qadi `SWITCH_BUDGET` CCR-QD-039 |
| 9 | `check-ccr.mjs` | Every CCR-EL cited anywhere appears in the `spec/README.md` register, and vice versa; KNOWN_SKIPS bidirectional | qadi verify check 7 |
| 10 | `check-prd-anchors.mjs` | Every "PRD §n" citation in `spec/` + `.reports/council/` resolves to exactly one heading in `PRD.md` body numbering (see SPD-C8) | new — grounded in the collision found on 2026-09-22 |
| 11 | `check-regression-evidence.mjs` | A claimed regression scenario (S04-class, `@verdict:UNPROVEN`) has its recorded failing log committed under `evidence/` before its fix merges | ALCOA+ contemporaneous (GXP-DI-03) |
| 12+ | `stryker run` per package | Mutation score ≥ 80 (`break: 80`) per package once packages exist; survivors are findings escalated to ADRs, never ignored | qadi six Stryker configs; ADR-QD-025 |

Plus the existing toolchain gates when they exist (tsc, lint, vitest, `features` BDD suite, `effect-lean check` proof gate). Ordering discipline: milliseconds-cheap doc gates run before slow suites, so a drifted document fails before anything expensive starts (qadi's placement rule).

**SPD-C2 — single gate.** All of the above compose into `pnpm check`. CI = one workflow, one command (SPD-P3). The qadi cost is accepted knowingly: CI is only as complete as `check`, so anything not in it (e.g. format:check, benchmarks) is **recorded as a standing gap in the DoD doc with a dated count**, never left for someone to discover (qadi records its 207-of-376 format failures this way).

**SPD-C3 — what the checks deliberately do NOT verify.** Each checker documents its own limits in the DoD doc (qadi's traceability.md states: it does not validate behavior ranges, `Covers` cells, or coverage percentages). Honesty about gaps is load-bearing: it is what lets an auditor trust the rest.

**SPD-C4 — spec-scripting ergonomics.** Checkers are small Node scripts sharing `scripts/lib/` (fence extraction, registry loading, ID regexes) — qadi's `extract-code-fences.mjs` pattern: one extraction library, many gates. Every checker prints a PASS/FAIL/SKIP table and supports `--strict` where SKIP must fail (merge context) and default-leniency elsewhere (local iteration).

**SPD-C5 — append-only gate numbering.** New gates are appended; numbers are stable anchors cited across docs. Insertion renumbers and is a CCR event updating every citation (qadi CCR-QD-108 records exactly this cost when `mutation` absorbed a sixth run).

**SPD-C6 — CCR discipline.** Any edit to a `spec/` document's normative content opens a CCR-EL record: one row in `spec/README.md`'s Document History, dated, one-paragraph *narrative* of what changed and what defect or decision motivated it (qadi's register reads like a forensic log — fail-opens, drift audits, mutation sweeps — because that narrative is what makes the history auditable). Trivial typo fixes may batch into a sweep CCR.

**SPD-C7 — mutation targets are declared per component in its DoD section** (hex-di `#### DoD` tables carry `**Mutation testing target**: >95%`; we inherit qadi's `break: 80` as the floor and let component specs raise it).

**SPD-C8 — PRD anchor integrity (finding, not speculation).** `PRD.md` contains two numbering systems: the §1 "Document Hierarchy" sketch (§1–§28: §11 = Extraction Requirements, §17 = Example Workflows) and the detailed body (§11.1 = Use Case A at line 990, §33 = pre/postconditions, §40 = CLI, §59–60 = coverage/KPIs, and per artifacts 04/06: §42, §57–58, §80–84, §111–117). The two collide (e.g. `## 2.1 Vision` exists at line 41 and line 433; `6.1` means *Financial invariants* in the sketch and *Effect evidence* in the body). Council artifacts 04–07 cite **body numbering** throughout. `check-prd-anchors.mjs` makes every `PRD §n` citation resolve uniquely; the PRD itself needs a CCR-marked reconciliation (rename the hierarchy sketch to "Contents" with unnumbered headings, or renumber the body) recorded in §14.

---

## 7. BDD adoption

**SPD-B1 — two executor layers, one specification.**

```mermaid
flowchart LR
    subgraph usecase["Use-case layer (F01–F06, business invariants of verified apps)"]
        FF[".feature files<br/>five-anchor tags + @REQ-EL-nnn"] --> CU["@effect-cucumber/vitest<br/>SharedWorld + step definitions"]
    end
    subgraph tool["Toolchain layer (F07–F10, extractor/IR/gate behavior)"]
        GT[".feature files<br/>five-anchor tags"] --> SM["Deterministic step-map runner<br/>tools/bdd/run.sh (BDD-D5)"]
    end
    CU --> EV["evidence/ (EV:* records)"]
    SM --> EV
    EV --> TR["spec/traceability.md §6 + KPI + GxP register"]
```

- **Use-case layer** (payment, transfer, authorization, state machine, resource lifecycle, data validation): scenarios assert *runtime behavior of the pilot application*, which means real Given/When/Then state — adopted **qadi's exact stack**: `@effect-cucumber/gherkin` + `@effect-cucumber/vitest` on vitest, Effect-native generator step bodies.
- **Toolchain layer** (extraction subset, determinism, diagnostics, CI proof gate): scenarios assert CLI exits, goldens, and report fields; bash with exit-codes-as-only-truth is the right executor, and artifact 04 §5.1 already specifies it completely. We do not duplicate that design here.

**SPD-B2 — this requires a bounded amendment to BDD-D5** ("no free-text step parsing; fixed step map"). The amendment keeps every determinism and exit-code rule, and adds: *use-case features execute via the Effect-cucumber runner with a fixed step-definition vocabulary registered per feature; step definitions contain no branching logic beyond world mutation and assertion* (preserving BDD-AP8's "no Turing-complete runner" — logic lives in the tool under test, the world bridge, or fixtures). Rationale: use-case scenarios need stateful worlds (accounts, payment records, roles) that a bash table expresses badly; qadi runs 229 scenarios/1041 steps this way with `isolate:false` at 1.1s total. The amendment is filed as the first CCR-EL proposing an artifact 04 revision — see §14 open point OP-1.

**SPD-B3 — SharedWorld pattern** (qadi `features/step-definitions/`, adopted with names kept):

- One flat readonly `WorldState` record in a single `Ref`, exposed as `Context.Service<World>` ("features/World"); helpers `readState / patch / resetWorld`.
- `WorldLive = Layer.effect(World, Ref.make(initialWorldState))` — fresh state per scenario; this is what makes `fileParallelism:false, isolate:false` safe (qadi measured 8s → 1.1s).
- **"Unwired" is distinct from "empty"** in WorldState: an absent port must produce a *different, named* outcome than an empty store (qadi encodes this in the world shape; for us it matters wherever pilot apps omit services — a missing `PaymentGateway` contract is a different verdict than an empty one).
- Step files split **domain × keyword** (`PaymentGivenSteps.ts`, `TransferWhenSteps.ts`, `AuthorizationThenSteps.ts`, …); a feature's runner registers only the step modules it uses (`describeFeature(feature, WorldLive, ({ use }) => { use(paymentSteps); … })`).
- Cucumber expressions (`"they request a transfer of {string}"`); `node:assert/strict` with a contextual renderer (`describeOutcome`) so a failed Then prints the whole decision, not `false ≠ true`.
- A `Bridge.ts` layer holds the world's behaviors: run workflows under test layers, record outcomes into the Ref, and crucially **assert invariants as scenarios** — qadi's `agreesWith` runs two interpreters over one tree and compares them inside every scenario ("INV-QD-018 as a scenario"). Our bridge asserts the §46 differential agreement whenever both sides are available in a use-case scenario.

**SPD-B4 — in-file traceability.** Feature-level tags: `@payment @REQ-EL-001` (capability slug + requirement ID). `check-traceability` (SPD-C2) cross-checks tags against the RTM §5 table; unmapped tags fail the gate. Scenario IDs stay `BDD-Snn` per BDD-T1; the RTM maps REQ-EL → BDD-Snn → URS → KPI → EV.

**SPD-B5 — Gherkin authoring style.** Council 04 §3 conventions govern (`Rule:` per business rule; `Scenario Outline`+`Examples` covering happy/negative/boundary; no implementation pinning in use-case steps; whitelisted model-projection scenarios). One business outcome per scenario (BDD-G1 checklist). Declarative titles that read as business statements ("a duplicate submission returns the original receipt").

**SPD-B6 — PBT supplement unchanged.** BDD-D7's BDD-P1…P6 properties (Hughes taxonomy, Claessen architecture, fixed seeds) are the randomized layer; the only addition is the promotion rule (SPD-F4): a shrunk PBT failure becomes a named negative fixture — the only path a PBT finding takes back into BDD (artifact 04 §5.2 already states this; we give it a file-level home in §8).

**SPD-B7 — determinism rules for the cucumber layer** (inherited from BDD-D5 and made concrete by qadi/hex-di): fake clock and deterministic ID counter in the world (never `Date.now()` — qadi's predecessor shipped untestable trace timestamps because of exactly this); `vi.useFakeTimers()` over real delays; no network; fixtures pinned.

**SPD-B8 — flake policy** (hex-di `docs/guides/test-pyramid.md`, adopted verbatim in intent): zero tolerance for flaky unit/integration/BDD scenarios — fix immediately, no retries; E2E retry budget 2; quarantine = issue + `.skip` with reference + resolution within one sprint; `main` always green. Rationale recorded: flake erodes the evidence value of every green run, which under ALCOA+ (accurate/contemporaneous) is a compliance property, not just a DX preference.

---

## 8. Fixtures & spec scripting

**SPD-F1 — `fixtures/` layout** (the "fixtures" half of the user requirement; unifies artifact 04's `FX=fixtures`, BDD worlds, and hex-di's builder discipline):

```text
fixtures/
├── apps/            # pilot application sources under verification (versioned, pinned)
├── golden/          # recorded IR/Lean outputs; diff targets for BDD-F07/F08 (S23–S29)
├── negative/        # refusal corpus: promise-race.ts, dyn-lookup.ts, mutation.ts, … (S25/S30–S32)
├── worlds/          # SharedWorld builders + frozen state archetypes for use-case features
└── README.md        # provenance table: fixture → owning BDD-S / REQ-EL / component spec section
```

**SPD-F2 — fixture rules.** Every fixture: (a) traced to at least one scenario ID or DoD test id (`check-traceability` verifies the README table both directions); (b) deterministic — fixed clock, fixed IDs, no network (frozen archetypes with fixed `authenticatedAt`-style timestamps, counter builders with `reset*Counter()` in beforeEach — hex-di `libs/guard/testing/src/fixtures/`); (c) deep-frozen exports where they are shared state; (d) named for its *content*, not its test ("payment_reordered.ts", not "test3.ts") because names appear in diagnostics and evidence logs.

**SPD-F3 — world builders are the scripting layer for scenarios.** The `worlds/` builders construct pilot-app states compositionally (accounts with balances, recorded receipts, roles): `givenAccount("alice", { balance: 100 })`-style API, each returning fresh frozen state. This is what lets Scenario Outline `Examples:` rows be data-only — the scripting lives in reviewed builder code, not in step definitions (preserving BDD-AP8).

**SPD-F4 — promotion paths (the only two ways a fixture is born):**
1. *Planned*: written with its scenario during automation, listed in `fixtures/README.md` in the same change (per-change checklist, §10).
2. *Promoted*: a PBT failure, shrunk to a minimal reproducer (BDD-P1…P6 shrink columns), lands as a named negative fixture plus a `BDD-S` scenario — never as a loosened property. (qadi's mutation-sweep discipline: a survivor that cannot be killed is a finding recorded in an ADR; the same honesty applies to a shrunk counterexample.)

**SPD-F5 — golden update protocol.** Goldens change only via `pnpm fixtures:update <name>`, which regenerates **and** prints the diff for the PR description; a golden diff inside an unrelated change is a review defect (this is the §83/§84 stability property enforced socially at review and mechanically by `check-verdicts` determinism scenarios S26–S27).

---

## 9. GxP integration of the authoring system

**SPD-G1 — classification-driven depth.** Every normative document declares the §42 tier of what it specifies. Tier drives: inspection depth (BDD-T4 `@criticality`), whether Fagan inspection is mandatory vs recommended, and which approvals a change needs (GXP-AT-09). Rushby's proportionality keeps `advisory`/`experimental` docs light — the register exists so nothing is forgotten, not to generate paperwork.

**SPD-G2 — Fagan gates map onto document classes** (artifact 06 §9 table, restated as the authoring loop's gates): URS & design records → **GXP-FI-00**; feature files → **GXP-FI-01**; `spec/` behavior/invariant docs and component specs → **GXP-FI-02**; proofs → **GXP-FI-03**; contracts → **GXP-FI-04**. Inspection records: one YAML per inspection in `inspections/` using artifact 06 §9's format; defect metrics feed SPD-K and GXP-FM-03. No self-inspection for `critical`.

**SPD-G3 — change control for docs = CCR-EL + PR flags.** The §115 flags (`Specification changed / Contract changed / Proof changed / Generated model changed`) are PR-template checkboxes enforced by CODEOWNERS routing: any diff under `spec/behaviors|invariants|urs` requires the spec-approver review; `critical` spec changes require dual approval (GXP-AT-09) and a CAPA-linked CCR when they weaken a claim (GXP-FM-10's "spec weakening" risk). The CCR register (SPD-C6) is the doc-level audit trail; git is the medium (GXP-AT-01).

**SPD-G4 — ALCOA+ applied to documents themselves** (artifact 06 §3, one row per attribute, doc-specific):

| Attribute | Document policy |
|---|---|
| Attributable | Document Control `Author` = role; git signed commits; PR approval records reviewer |
| Legible | Markdown only in `spec/`+`docs/`; tables over prose where Parnas-style tabular expression fits (assumptions, matrices) |
| Contemporaneous | Change History updated in the same commit as the change; back-filled histories are a CCR-marked correction (SPD-P7), never silent |
| Original | Council artifacts and inspection YAMLs are originals; derived views (docs pages, maps) link to them |
| Accurate | Machine checks verify registries, links, exports, anchors; `PROVEN`-class claims in docs must cite an EV record |
| Complete | Excluded/withdrawn content stays visible (`Withdrawn` status, roadmap "Explicitly not planned" with reasons — qadi's roadmap table) |
| Consistent | One template set (§5); one ID scheme (§4); one gate (§6) |
| Enduring | Plain text in-repo; no doc lives only in an external tool |
| Available | Reading tiers (SPD-A3) + generated indexes; auditor path renders the evidence pack |

**SPD-G5 — evidence linkage in docs.** `[GXP-xx]`/`[KPI-xx]` placeholders in features resolve at integration into `GXP-EV-*`/`KPI-nn` (artifact 04 §8 open point). After resolution, `check-traceability` fails any doc citing a nonexistent EV/KPI ID and any EV record unreferenced by the RTM. Proof-bearing statements in `spec/` carry the kernel-vs-report distinction verbatim where they could be misread (artifact 06 §12 NB-01/02 wording is copy-text, not paraphrase).

**SPD-G6 — periodic review is trigger-based** (artifact 06 §11): docs re-review on §111 events (business-requirement change, contract change, Effect version change, boundary change); calendar sweep annually. The register table in artifact 06 is the source; this artifact adds only that each review is itself a CCR-EL record.

---

## 10. The authoring workflow

```mermaid
flowchart TD
    UC["PRD use case / component need"] --> TA["Three-amigos ritual (BDD-D2):<br/>business invariant + code walk + draft triple"]
    TA --> ID["Allocate IDs (URS/BEH/INV + REQ-EL)<br/>register in index.yaml"]
    ID --> DR["Draft with templates (SPD-T2..T8)<br/>fixtures born with scenarios (SPD-F4.1)"]
    DR --> FI{"Fagan gate (GXP-FI-00..02)<br/>defects logged + measured"}
    FI -- "defects" --> DR
    FI -- "pass" --> AU["Automate: step-map entry / cucumber steps<br/>+ world builder + golden"]
    AU --> MG{"pnpm check (SPD-C2)<br/>incl. check-traceability, check-verdicts"}
    MG -- "fail" --> AU
    MG -- "pass" --> EV["Evidence commit (EV:*) + CCR-EL row"]
    EV --> KPI["KPI feed (SPD-K)"]
    KPI -- "gaps" --> UC
```

**Per-change checklist** (qadi's, extended with effect-lean obligations — this lives in `spec/process/definitions-of-done.md`):

- [ ] Behavior change reflected in the relevant `spec/behaviors/*.md` (SPD-T3) — in the same change (qadi AGENTS §11 rule).
- [ ] New constraint has an `INV-EL` entry naming its enforcement mechanism.
- [ ] New design choice with a real alternative has an ADR (SPD-T5); narrowing recorded in both ADRs' Status + `index.yaml`.
- [ ] New identifiers in `spec/traceability.md` and the directory `index.yaml`.
- [ ] New user-visible behavior has a Gherkin scenario tagged `@REQ-EL-NNN` with all five anchors (artifact 04 §3).
- [ ] New/changed fixtures listed in `fixtures/README.md` provenance table (SPD-F2).
- [ ] PR flags set: specification / contract / proof / generated-model changed (SPD-G3).
- [ ] Doc examples still compile (`check-doc-examples`); exports named in `spec/overview.md` (`check-api-surface`).
- [ ] Evidence appended for any verdict-class scenario run (SPD-C1 #11).

**What "done" excludes** (qadi, verbatim discipline): a requirement is not done because code exists that appears to satisfy it; it is done when a test would fail if the behavior regressed — and, for this program, when the proof gate accepts its invariant and the evidence record exists.

**Roles** (from the BDD-D2 ritual + Fagan): business owner states the invariant; developer walks the code and wires steps; FM engineer drafts the Lean statement and obligations; Fagan roles (Author/Moderator/Reader/Recorder) per artifact 06 §9. The same three people produce the scenario *and* the spec statement — formulation is not translation (BDD-D2).

---

## 11. Rollout

| Phase | When | Deliverables | Exit criteria |
|---|---|---|---|
| **DP-0 — Authoring scaffold** (feasibility) | Now | `spec/` tree + ID scheme doc + DoD doc + Document Control template; `check-registries`, `check-links`, `check-doc-examples`, `check-ccr` (the four needing no toolchain); `features/` migrated from `.reports/bdd/features/` with `@REQ-EL` tags; cucumber harness skeleton (deps + SharedWorld + 2 exemplar features wired); `fixtures/` layout + README; CCR-EL-001 (ID renumber map from GXP-URS) and CCR-EL-002 (BDD-D5 amendment proposal) filed; PRD anchor reconciliation CCR (SPD-C8) | `pnpm check` exists and runs all implemented gates in CI; both exemplar features green; every existing council citation of `GXP-URS-*` resolves via the cross-map |
| **DP-1 — Extractor MVP** | per artifact 01 | `check-traceability` full (RTM live); `check-api-surface`; component feature-specs (SPD-T6) for extractor + IR with DoD test tables; first ADRs for IR decisions; `tools/bdd/run.sh` per artifact 04 §5.1 for F07–F10 | Every URS traced ≥1 FR ≥1 scenario, checked mechanically; extractor component spec's DoD table enumerates its test suite |
| **DP-2 — Pilot** | per artifact 01 | `check-verdicts` + `check-regression-evidence` (needs the CLI + report schema); per-package mutation gates; evidence pack export; docs/ set per PRD §79 incl. supported-subset doc (flagged mandatory-first in artifact 06 GXP-DR-07) | Proof gate + BDD layers + doc gates one `pnpm check`; inspection metrics flowing into KPI dashboard |

Anti-scope rule for rollout: a gate is added only when the artifact it protects exists (qadi added `check-api-surface` only after overview drifted twice). Aspirational gates are listed in the DoD doc as *planned* with their trigger, never scaffolded empty.

---

## 12. KPIs for the authoring system (GQM — @.agents/096-victor-r-basili.md)

| Goal | Question | Metric | Source | Threshold action |
|---|---|---|---|---|
| Docs cannot drift silently | Are gates catching real drift? | Doc-drift defects caught by gates per month (registry/link/surface/anchor) | gate logs | 0 catches over a quarter ⇒ gates mis-targeted ⇒ review checkers |
| Human review is effective and measured | What defect density does Fagan find per doc class? | defects/KLOC per inspection (GXP-FI-00..04) | `inspections/*.yaml` | Rising density on `critical` ⇒ authoring-quality CAPA (GXP-FM-03 feed) |
| The traceability spine is complete | Is every requirement bound to evidence? | % URS with FR+scenario+EV chain (target 100%, mechanically enforced) | `check-traceability` | Any gap blocks merge by construction; trend monitored, not thresholded |
| Docs teach correctly | Do compiled examples stay compilable? | doc-example compile failures per gate run | `check-doc-examples` | >0 ⇒ fails gate (by construction) |
| Spec churn is visible | How often do specs change vs code? | spec-flagged PRs ratio (§115) + spec-weakening CAPAs | PR metadata + CAPA register | Weakening CAPAs > 0 ⇒ GXP-FM-10 review at phase gate |
| The system stays affordable | What does authoring+maintaining a spec cost? | authoring hours per component spec; doc-gate wall-clock share of `pnpm check` | timesheets + CI timing (AP5: watched, never asserted in scenarios) | Gates > 10% of CI wall-clock ⇒ optimize or split |

---

## 13. Boundaries — what this authoring system does NOT claim

| ID | Not claimed | Because |
|---|---|---|
| SPD-NB-1 | …that machine-checked docs are *true* docs | Checkers verify structure, registries, links, compilability, binding — not semantic correctness. Truth comes from proofs (kernel), tests, and inspection; checks only make drift unmergeable. |
| SPD-NB-2 | …that adopting qadi/hex-di practices transfers their quality | They are precedents with documented failure archaeology; adoption here is evidenced by our own gate catches and inspection metrics, which start at zero. |
| SPD-NB-3 | …that Gherkin scenarios prove anything | BDD-D1 positioning restated: scenarios are the traceability and review spine; soundness is the kernel's job (artifact 04 §1). |
| SPD-NB-4 | …that the doc gates replace Fagan inspection | Gates catch mechanical drift; Fagan finds omission/ambiguity/wrong-fact classes that scripts cannot (artifact 06 §9). Both stay. |
| SPD-NB-5 | …that the process was or must be linear | Parnas honesty rule (GXP-NB-08): documents are maintained accurate-at-review-time; council artifacts record the actual, iterative path. |

---

## 14. Open points for council

- **OP-1 — BDD-D5 amendment (SPD-B2).** Adding the Effect-cucumber executor for use-case features revises artifact 04 §5.1's "executed by the same runner primitives". Determinism, exit-codes, and the fixed step-map for F07–F10 are unchanged. Needs artifact 04 owner ratification; CCR-EL-002 drafts the revision text.
- **OP-2 — URS renumbering.** Moving `GXP-URS-01..12` into `spec/urs.md` as `URS-EL-01..12` breaks artifact 06's internal citations unless cross-mapped (SPD-I1). Alternatives: keep GXP- IDs as the canonical series in `spec/urs.md` (zero renumber, but mixes assurance-case and spec namespaces). Decision needed before DP-0 exit.
- **OP-3 — PRD.md numbering collision (SPD-C8).** Body numbering (cited by all council artifacts) collides with the §1 hierarchy sketch; `check-prd-anchors` will fail today. PRD owner must reconcile (this is a PRD CCR, not a spec CCR).
- **OP-4 — Gherkin style conflict.** qadi uses plain `Scenario:` only; artifact 04 mandates `Rule:`/`Scenario Outline`. Artifact 04 governs (BDD-style is already inspected under GXP-FI-01); recorded so nobody "simplifies" features to qadi style and trips the binding linter.
- **OP-5 — CCR vs changesets.** qadi separates them: changesets = version bumps for published packages; CCR = normative doc history. effect-lean adopts the same split when releases begin; until then CCR-EL is the only change record. Confirm at DP-2.
- **OP-6 — Doc-site generation.** hex-di renders `docs/` to Docusaurus with generated ADR index. Deferred: nothing in this artifact requires a site; `docs/spec-map.md` + generated indexes are sufficient. Revisit at DP-2 if a client-facing evidence pack needs rendered docs (artifact 06 GXP-AT-07/08).

---

## Appendix A — Precedent evidence map

| Practice in this artifact | Verified source (read 2026-09-22) |
|---|---|
| Normativity statement + mechanical checking | `../qadi/spec/README.md` ("This specification is normative…"), `verify-traceability.sh` (8 checks) |
| Document Control header + CCR register | `../qadi/spec/process/definitions-of-done.md`, `requirement-id-scheme.md`, `spec/README.md` Document history |
| ID scheme: permanence, blocks of 8, MOD non-normativity | `../qadi/spec/process/requirement-id-scheme.md` §2–3; `behaviors/index.yaml` |
| index.yaml registry schema (kind/package/infix/entries; status for ADRs) | `../qadi/spec/process/index.yaml`, `decisions/index.yaml` |
| Behavior/invariant/ADR templates; REQUIREMENT fences; corrected-narrative asides | `../qadi/spec/behaviors/06-services.md`, `invariants.md` (INV-QD-001), `decisions/008/016/025` |
| Single merge gate + meta DoD-table check + append-only numbering | `../qadi/spec/process/definitions-of-done.md` (24 steps), `scripts/check-dod-table.mjs` |
| BDD stack + SharedWorld + step organization + tags | `../qadi/features/package.json` (@effect-cucumber ^0.10.1), `step-definitions/SharedWorld.ts`, `SharedWorldLive.ts`, `Bridge.ts`, `features/features/permissions/permissions.feature` |
| Mutation gates `break: 80`; survivors → ADRs | `../qadi/stryker.config.mjs`; ADR-QD-025; CCR-QD-037 |
| docs/ vs spec/ split; reading tiers; source-of-truth hierarchy | `../hex-di/docs/spec-map.md`, `docs/onboarding-map.md` |
| Feature-spec lifecycle (IDEA→overview→DoD→tasks→orchestration→verification; continuous section numbers) | `../hex-di/spec/tooling/playground/{IDEA.md,01-overview.md,09-definition-of-done.md,tasks.md,planning/orchestration.yml,verifications/final-verification.md}` |
| ADR title-as-decision + provenance + generated index | `../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md`, `docs/decisions/{README,index}.md` |
| Fixture discipline: frozen archetypes, counter+reset builders, partial mocks throwing on unstubbed, graph snapshots, pre-wired cross-library graphs | `../hex-di/libs/guard/testing/src/fixtures/subjects.ts`, `tooling/testing/src/index.ts`, `testing/cross-library/src/builders/test-graph.ts` |
| Test pyramid + flake policy + CI mapping | `../hex-di/docs/guides/test-pyramid.md` |
| Six-tier pyramid context, type-level tests | `../hex-di/docs/guides/test-pyramid.md` (`.test-d.ts` tier), `spec/tooling/devtools/08-definition-of-done.md` |
| Roster practice mapping (C7/C11/C12/C13 digest) | `@.agents/054..061, 084..089, 090..093, 096, 098, 100` — digest in `.reports/` research notes, 17/17 files read |

*This document itself follows SPD-T1 and is the first artifact to do so.*
