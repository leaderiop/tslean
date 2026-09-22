# 06 — Docs Writing

> **Document ID:** HARNESS-06-DOCS · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This stage produces the **user-facing documentation set** (`docs/`, PRD §79) and the status/roadmap prose around it. It is deliberately distinct from the normative spec (`spec/`, `../02-spec-writing/README.md`): the division of labor is hex-di's, stated once in its `docs/spec-map.md` and adopted here as the stage's constitution (SPD-P5):

| | `docs/` — this stage | `spec/` — stage 02 |
|---|---|---|
| Audience | Users, integrators | Contributors, AI agents, auditors |
| Purpose | How to *use* the framework | How the framework *works* internally |
| Content | Guides, tutorials, API reference, patterns | Behavioral contracts, ADRs, invariants, type-system specs |
| Style | Task-oriented, example-heavy | Contract-oriented, cross-referenced with IDs |

On conflict: `spec/` wins on design truth, `docs/` wins on prose quality — stated in one place (`docs/spec-map.md`), never renegotiated per page.

**Inputs.** Accepted behavior docs, invariants, and ADRs from stage 02; merged implementation from stage 05 (`../05-implementation/README.md`); the checker inventory of artifact 07 §6 (SPD-C1); the PRD §79 required doc list; hex-di's docs taxonomy (`../hex-di/docs/`); qadi's executable-docs machinery and failure archaeology (CCR register, `../qadi/spec/README.md`). Personas of record: @.agents/099-matthew-flatt.md (docs as a language-tower product — reading tiers, navigability), @.agents/098-david-l-parnas.md (each document hides one decision; corrected, never silently rewritten), @.agents/094-peter-g-neumann.md (state bounds and exclusions explicitly — the editorial standard for honesty furniture).

**Standing rule (SPD-P1):** one specification, many projections. The Lean model is machine truth; `spec/` is its normative statement; `docs/` is a usage projection. **Two independently maintained statements of one rule are a defect by construction.** The whole stage exists to project, not to restate — and to make drift of the projection unmergeable.

## 2. Practices

The assignment's eight required content items map onto the practices and their gates:

| Required content | Practices | Gate (§3) |
|---|---|---|
| Same-change authoring; docs as projections | DOCS-P1, DOCS-P2 | `check-registries`, `check-ccr` |
| Taxonomy + central-glossary pattern | DOCS-P3, DOCS-P4 | `check-links`, `check-registries` |
| Reading tiers incl. AI-agent and auditor paths | DOCS-P5 | `check-links` (tier walk at exit) |
| Executable docs; drift-prone claim gates | DOCS-P6, DOCS-P7 | `check-doc-examples`, `check-api-surface`, `check-publish-status`, claims checker |
| Worked examples as gate-compiled appendices | DOCS-P8 | `check-doc-examples` (no exemption) |
| Phase/status documentation pattern | DOCS-P9 | claims checker |
| Honesty furniture | DOCS-P10 | DoD-limits rule (§3 #10), `check-ccr` |
| Docs KPIs feed measurement | DOCS-P11 | KPI feed row (§6.9) |

### DOCS-P1: Write the doc in the same change as the behavior — never later

**Grounding.** qadi AGENTS.md §11: "`spec/` is normative. Code follows the spec, not the reverse. Changing public behavior means updating the behavior doc, the invariant, and the traceability matrix in the same change" (`../qadi/AGENTS.md`). Artifact 07 §10 makes it a per-change checklist row ("Behavior change reflected in the relevant behavior doc — in the same change"). ALCOA+ Contemporaneous (SPD-G4): change history updated in the same commit as the change; back-filled histories are CCR-marked corrections, never silent.

**Mechanism.** A PR that changes user-visible behavior without a `docs/` (or `spec/`) diff is a review defect before any gate runs. The PR template's flags (specification / contract / proof / generated-model changed — SPD-G3) route the doc review; CODEOWNERS puts the docs owner on the PR, not in a follow-up ticket.

**Precedent.** Deferred doc updates rot into sweep-sized drift: qadi's CCR-QD-110 closed **seven independent spec-drift findings in one pass** — behaviors predating the options they now describe, enforcement docs written before `filterStream` existed. Each was cheap the day its change landed; each was an audit finding later.

### DOCS-P2: Docs are projections of the spec — declare precedence, never fork a second source

**Grounding.** SPD-P1/P5; SPD-A2 precedence chain. hex-di's `docs/onboarding-map.md` publishes the hierarchy as a table with a **"Canonical for"** column (`docs/` → prose and contributor guides; `spec/` → formal contracts and design decisions; `CONTRIBUTING.md`/`CLAUDE.md` → workflow; `AGENTS.md` "summarizes key rules but defers to these") plus an explicit *Source-of-Truth Hierarchy* section: "If `docs/` or `websites/` contain the same information, `spec/` wins on design rationale."

**Mechanism.** Where the same fact appears twice, exactly one location is marked authoritative and the other links to it; `check-registries` (SPD-C1 #1) fails orphan duplicates. A `docs/` page may *translate* a spec rule into task language; it may not *restate* it in different words, because the second wording is the one that survives stale.

Copy-text for `docs/spec-map.md` (the one place precedence is stated — SPD-A2):

> `spec/` is canonical for what the toolchain **is and guarantees**; `docs/` is canonical for how to **use** it; `PRD.md` is canonical for **why it exists and what it must not claim**; `AGENTS.md`/`CONTRIBUTING.md` are canonical for **how we work**, and summarize — never restate — rules that live in `spec/process/`. Where the same fact appears twice, exactly one location is marked authoritative and the other links to it.

**Precedent.** hex-di renders `docs/` to Docusaurus under `websites/`, and the map says the rendered site "may extend `docs/`" — the rendered artifact is explicitly demoted from canonical. qadi separates changesets (version bumps) from CCR records (normative doc history) so neither masquerades as the other (artifact 07 §14 OP-5). For this repo the same split is carried in `../10-cross-cutting/change-control.md`.

### DOCS-P3: Fixed taxonomy — four content areas, six hubs, two ops docs

**Grounding.** hex-di's `docs/` layout (`../hex-di/docs/README.md`): Getting Started / Guides / Patterns / API Reference, plus Operations (Runbook, Debug Playbook) and an "Ecosystem Navigation" hub. Artifact 07 SPD-T7 fixes the same set for this repo; PRD §79 fixes the required list ("Getting Started … Soundness/Trust Model, Client Verification Report Guide"), with the supported-subset document flagged particularly important and re-validated per subset change (artifact 06 GXP-DR-07, GXP-FM-02 gate).

**Mechanism.** The tree is closed: a new page declares its page type (table in §4) or it does not merge. Hubs are routers, not content — their only job is to send each reader to the right tier in ≤2 hops.

```text
docs/
├── README.md            # hub: big picture, package map, path into everything else
├── spec-map.md          # router: docs-vs-spec table, tiered reading guide (SPD-A3)
├── onboarding-map.md    # router: where things live, which source is canonical, persona paths
├── glossary.md          # central glossary: ~7 cross-cutting terms + per-area glossary links (DOCS-P4)
├── architecture.md      # layer diagram; opens with a key-decisions table linking the load-bearing ADRs
├── getting-started/     # installation, core concepts, first application
├── guides/              # per-integration guides; testing-strategies, test-pyramid
├── patterns/            # composing, scoping, project structure
├── api/                 # generated where possible; every export also named in spec/overview.md
├── runbook.md           # local setup, release process, CI pipeline (procedures)
├── debug-playbook.md    # incident response, flake triage, rollback (troubleshooting)
└── supported-subset.md  # PRD §79 mandatory page; GXP-DR-07 re-validation on every subset change
```

Runbook and debug-playbook are separated the way hex-di separates them: procedures you follow when things work, and procedures you follow when they do not. An AI agent reads both (it is a first-class operator — see the agent tier in DOCS-P5).

**Precedent.** qadi's `CONTRIBUTING.md` is "a short index — 'I'm changing X' maps to the exact AGENTS.md section or spec doc that governs it, rather than a tutorial" (`../qadi/README.md`). Routers are indexes; tutorials go in `getting-started/`.

### DOCS-P4: Central glossary inlines only the cross-cutting terms; per-area glossaries own the rest

**Grounding.** hex-di's `docs/glossary.md` is the pattern: exactly **seven** inline terms (Port, Adapter, Graph, Container, Lifetime, Scope, Result), each one sentence plus a "Defined in `<package>`" link to the owning per-package glossary, then a table linking every per-area glossary. The center never duplicates definitions — it routes to them.

qadi's `spec/glossary.md` adds three disciplines worth importing:

1. **Flat structure for deep-linking** — "Terms are one `##` heading each, deliberately flat rather than tabulated, so that behaviors and invariants can deep-link to a definition."
2. **State the narrowing** — "Where a word is used in this codebase with a narrower meaning than its ordinary industry sense, that narrowing is stated. Vocabulary drift is how a codebase stops meaning what its documentation says."
3. **Name the pattern, never the count** — counts in prose rot: the Service entry said four when sixteen existed (CCR-QD-093); policy variants said fourteen when sixteen shipped; value references said three when five existed (CCR-QD-101). The fix in each case was to delete the number and name the pattern (`Context.Service` + how to enumerate it), "rather than a count that drifts every time a service is added."

**Mechanism.** The central glossary's inline budget (~7 terms) is a review rule; everything else must be a link. Any numeric claim in a glossary entry must be computed by a checker or replaced by an enumeration procedure.

### DOCS-P5: Publish reading tiers for four personas — user, contributor, AI agent, auditor

**Grounding.** SPD-A3. hex-di's `docs/spec-map.md` "Tiered Reading Guide": *User* (docs/README → getting-started → guides → patterns); *Contributor / AI Agent* (architecture → the package's spec overview → behaviors and decisions); *Auditor / Compliance* (GxP evidence → per-package compliance). `docs/onboarding-map.md` splits the AI agent into its own path because agents bootstrap differently: AGENTS.md (bootstrap sequence, CI parity) → CLAUDE.md (coding rules) → architecture → runbook → debug-playbook. Flatt's framing (@.agents/099-matthew-flatt.md): documentation is a language-tower product — tiers are the tower's phases, and navigability is part of the design, not a nicety (Scribble).

**Mechanism.** Each tier is a numbered walk in `docs/spec-map.md`; every link on every path is gate-checked (`check-links`). Tier design rules:

- The **AI-agent tier starts at constraint docs and CI-parity commands**, not at the tutorial — an agent needs the rules before the concepts.
- The **auditor tier starts at evidence**, never at getting-started: assurance docs → evidence register → `spec/traceability.md` → artifact 06 (`../10-cross-cutting/evidence-gxp.md`).
- Each tier builds on the previous one (hex-di's own sentence); no tier requires reading a later tier to act.

### DOCS-P6: Executable docs — three fence languages, and compiled examples must import what they use

**Grounding.** qadi AGENTS.md §12, verbatim discipline (`../qadi/AGENTS.md`):

| Fence | Meaning | Gate |
|---|---|---|
| `` ```typescript `` | **Runnable example.** Extracted and compiled by `check-doc-examples.mjs`; must import what it uses and type-check against the real API. | DoD step 9 — build failure |
| `` ```tsx `` | Runnable example containing JSX; compiled the same way as a `.tsx` file. | DoD step 9 — build failure |
| `` ```ts `` | **API signature listing or fragment.** Reference material, not compiled. | none (by convention) |

"Prefer `typescript` wherever an example can be made to compile. The predecessor's documentation was uniformly uncompilable — every README example called a signature that no longer existed — which is worse than no documentation, because readers and models pattern-match against it."

**Mechanism.** Every `docs/` page states the rule about itself the way qadi's `spec/appendices/react-integration.md` does: "Every `tsx` and `typescript` block below is extracted and type-checked by `scripts/check-doc-examples.mjs`. Blocks marked `ts` are fragments and are not." A `ts` fence that could have been `typescript` is a review defect.

**Precedent for the convention gap.** qadi's own `AGENTS.md` carried a wrong signature in a `ts` fence — "Nothing checks the code in this file … It was noticed four separate times before anyone changed it, each time as an aside in work about something else." Reference-only fences are where wrong APIs go to survive; the rule exists so their population stays intentional.

### DOCS-P7: Gate the claims that drift — API surface, publish status, status tables

**Grounding.** Three qadi checkers, each born from a specific drift event (all rows of `../qadi/spec/process/definitions-of-done.md`):

| Checker | Enforces | Born from |
|---|---|---|
| `check-api-surface.mjs` (step 13) | Every export of every public package is named in `spec/overview.md`; every named export is real; every workspace package appears in the Packages table | overview.md drifted **twice**: CCR-QD-025 fixed it, six commits later it was missing ten exports and the whole `@qadi/promise` package (CCR-QD-034) |
| `check-publish-status.mjs` (step 24) | Version literals and publish-status prose in README, CONTRIBUTING, roadmap, and the website's hero badge + status card match root `package.json`; "not yet published" phrases fail once every package genuinely is | After the `0.4.0` bump, four documents kept the old story — "nothing connected the two" (CCR-QD-109); earlier the roadmap said "0.0.0/unpublished" while four packages were live on npm (CCR-QD-100) |
| `check-devtools-claims.mjs` (step 12) | A status-bearing page must say why each thing it calls absent still is; claimed-absent items are re-checked | `spec/devtools-spec/` carried seven false claims — screens still marked *Partial*/*Not built* six increments after they shipped, all made false by the three preceding increments (CCR-QD-074, CCR-QD-075) |

**Mechanism.** Version literals are extracted, not grepped by hand; publish-status windows are named (which paragraphs are checked), so a mention outside the window cannot satisfy the gate — qadi narrowed exactly this window after a name "backticked once in Mission" satisfied the checker without ever earning a table row (`../qadi/spec/overview.md` revision 1.23 note).

**Honesty half of this practice:** each checker documents what it does **not** verify (SPD-C3). qadi's overview.md carries the model paragraph: the checker is name-existence-only — "a signature change under an unchanged name passes the gate"; `Kind`/`Source` columns are prose, "verified by review rather than by the checker; treat a mismatch as a documentation bug to fix by hand, not something a red gate would have caught." Stating the limits is what lets a reader trust the rest.

### DOCS-P8: Worked examples are appendices, compiled by the same gate

**Grounding.** qadi's `spec/appendices/react-integration.md`: Document Control Classification **"Appendix — Worked Example"**; opens by naming its normative anchor ("The normative API is BEH-QD-065–071; this document shows it in use"); then a full integration walkthrough — wiring, atoms, policies, testing — in which every runnable fence is compiled. SPD-P9: "A golden fixture, a world builder, a compiled doc example: each is pinned, deterministic, traced to an ID, and CI-executed. Documentation examples that are not compiled are folklore."

**Mechanism.** A worked example is born only from an Accepted behavior (loop back through `../05-implementation/README.md`); it carries the classification in its Document Control header; the DOCS-P6 fence rule applies to it with no exemption. It is the bridge artifact for the reader the guides cannot serve yet — the person who needs the whole loop, not one concept.

### DOCS-P9: Phase/status docs use the Delivers-list + ✅-vs-⚠️ boundary pattern

**Grounding.** hex-di's `vision/` directory (`../hex-di/vision/README.md`): a phase table with Status % per phase (100%, 100%, ~90%, 40%, 0% — the honest zeros included) and an ASCII progress bar per phase. Each phase document (`../hex-di/vision/phase-1/PHASE-1-PLUMBING.md`) follows one shape: `## Status: 100% Complete`, a vision-statement quote, a **"What This Phase Delivers"** list, and a boundary diagram that separates delivered from deliberately-not-delivered:

````markdown
## Status: <NN>% complete

## What this phase/change delivers
- <capability> — <one-line what-it-is>
- ...

Context within the broader vision:

```text
  This phase
  ──────────
  ✅ <delivered capability>
  ✅ <delivered capability>

  ⚠️  <explicitly NOT here> (<why / who owns / which phase takes it>)
  ⚠️  <explicitly NOT here>

  Next phase: <name>
  <what the next phase adds>
```
````

**Mechanism.** Every ✅ on a status page carries an evidence pointer (scenario ID, EV record, gate name — `../10-cross-cutting/evidence-gxp.md`); every ⚠️ carries a reason and an owner. hex-di's Phase-1 page does this exactly: the ⚠️ items name the phase that removes them ("No introspection (can't inspect graph)" → Phase 2: AWARENESS). A status page whose ⚠️ column is empty is audited first, not trusted.

**Prerequisite grounding.** PRD §80's four-way classification (VERIFIABLE / PARTIALLY VERIFIABLE / REQUIRES CONTRACT / UNSUPPORTED) is the same honesty pattern inside the tool's own output; the Client Verification Report Guide (PRD §79, §58) documents it for users. Status prose and tool output must agree — the report guide is the projection, the report is the fact.

### DOCS-P10: Honesty furniture — not-planned lists, checker-limits sections, corrected-not-rewritten

**Grounding.** Three furniture pieces, each with a live precedent:

1. **"Explicitly not planned" with reasons.** qadi's roadmap closes with a table: *GxP / 21 CFR Part 11 support → ADR-QD-016* ("the predecessor shipped unassembled compliance primitives and qualification evidence asserting untested properties"); *Authentication → out of scope; the caller supplies an authenticated subject*. Artifact 06's ALCOA+ Complete attribute adopts it directly: "Excluded/withdrawn content stays visible (`Withdrawn` status, roadmap 'Explicitly not planned' with reasons)". The companion section, "Under consideration," is retained because "'undecided' is a real state and having nowhere to record it is how undecided things become accidentally decided."
2. **In-doc statements of what gates do NOT check.** qadi's roadmap labels its own hand-maintained status table: "it carries measured numbers and is maintained by hand, so it is the one to distrust first" — while the DoD table next to it is meta-checked against `pnpm check`. SPD-C3 makes limit-statements a requirement per checker, not a virtue.
3. **Corrected, never silently rewritten** (SPD-P7). Factual corrections land as dated `> Corrected (CCR-EL-nnn).` asides at the site of the wrong claim, recording what the doc previously got wrong and why. qadi's `AGENTS.md` §13 carries a multi-paragraph corrected aside reversing an ADR's premise, and the paragraph's history "pass[es] unchanged."

Neumann (@.agents/094-peter-g-neumann.md) is the editorial standard: overclaimed assurance is a failure taxonomy, and the countermeasure is stating assumptions, bounds, and exclusions explicitly. Parnas (@.agents/098-david-l-parnas.md): documents are maintained accurate-at-review-time and never pretend the process was linear.

### DOCS-P11: Docs KPIs feed the measurement system

**Grounding.** SPD-P10: "The doc system measures itself … collected as GQM metrics, reviewed like any other quality data." Artifact 07 §12 fixes the metrics: doc-drift defects caught by gates per month (zero catches over a quarter ⇒ gates mis-targeted ⇒ review the checkers — not a victory lap); doc-example compile failures per gate run (>0 fails the gate by construction); Fagan defects/KLOC per doc class; doc-gate wall-clock share of CI (>10% ⇒ optimize or split). Artifact 05 makes docs part of the evidence chain: KPI-20 (ALCOA+ completeness, = 1.00, gate-enforced) counts the URS→FR→DS→BDD→KPI→Evidence chain that docs cite into; KPI-16 logs requirement ambiguities the spec/docs prose provokes — a growing log is the positive signal, and it must never be quotaed.

**Mechanism.** Gate logs and CI timing emit the monthly row into `../10-cross-cutting/measurement.md` alongside the verification KPIs. Threshold actions are pre-committed (the "zero catches" review trigger), so the metric cannot decay into decoration.

## 3. Machine enforcement

The doc gates are rows of the one merge gate (`pnpm check`, SPD-C2 — "CI runs it and nothing else"; full inventory in `../20-appendices/checker-catalog.md`). Enforcement rules this stage adds:

| # | Rule | Precedent |
|---|---|---|
| 1 | `check-doc-examples` extracts every `` ```typescript ``/`` ```tsx `` fence in `docs/` + `spec/`, compiles it, and fails if it does not import what it uses | qadi DoD step 9; CCR-QD-035's six phantom-CI claims are the failure it forecloses |
| 2 | `check-api-surface` passes only when `spec/overview.md`'s export tables and the real package exports match in both directions | qadi DoD step 13, built after two drifts in one session (CCR-QD-034) |
| 3 | `check-publish-status` fails on any version literal or stale publish-status phrase in README/CONTRIBUTING/roadmap/website that disagrees with `package.json` | qadi DoD step 24 (CCR-QD-109); it "deliberately does **not** query the npm registry" — the claim checked is internal consistency, stated in its limits note |
| 4 | Status-bearing pages get a claims checker: each "absent/not built" claim must carry a reason, and a claimed-absent symbol appearing in the code fails | qadi `check-devtools-claims` (steps 12, CCR-QD-074/075) |
| 5 | `check-links`: every relative markdown link in `docs/` + `spec/` resolves; gitignored targets count as broken | qadi verify check 6; SPD-C1 #3 — "'can I read this' is the wrong question for a document others must read" |
| 6 | `check-registries`: registry ↔ disk in both directions; no orphan pages; orphan duplicates of an authoritative fact fail | SPD-I4; SPD-A2 |
| 7 | **Cheap doc gates run before slow suites** — "each takes under two seconds combined, so a regression in either fails before anything slower even starts" | qadi placement rule for steps 21–24 vs the runtime family |
| 8 | The DoD table is meta-checked against the actual `pnpm check` chain; a **documented gate weaker or stronger than the real gate is a defect** | qadi `check-dod-table` (step 11); CCR-QD-026 — `check-doc-examples` ran in `pnpm check` but was missing from the table: "the documented gate was *weaker* than the real one, which is the safe direction and still a defect in a normative document" |
| 9 | Every normative doc edit carries a CCR row; every CCR cited anywhere appears in the register, and vice versa | `check-ccr` (SPD-C1 #9, SPD-C6); `../10-cross-cutting/change-control.md` |
| 10 | Every checker's DoD row names what it does NOT verify; unstated limits fail review | SPD-C3; qadi overview.md's limits paragraph as the model text |

Standing gaps (anything a gate should check someday but does not — e.g. prose-style linting) are recorded in the DoD doc with a dated count, never left for someone to discover (SPD-C2's accounting discipline).

## 4. Artifacts produced

**The docs page-type table** — every page declares one; the table is the merge-review contract:

| Page type | Audience | Gate that protects it | Template source |
|---|---|---|---|
| Hub README (`docs/README.md`) | all | `check-links` | hex-di `docs/README.md`; `../20-appendices/templates.md` |
| Router (`spec-map.md`, `onboarding-map.md`) | all four personas | `check-links`; tier-walk review | hex-di `docs/spec-map.md`, `docs/onboarding-map.md` |
| Central glossary (`glossary.md`) | user + contributor | `check-links`; inline-term budget (review) | hex-di `docs/glossary.md`; qadi `spec/glossary.md` |
| getting-started page | new user | `check-doc-examples` | hex-di `docs/getting-started/` |
| guide | user | `check-doc-examples` | hex-di `docs/guides/` |
| pattern | user + contributor | `check-doc-examples` | hex-di `docs/patterns/` |
| api reference | user + AI agent | `check-api-surface` (exports named in `spec/overview.md` regardless) | SPD-T7 — generated where possible |
| worked-example appendix | user + AI agent | `check-doc-examples` (no exemption) | qadi `spec/appendices/react-integration.md` |
| runbook / debug-playbook | operator + AI agent | `check-links` | hex-di `docs/runbook.md`, `docs/debug-playbook.md` |
| phase/status page | stakeholders + team | claims checker (rule 4, §3) | hex-di `vision/README.md`, `vision/phase-1/PHASE-1-PLUMBING.md` |
| roadmap / current-state | all | `check-publish-status` | qadi `spec/roadmap.md` |
| supported-subset doc (PRD §79 mandatory) | user + auditor | subset re-validation per subset change (GXP-FM-02 gate; GXP-DR-07) | artifact 06 §11; PRD §79 |
| client verification report guide | client + auditor | release review (GXP-DR-07) | PRD §58, §79, §80 |

**Also produced by this stage:**

- Updated routers and glossary links when a page moves or an area grows (same change — DOCS-P1).
- A CCR row + Document Control history entry per normative doc change (SPD-C6), register in the spec README.
- Doc-KPI feed rows (gate catches, compile failures, wall-clock share) → `../10-cross-cutting/measurement.md`.
- Phase/status pages with ✅/⚠️ boundary blocks at phase exits, cross-linked from `../00-process-model/README.md`'s stage map.
- The PRD §79 release set: present pages shipped, absent pages listed in the roadmap with owner + date (the doc set itself gets honesty furniture).

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Docs claim machine enforcement that does not exist | **Six documents claimed runnable examples were "type-checked in CI" and there was no CI** (AGENTS.md, urs.md, spec/README.md, three model docs — CCR-QD-035, `../qadi/spec/README.md`); the root README simultaneously announced "Phase 0 — scaffold … nothing here is stable yet" over 459 tests and ten gates | DOCS-P7 (publish-status + claims gates), DOCS-P10 (honesty furniture); "a gate that is described but not executed is worse than no gate, because it is quoted as evidence" (CCR-QD-075) |
| Release bumps `package.json`; prose keeps the old story | README, CONTRIBUTING, roadmap, and website PRODUCT page all stale after the `0.4.0` bump — "nothing connected the two" (CCR-QD-109); roadmap had claimed "0.0.0/unpublished" with four packages live on npm (CCR-QD-100) | DOCS-P7 (`check-publish-status`, step 24); DOCS-P1 (status prose updated in the release change) |
| API reference drifts from the real exports | `spec/overview.md` drifted twice in one working session: CCR-QD-025 fixed it, six commits later it was missing ten exports and the whole `@qadi/promise` package (CCR-QD-034) | DOCS-P2 (one authoritative surface), DOCS-P7 (`check-api-surface`, both directions) |
| Count-bearing prose rots | Glossary said **four** services, sixteen existed (CCR-QD-093); fourteen policy variants vs sixteen; three value references vs five (CCR-QD-101) | DOCS-P4 (name the pattern, never the count; enumeration over enumeration-by-memory) |
| Status markers go stale after the work lands | `spec/devtools-spec/` folder README still said "**Not built**" six increments after the screens shipped; seven false claims in one sweep (CCR-QD-074); the earlier transport drift "nothing caught [it]" — caught by reading (CCR-QD-066) | DOCS-P9 (✅/⚠️ discipline with evidence pointers) + claims checker (§3 rule 4) |
| Examples teach a dead API | Predecessor docs "uniformly uncompilable — every README example called a signature that no longer existed"; qadi's own `ts` fence carried a wrong signature "noticed four separate times" because nothing checked that fence class (`../qadi/AGENTS.md` §12) | DOCS-P6 (three-fence rule; prefer compilable), §3 rule 1 |
| Gate described but not executed; documented gate ≠ real gate | `check-dod-table` and `check-devtools-claims` were born because "the registry of gates turned out to be one of them" (CCR-QD-075); `check-doc-examples` ran in `pnpm check` but was absent from the DoD table (CCR-QD-026) | §3 rules 7–8 (meta-gate; cheap-gates-first placement) |
| Document Control header drifts from its own history | Glossary's Revision field didn't match its latest Change History entry, drifted since CCR-QD-019 (CCR-QD-043) | DOCS-P10 (header honesty); `check-ccr` cross-check (§3 rule 9) |
| Deferred doc updates pile into sweep-sized drift | Seven independent spec-drift findings closed in one pass, each born of a change that landed without its doc (CCR-QD-110) | DOCS-P1 (same-change rule) |

## 6. Stage exit criteria

Exit is **per docs release** (GXP-DR-07 release review). All mechanical criteria are green in the one merge gate; all human criteria are recorded.

1. **Coverage:** the PRD §79 set exists under `docs/`, or every missing page is listed in the roadmap with owner + date (honesty furniture applies to the doc set itself).
2. **Executable docs:** every `` ```typescript ``/`` ```tsx `` fence in `docs/` + `spec/` compiles and imports what it uses; `ts` fences are reference-only by convention (`check-doc-examples` green).
3. **API surface:** every public export is named in `spec/overview.md` and every named export is real (`check-api-surface` green); the checker's stated limits re-read against this release's surface.
4. **Publish status:** version literals and publish-status prose in README/CONTRIBUTING/roadmap/website match `package.json` at the released version (`check-publish-status` green).
5. **Navigation:** `check-links` + `check-registries` green; each reading tier (user, contributor, AI agent, auditor) walks end-to-end with no dead link and no tier skipped silently.
6. **Status honesty:** every phase/status page re-verified against the code it describes; every ✅ carries an evidence pointer, every ⚠️ a reason + owner; claims checker green.
7. **Subset doc:** supported-subset document re-validated if the subset changed in this release (GXP-DR-07 + GXP-FM-02), with the re-validation recorded.
8. **Change control:** every normative doc change in the release carries a CCR row and a same-commit Document Control history entry (SPD-C6, SPD-G4); `check-ccr` green (`../10-cross-cutting/change-control.md`).
9. **Measurement:** the docs KPI row (gate catches, compile failures, doc-gate wall-clock share, inspection defect density) emitted to `../10-cross-cutting/measurement.md`; zero-catches quarters trigger the checker review, pre-committed.
10. **Human pass:** new pages get Fagan inspection per document class (SPD-G2; `critical`-tier docs mandatory, no self-inspection); defect counts logged to the inspection register (`../10-cross-cutting/evidence-gxp.md`).

## 7. Evidence index

| Claim | Source path |
|---|---|
| docs-vs-spec audience/purpose/style table; tiered reading guide (User / Contributor+AI / Auditor) | `../hex-di/docs/spec-map.md` |
| Documentation Locations with "Canonical for" column; Source-of-Truth Hierarchy; AI-agent reading path (AGENTS.md → CLAUDE.md → architecture → runbook → debug-playbook) | `../hex-di/docs/onboarding-map.md` |
| Central-glossary pattern: exactly 7 inline cross-cutting terms + per-package glossary table | `../hex-di/docs/glossary.md` |
| Taxonomy: Getting Started / Guides / Patterns / API Reference / Operations (Runbook, Debug Playbook) / Ecosystem Navigation | `../hex-di/docs/README.md` |
| Phase table with Status % and honest zeros (100/100/~90/40/0) | `../hex-di/vision/README.md` |
| `## Status: 100% Complete`; "What This Phase Delivers"; ✅-vs-⚠️ boundary diagram naming the phase that removes each ⚠️ | `../hex-di/vision/phase-1/PHASE-1-PLUMBING.md` |
| Same-change rule (behavior doc + invariant + traceability in the same change) | `../qadi/AGENTS.md` §11 |
| Three fence languages rule; predecessor's uncompilable docs; `ts`-fence drift "noticed four separate times" | `../qadi/AGENTS.md` §12 |
| Corrected-narrative aside pattern (multi-paragraph correction, history passes unchanged) | `../qadi/AGENTS.md` §13 |
| `check-api-surface` limits paragraph (name-existence-only; Kind/Source are prose; window narrowing at Rev 1.23) | `../qadi/spec/overview.md` |
| Flat `##` glossary headings; narrowing-stated rule; Service entry naming the pattern instead of a count (CCR-QD-093 note) | `../qadi/spec/glossary.md` |
| "Explicitly not planned" with reasons; "Under consideration" retention rationale; hand-maintained table "the one to distrust first" | `../qadi/spec/roadmap.md` |
| "Learn more" routing to the gate-kept API surface; CONTRIBUTING-as-index; `pnpm check` is the merge gate and CI runs that one command; publish-status verified live against the registry | `../qadi/README.md` |
| Worked-example appendix: Classification "Appendix — Worked Example"; per-document fence-rule statement; normative anchor citation | `../qadi/spec/appendices/react-integration.md` |
| Gate rows 9/11/12/13/24; placement rule (doc gates < 2s, before slow suites); documented-weaker-than-real defect (CCR-QD-026); publish-status checker scope and npm-registry limit | `../qadi/spec/process/definitions-of-done.md` |
| CCR-QD-035 (six docs claimed CI, none existed; stale "Phase 0" README), CCR-QD-034 (overview drifted twice), CCR-QD-074/075 (seven stale status claims; "gate described but not executed"), CCR-QD-109 (post-0.4.0 prose drift), CCR-QD-043/093/101 (count + revision drift), CCR-QD-100, CCR-QD-110 | `../qadi/spec/README.md` (Document history register) |
| SPD-P1/P5 (projections, audience-split), SPD-P7 (corrected-not-rewritten), SPD-P9/P10, SPD-A1–A4 (tree, precedence, tiers, migration), SPD-T7 (docs page types), SPD-C1–C3 (checker inventory, single gate, stated limits), SPD-C6, SPD-G2/G3/G4 | `.reports/council/07-specs-docs-authoring.md` |
| GXP-DR-07 (PRD §79 doc set in `docs/`; current-only; release review; supported-subset re-validation via GXP-FM-02) | `.reports/council/06-gxp-assurance.md` |
| KPI-20 (ALCOA+ chain completeness = 1.00, gate), KPI-16 (ambiguity log, no quota) | `.reports/council/05-kpis-metrics.md` |
| §79 required documentation set; §80 four-way classification (VERIFIABLE / PARTIALLY VERIFIABLE / REQUIRES CONTRACT / UNSUPPORTED) | `PRD.md` |
| Reading tiers as language-tower/navigability design (SPD-A3) | `@.agents/099-matthew-flatt.md` |
| Information hiding per document; accurate-at-review-time, never linear | `@.agents/098-david-l-parnas.md` |
| State assumptions, bounds, exclusions explicitly (RISKS discipline) | `@.agents/094-peter-g-neumann.md` |
| Stage-map row for this stage ("Can a user succeed without reading the spec?") and the dotted docs→spec projection edge | `.harness/00-process-model/README.md` |

_Cross-references: stage loop `../00-process-model/README.md` · normative writing `../02-spec-writing/README.md` · implementation `../05-implementation/README.md` · traceability spine `../10-cross-cutting/traceability.md` · evidence policy `../10-cross-cutting/evidence-gxp.md` · KPI feed `../10-cross-cutting/measurement.md` · change control `../10-cross-cutting/change-control.md` · checkers `../20-appendices/checker-catalog.md` · templates `../20-appendices/templates.md` · evidence sources `../20-appendices/evidence-catalog.md` · persona map `../20-appendices/roster-map.md`_
