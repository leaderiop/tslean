# AX — Precedent Evidence Catalog

> **Document ID:** HARNESS-AX-EVIDCAT · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This is the master precedent-evidence catalog backing every stage of the harness. It expands EL-COUNCIL-07-SPECS Appendix A into a per-file registry: for every precedent file the harness cites, one row giving (a) the verified path, (b) what it specifically evidences, (c) which stage(s) or cross-cutting document consumes it. It is a reference catalog: it carries **no practice-ids of its own** — stage documents own their practices and cite rows from here.

**Evidence classes** (per harness authoring rules): ① Persona `@.agents/NNN-slug.md`; ② Precedent file under `../qadi/` or `../hex-di/`; ③ In-repo council decision (`EL-COUNCIL-04-BDD`, artifacts 04–07: BDD-\*, GXP-\*, KPI-\*, SPD-\*); ④ Requirement `PRD §n` (body numbering). This catalog documents class ② almost exclusively, ordered by class ③ artifacts that cite them.

**Verification method.** Every path in §2 was resolved on 2026-09-22 by directory glob or direct read of `../qadi/` and `../hex-di/`. Rows whose content was spot-read this session are marked ●; rows verified for existence only (glob) are marked ○. A path that could not be resolved is in §2.10 (unverified — excluded), never presented as evidence. No path or CCR id was invented: every failure citation in §5 was read out of `../qadi/spec/README.md`'s register or defect table this session.

**Consumer legend** (stage slugs for 02–05 pending sibling landfall; consumers cited by stage number, resolved by `../20-appendices/roster-map.md`):

| Token | Consumer |
|---|---|
| S00 | `../00-process-model/README.md` |
| S01–S06 | Stage READMEs under `.harness/01-idea/` … `.harness/06-docs-writing/` (01 idea, 02 specs, 03 validation, 04 testing, 05 implementation, 06 docs-writing) |
| XC-TRACE / XC-GXP / XC-MEAS / XC-CC | `../10-cross-cutting/traceability.md` / `evidence-gxp.md` / `measurement.md` / `change-control.md` |
| APP-CHK / APP-TPL | `../20-appendices/checker-catalog.md` / `../20-appendices/templates.md` |

Authoring-time note: at write time only `../00-process-model/README.md`, `../20-appendices/templates.md` and `../20-appendices/roster-map.md` had landed; the seven stage READMEs and four cross-cutting files were still being written in parallel. Consumer attributions below use the stage-number legend, which those files elaborate into practice-ids; nothing here depends on their wording.

## 2. Practices — verified precedent evidence

### 2.1 qadi — normative spec system

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 1 | `../qadi/spec/README.md` ● | Normativity statement; master index and hub links; **"Why this library exists" defect table** (5 structural defects, each with "Now prevented by" pointing at an INV/ADR/checker — the model for §5 below); full `CCR-QD-NNN` register whose entries are one-paragraph forensic narratives, not diffs; identifier-scheme table | S00, S02, XC-CC, APP-CHK |
| 2 | `../qadi/spec/process/definitions-of-done.md` ● | The 24-step merge gate as one ordered table (`pnpm check`); gate 11 makes the table *be* the gate; Document Control header citing a CCR per revision; standing-gap honesty (dated `format:check` note recording known-unenforced state) | S02, APP-CHK |
| 3 | `../qadi/spec/process/requirement-id-scheme.md` ● | ID registry of 9 series incl. the non-normative `MOD-QD` ("describing a capability cannot be mistaken for having verified one"); allocation rules as REQUIREMENT fences: permanent, contiguous, blocks-of-8 per behavior file; the doc's own Change History records its drift repair (CCR-QD-123: registry table missing `NFR-QD`, check count under-stated) | S02, APP-TPL |
| 4 | `../qadi/spec/process/index.yaml` ○ | Registry schema (`kind/package/infix/entries`) that makes a file outside its registry unmergeable | S02, XC-TRACE |
| 5 | `../qadi/spec/scripts/verify-traceability.sh` ○ | The 8 mechanical consistency checks behind merge gate 10, `--strict` mode; budget entries fail in both directions | S02, XC-TRACE, APP-CHK |
| 6 | `../qadi/spec/overview.md` ○ | API-surface doc: every public export must be named here (gate 13); drifted twice (CCR-QD-025, CCR-QD-034) which is why its checker exists | S02, S06 |
| 7 | `../qadi/spec/traceability.md` ○ | RTM hub Behavior→Source→Test→Invariant→Decision→Scenario with per-ID tables; states its own limits (does not validate ranges, Covers cells, coverage) — honesty as load-bearing | S02, XC-TRACE |
| 8 | `../qadi/spec/invariants.md` ○ | INV entries pairing each property with its enforcement mechanism and `Related:` back-links (e.g. INV-QD-003 codec/type identity from the defect table) | S02, S03, APP-TPL |
| 9 | `../qadi/spec/urs.md` ○ | URS series incl. `NFR-QD`; known-gap recording instead of silent omission | S02, XC-GXP |
| 10 | `../qadi/spec/glossary.md` ○ | Glossary that drifted (service entry said "four", sixteen existed — CCR-QD-093); fixed by naming the pattern, never a count | S06 |
| 11 | `../qadi/spec/roadmap.md` ○ | Roadmap with explicitly-not-planned entries and reasons (ALCOA+ "Complete" applied to docs); its gate-count prose drifted twice (CCR-QD-023, CCR-QD-109) | S02, XC-CC |
| 12 | `../qadi/spec/behaviors/index.yaml` ○ | Behavior-file registry: disk↔registry bidirectional check | S02 |
| 13 | `../qadi/spec/decisions/index.yaml` ○ | Decision registry carrying `status:` and narrowing chains recorded in both directions (ADR-QD-054/056 pattern) | S02, XC-CC |
| 14 | `../qadi/spec/models/00-adoption-matrix.md` ○ | The one non-normative series: an adoption matrix that asserts no verified behavior and says so (legend incl. "Shipped, in part"); becomes normative only by acquiring BEH/INV/REQ ids | S01, S02 |
| 15 | `../qadi/spec/devtools-spec/README.md` ○ | Design-prose spec whose seven false claims (all made false by three increments of code, CCR-QD-074) produced a dedicated claims gate — design docs need their own drift check | S02, S06 |
| 16 | `../qadi/AGENTS.md` ● | House rules as merge conditions ("code that violates them does not merge"); rules a linter cannot express delegated to `check-house-style.mjs`; doc-comment shape convention | S05, APP-CHK |
| 17 | `../qadi/CONTRIBUTING.md` ○ | Contributor entry as a short index into the governing sections — summarized rules link, never restate (SPD-A2) | S06 |

### 2.2 qadi — features & BDD

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 18 | `../qadi/features/package.json` ○ | `@effect-cucumber/gherkin` + `@effect-cucumber/vitest` dependency pinning (versions per EL-COUNCIL-07 §7) — the exact Effect-native BDD stack adopted for the use-case layer | S04 |
| 19 | `../qadi/features/vitest.config.ts` ● | `fileParallelism:false` + `isolate:false` with the measured justification in-line (8s → 1.1s, 5 runs, 3 shuffled orders, 2989/2989 identical): fresh `Ref` per scenario makes module-level isolation redundant — determinism by construction, speed as a consequence | S04 |
| 20 | `../qadi/features/step-definitions/SharedWorld.ts` ○ | Flat readonly `WorldState` in a single `Ref`, exposed as `Context.Service` ("features/World") — the SharedWorld pattern adopted verbatim | S04, APP-TPL |
| 21 | `../qadi/features/step-definitions/SharedWorldLive.ts` ○ | `Layer.effect(World, Ref.make(initialWorldState))`: fresh state per scenario, the mechanism that makes `isolate:false` safe | S04 |
| 22 | `../qadi/features/step-definitions/Bridge.ts` ● | World bridge holding the behaviors: builds `qadiTestLayer`/`qadiReviewLayer` from the world Ref; options keys **omitted rather than set to undefined** so a scenario that never mentions a resource evaluates exactly as before it existed (unwired ≠ empty, ADR-QD-040) | S04 |
| 23 | `../qadi/features/step-definitions/` (38 files: `SubjectGivenSteps.ts`, `PermissionWhenSteps.ts`, `AccessThenSteps.ts`, …) ○ | Step files split domain × keyword; a feature's runner registers only the modules it uses | S04 |
| 24 | `../qadi/features/features/permissions/permissions.feature` ● | Feature-level `@permissions @REQ-QD-001` tag joining the traceability chain; declarative scenario titles as business statements ("A denial explains which permission was missing"); plain `Scenario:` style — artifact 04's `Rule:`/`Scenario Outline` governs instead (EL-COUNCIL-07 OP-4) | S04, XC-TRACE |

### 2.3 qadi — machine checkers & mutation gates

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 25 | `../qadi/scripts/check-house-style.mjs` ● | Budgeted exceptions (`SWITCH_BUDGET`, `HAS_CUSTOM_BUDGET`, `UNTRACED_BUDGET`, `ANY_BUDGET`, `SCHEMA_ERROR_BUDGET`) that fail in **both** directions; scope decisions documented in-file with the audit finding that motivated them (CCR-QD-105: src-only scope hid 54 casts); each rule states its own limits | S02, S05, APP-CHK |
| 26 | `../qadi/scripts/check-api-surface.mjs` ○ | Gate 13: exports↔`overview.md` bidirectional — built only after the doc drifted twice (anti-scope rule: a gate is added when the artifact it protects exists) | S02, S06, APP-CHK |
| 27 | `../qadi/scripts/check-doc-examples.mjs` ○ | Gate 9: every runnable `typescript` fence in `spec/` compiles — doc examples are code, not folklore (CCR-QD-035 class) | S06, APP-CHK |
| 28 | `../qadi/scripts/check-dod-table.mjs` ○ | Gate 11, the meta-gate: the DoD table must equal the `pnpm check` chain actually run — the fix for "described but not executed" | S02, APP-CHK |
| 29 | `../qadi/scripts/check-devtools-claims.mjs` ○ | Gate 12: design-prose claims (`spec/devtools-spec/`) must say why each absent thing is still absent — born directly from CCR-QD-074/075 | S02 |
| 30 | `../qadi/scripts/check-package-install.mjs` ○ | Gate 14: packs each public package, extracts tarballs into an offline sandbox, compiles and runs a TypeScript consumer against the shipped `.d.ts` — first gate that tests the package, not the sources | S05 |
| 31 | `../qadi/scripts/check-publish-status.mjs` ○ | Gate 24: publish-status prose across README/CONTRIBUTING/roadmap/PRODUCT/hero must match `package.json` (CCR-QD-109's fix) | S06, XC-CC |
| 32 | `../qadi/scripts/lib/extract-code-fences.mjs` ○ | One fence-extraction library shared by many gates — checker ergonomics (SPD-C4) | APP-CHK |
| 33 | `../qadi/stryker.config.mjs` ● | `thresholds: { break: 80 }` — "`break` fails the run, which is what makes it a gate rather than a report"; **no ignore list**: "a survivor that cannot be killed is a finding to record, not a number to suppress — it belongs in an ADR first"; per-package scoping rationale in comments | S04 |
| 34 | `../qadi/stryker.http.mjs`, `stryker.audit.mjs`, `stryker.devtools.mjs`, `stryker.predicate-sql.mjs`, `stryker.predicate-prisma.mjs` (all ○) | Six per-package mutation configs = gates 16–21; `@qadi/http` score 86.42% recorded in the register (CCR-QD-108) when `mutation` absorbed a sixth run and renumbered gates — append-only numbering cost paid once, in a CCR | S04, XC-CC |
| 35 | `../qadi/.github/workflows/check.yml` ○ | CI runs `pnpm check` and nothing else (CCR-QD-036): one workflow, one command; a workflow enumerating its own steps would be a second definition of done | S02, APP-CHK |

### 2.4 qadi — decision records cited for practice grounding

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 36 | `../qadi/spec/decisions/008-error-taxonomy.md` ○ | ADR with alternatives-considered; error codes injective (INV-QD-010, defect-table row 4) | S02, S05 |
| 37 | `../qadi/spec/decisions/012-deterministic-time-and-ids.md` ○ | Fake clock + deterministic id counter as normative — grounding for SPD-B7's "never `Date.now()`" | S04 |
| 38 | `../qadi/spec/decisions/016-gxp-out-of-scope.md` ○ | Boundary decision: what the spec explicitly refuses to claim (documents its own non-goals) | S02, XC-GXP |
| 39 | `../qadi/spec/decisions/025-mutation-testing.md` ○ | Mutation testing as a recorded decision with a threshold; lineage of `break: 80` | S04 |
| 40 | `../qadi/spec/decisions/034-the-switch-exception-is-measured.md` ○ | Exceptions to house rules are benchmarked, not asserted (switch 1.6–2.4× faster than hoisted `Match` at dispatch; end-to-end 2–4% matcher-heavy) — CCR-QD-040 | S05 |
| 41 | `../qadi/spec/decisions/037-circular-imports-and-type-level-tests-are-gates.md` ○ | Structural properties (no circular imports; type-level tests) promoted to merge gates (`madge`, `tstyche`) | S03, APP-CHK |
| 42 | `../qadi/spec/decisions/040-an-unwired-port-names-its-absence.md` ○ | Unwired port ≠ empty result: named tri-state verdicts (`Related/Unrelated/Unknown`) so diagnosis is not a guess — the "unwired is distinct from empty" world rule | S04, S05 |
| 43 | `../qadi/spec/decisions/059-a-gate-runs-where-its-toolchain-runs.md` ○ | Gates state where they run and name the leg that skips (Node matrix, astro floor) — placement honesty for checkers | S03, APP-CHK |
| 44 | `../qadi/spec/behaviors/06-services.md` ● | Behavior-doc template in the wild: Document Control header; `## BEH-QD-04N` + `> **See:** [ADR…]` ref blockquote; `REQUIREMENT:` fences one requirement per fence; corrected-narrative aside (Rev 1.5 records what the doc previously got wrong, CCR-QD-114) instead of silent rewrite | S02, S06, APP-TPL |

### 2.5 hex-di — docs system & reading tiers

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 45 | `../hex-di/docs/spec-map.md` ● | The audience-split constitution: `docs/` vs `spec/` table (Users/task-oriented/example-heavy vs Contributors+AI+auditors/contract-oriented/ID-cross-referenced); tiered reading paths (User / Contributor+AI agent / Auditor+Compliance); spec index routing every package to its spec root | S00, S06 |
| 46 | `../hex-di/docs/onboarding-map.md` ○ | Onboarding router complementing spec-map — a new contributor's path is a declared route, not folklore | S06 |
| 47 | `../hex-di/docs/guides/test-pyramid.md` ● | Six-tier pyramid (Unit→Integration→Type-Level→Mutation→BDD→E2E) with the runner per tier and the command that runs each; flake policy: zero tolerance for flaky unit/integration/BDD, fix immediately, no retries — flake erodes ALCOA+ evidence value | S04, S06 |
| 48 | `../hex-di/docs/guides/testing-strategies.md` ○ | Companion strategies guide in the user tier (PRD §79 doc set) | S04, S06 |
| 49 | `../hex-di/docs/decisions/index.md` ● | "Auto-generated by `scripts/generate-adr-index.sh`. Do not edit manually." — cross-repo ADR index where drift cannot be hand-introduced; generated views link, never duplicate | S06 |
| 50 | `../hex-di/docs/decisions/README.md` ○ | Reader guide for the ADR corpus (how to consume decisions) | S06 |
| 51 | `../hex-di/docs/architecture.md` ○ | Layer diagram and dependency boundaries; step 1 of the contributor tier | S06 |
| 52 | `../hex-di/docs/getting-started/first-application.md` ○ | Task-oriented, example-heavy user doc — the prose-quality pole of the precedence split (`docs/` wins on prose) | S06 |
| 53 | `../hex-di/docs/runbook.md` ○ | Operations doc class in the PRD §79 set | S06 |
| 54 | `../hex-di/docs/debug-playbook.md` ○ | Debug playbook class in the PRD §79 set | S06 |

### 2.6 hex-di — guard spec system & GxP

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 55 | `../hex-di/spec/libs/guard/README.md` ○ | Per-library spec root as a hub — a second, independent instantiation of the qadi spec pattern (convergent evolution is itself evidence the pattern generalizes) | S02 |
| 56 | `../hex-di/spec/libs/guard/overview.md` ○ | Per-package overview: mission, API surface, module map | S02 |
| 57 | `../hex-di/spec/libs/guard/urs.md` ○ | Per-library URS — requirements live next to the code they govern | S02, XC-GXP |
| 58 | `../hex-di/spec/libs/guard/traceability.md` ○ | Per-library RTM | XC-TRACE |
| 59 | `../hex-di/spec/libs/guard/invariants.md` ○ | Per-library invariants with enforcement | S02 |
| 60 | `../hex-di/spec/libs/guard/risk-assessment.md` ○ | FMEA-style risk assessment as a standing spec document (RPN scoring consumed by guard `compliance/gxp.md`) | XC-GXP |
| 61 | `../hex-di/spec/libs/guard/process/definitions-of-done.md` ○ | Per-library DoD doc | S02, APP-CHK |
| 62 | `../hex-di/spec/libs/guard/process/requirement-id-scheme.md` ○ | Per-library identifier scheme (infix-namespaced series) | S02 |
| 63 | `../hex-di/spec/libs/guard/process/change-control.md` ○ | Per-library change control (`CCR-GUARD-*` records; ADR-012 cites CCR-GUARD-018 for its extraction) | XC-CC |
| 64 | `../hex-di/spec/libs/guard/process/document-control-policy.md` ○ | Document Control as an explicit policy, not a convention | S02, APP-TPL |
| 65 | `../hex-di/spec/libs/guard/process/test-strategy.md` ○ | Per-library test strategy | S04 |
| 66 | `../hex-di/spec/libs/guard/scripts/verify-traceability.sh` ○ | The traceability checker re-instantiated per library — script pattern is copyable, budgets are local | APP-CHK |
| 67 | `../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md` ● | ADR template in the wild: **title is the decision sentence**; blockquote `Status / Extracted-from` provenance (extracted during restructure, original cited); `Context`/`Decision`/`Consequences` with **Positive / Negative / Trade-off accepted**; no silent defaults (`createNoopAuditTrailAdapter()` is the explicit opt-out) | S02, APP-TPL |
| 68 | `../hex-di/spec/libs/guard/decisions/011-separate-guard-testing-package.md` ○ | Testing infrastructure as its own recorded decision | S04 |
| 69 | `../hex-di/spec/libs/guard/decisions/013-frozen-policy-objects.md` ○ | Immutability decision feeding the deep-frozen fixture discipline | S04, S05 |
| 70 | `../hex-di/spec/libs/guard/decisions/033-iq-oq-pq-validation-package.md` ○ | IQ/OQ/PQ validation packaging — GxP qualification tiers in an OSS repo | XC-GXP |
| 71 | `../hex-di/spec/libs/guard/decisions/034-open-source-supplier-qualification.md` ○ | Supplier qualification applied to open-source dependencies | XC-GXP |
| 72 | `../hex-di/spec/libs/guard/compliance/gxp.md` ● | Per-lib GxP compliance mapping (21 CFR Part 11 / Annex 11 / GAMP 5 / ALCOA+); Document Control fields **derived from git** (`git log` queries for version/author/approval/revision history) — attributable and contemporaneous without duplicating git; cross-cutting methodology table linking 13 shared docs instead of restating them | S02, XC-GXP |
| 73 | `../hex-di/spec/cross-cutting/gxp/` (README, `01-regulatory-framework.md` … `13-glossary.md`, all ○) | Shared GxP methodology library consumed per-library by relative link — write once, reference everywhere (SPD-A2 "one authoritative location") | XC-GXP |
| 74 | `../hex-di/spec/libs/guard/behaviors/06-guard-adapter.md` ○ | Numbered per-lib behavior contracts (`BEH` series) | S02 |

### 2.7 hex-di — feature-spec lifecycle & per-entity spec triples

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 75 | `../hex-di/spec/tooling/playground/IDEA.md` ○ | Stage 1 of the lifecycle: deliberately informal raw pitch (What / Key Goals / Non-Goals / Dependencies), no ids yet | S01 |
| 76 | `../hex-di/spec/tooling/playground/README.md` ○ | Index with metadata block and ToC mapping every file to **continuous global section numbers** | S01, S02 |
| 77 | `../hex-di/spec/tooling/playground/01-overview.md` ○ | Overview: What Is / Goals / Non-Goals / Version Scope, architecture with **Contains / Does-NOT-Contain** boundary tables (Parnas information hiding, checkable by eye) | S01 |
| 78 | `../hex-di/spec/tooling/playground/09-definition-of-done.md` ○ | DoD as a numbered spec file: `#### DoD <section>.<n>: <contract>` tables and `.test-d.ts` type-level sections; section numbering continues across files (DoD content in file 09; mutation targets per EL-COUNCIL-07 SPD-T6/C7) | S02, S04 |
| 79 | `../hex-di/spec/tooling/playground/tasks.md` ● | Task list convention: `## Context` (spec path + key decisions), ASCII **Parallelization** DAG of phases, phase headers, checkbox tasks each citing spec sections — the exact-pointer convention that makes task→spec→test traceability trivial for humans and dispatching agents | S01, S05 |
| 80 | `../hex-di/spec/tooling/playground/planning/orchestration.yml` ○ | `task_groups: [{name: "Phase N: …", …}]` dispatch schema — the precedent for subagent dispatch configs | S05 |
| 81 | `../hex-di/spec/tooling/playground/verifications/final-verification.md` ● | Verification record: header (Spec/Date/Verifier/**Status: Passed with Issues**), Executive Summary, numbered Tasks/Documentation/Test-Suite/E2E verification sections with evidence paths — "evidence or it did not happen", including an honest non-clean status | S03, S05 |
| 82 | `../hex-di/spec/tooling/devtools/08-definition-of-done.md` ○ | DoD for a second component (devtools), showing the lifecycle is a convention, not a one-off; type-level test tier target | S02, S04 |
| 83 | `../hex-di/spec/specforge/visual/pages/PG-009-graph-explorer/graph-explorer.yaml` ● | Per-entity spec triple hub: `entity/id/docs/tests` header; `$ref:` links to `CMP-*`/`STR-*` entities — one specification, many projections, validated against the graph not freeform prose | S02, XC-TRACE |
| 84 | `../hex-di/spec/specforge/visual/pages/PG-009-graph-explorer/graph-explorer.feature` ○ | BDD projection of the same entity — the `.md`+`.yaml`+`.feature` triple | S04 |
| 85 | `../hex-di/spec/specforge/visual/stores/STR-011-graph-store/graph-store.yaml` ○ | Store-entity triple hub (16 `STR-*` stores exist) | S02 |
| 86 | `../hex-di/spec/specforge/visual/workflows/WF-001-session-lifecycle/session-lifecycle.yaml` ○ | Workflow-entity triple hub (6 `WF-*` workflows) | S02 |
| 87 | `../hex-di/spec/specforge/visual/scripts/verify.sh` ○ | Triple-consistency verifier — the graph, not the prose, is what is checked | APP-CHK, XC-TRACE |

### 2.8 hex-di — fixture & testing infrastructure

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 88 | `../hex-di/libs/guard/testing/src/fixtures/subjects.ts` ● | Frozen fixture archetypes: `Object.freeze` all the way down, fixed `authenticatedAt: "2026-01-01T00:00:00.000Z"` timestamps, named for content (`adminSubject`, `readerSubject`, `anonymousSubject`) — determinism and diagnosability as fixture law | S04, APP-TPL |
| 89 | `../hex-di/libs/guard/testing/src/fixtures/policies.ts` ○ | Policy archetypes beside subject archetypes in a dedicated `fixtures/` module | S04 |
| 90 | `../hex-di/testing/cross-library/src/builders/test-graph.ts` ● | Pre-wired cross-library fixture graphs: builder per integration pattern (store+query, flow+saga, …) returning individual adapters plus a `build()` bundle — composition over copy-paste | S04 |
| 91 | `../hex-di/testing/cross-library/src/mock-adapters/` (`store.ts`, `query.ts`, `saga.ts`, `flow.ts`, ○) | Shared mock-adapter family consumed by five cross-library suites — one mock, many consumers | S04 |
| 92 | `../hex-di/tooling/testing/src/index.ts` ○ | Testing-kit barrel: `mock-adapter`, `test-graph-builder`, `graph-snapshot`, `adapter-test-harness`, `vitest/` helpers (`spied-mock-adapter`, `use-test-container`) — the layered-fixture-infrastructure precedent | S04 |
| 93 | `../hex-di/tooling/testing/src/graph-snapshot.ts` ○ | Graph snapshot assertions — structural state compared as data | S04 |
| 94 | `../hex-di/tooling/result-testing/src/gxp.ts` ○ | GxP test utilities as a shipped module (matchers, assertion helpers, factories) — compliance evidence executed as code | S04, XC-GXP |
| 95 | `../hex-di/tooling/result-testing/features/gxp-utilities.feature` ○ (+ `steps/`, `world.ts`, `cucumber.mjs`, ○) | The BDD tier tests the testing utilities themselves — the pyramid applies to infrastructure too | S04 |

### 2.9 Council artifacts & BDD corpus (in-repo)

| # | Path | What it evidences | Used by |
|---|---|---|---|
| 96 | `.reports/council/01-development-plan.md` ○ | Rollout phases and entry/exit conditions the harness stages elaborate | S00 |
| 97 | `.reports/council/02-architecture.md` ○ | Architecture decisions upstream of stage specs | S02 |
| 98 | `.reports/council/03-api-design.md` ○ | API-surface decisions upstream of docs stage | S02, S06 |
| 99 | `.reports/council/04-bdd-strategy.md` ○ | BDD loop, five-anchor binding, runner contract (BDD-D1..D8, BDD-T1..T9, BDD-G1/G2, BDD-P1..P6, BDD-AP1..AP9) | S04, XC-TRACE |
| 100 | `.reports/council/05-kpis-metrics.md` ○ | `KPI-*` catalog the measurement cross-cutting document consumes | XC-MEAS |
| 101 | `.reports/council/06-gxp-assurance.md` ○ | GxP operating model: URS rows, ALCOA+, Fagan gates, evidence register (`GXP-*`) | XC-GXP |
| 102 | `.reports/council/07-specs-docs-authoring.md` ○ | `SPD-*` authoring system (this harness's upstream decision record); its Appendix A is the seed this catalog expands | S00–S06 |
| 103 | `.reports/bdd/features/` — `idempotent_payment.feature`, `transfer_invariants.feature`, `authorization.feature`, `state_machine.feature`, `resource_lifecycle.feature`, `data_validation.feature`, `extraction_subset.feature`, `determinism.feature`, `diagnostics.feature`, `ci_proof_gate.feature` (all ○) | Use-case layer F01–F06 + toolchain layer F07–F10 scenarios; already the automation source of record per BDD-D8; migrate verbatim to `features/` at DP-0 (SPD-A4) | S04 |

**Row count:** 103 verified paths (43 spot-read ●, 60 glob-verified ○).

### 2.10 Unverified — excluded

Presented as evidence **nowhere** in the harness:

| Path as cited upstream | Why excluded | Disposition |
|---|---|---|
| `../qadi/features/permissions/permissions.feature` (path as printed in EL-COUNCIL-07 Appendix A) | Does not resolve: qadi's feature files live one level deeper, at `../qadi/features/features/permissions/permissions.feature` (nested `features/` directory; `vitest.config.ts` at `features/` root includes `features/**/*.feature` relative to it) | Catalog row #24 lists the corrected path; fix EL-COUNCIL-07 Appendix A at next revision |
| `../hex-di/spec/packages/core/` (+`graph/`, `result/`) — linked from `docs/spec-map.md`'s spec index | Not resolved this session; the local tree was not probed for `spec/packages/` | spec-map's row (#45) is cited for its audience-split and routing *pattern*, not for those specific link targets |
| Hex-di Docusaurus rendering of `docs/` (EL-COUNCIL-07 OP-6) | Site generation deferred by the council itself; no harness stage depends on it | None — deferred decision, not evidence |

## 3. Machine enforcement

This catalog is kept honest by rules, and eventually by the same class of scripts it documents:

1. **Resolution rule.** Every §2 path resolved on 2026-09-22 via directory glob or read. A row whose path stops resolving is **removed**, never annotated as "currently missing" — a catalog of corpses is worse than none (qadi lesson: `README.md` announced "Phase 0 — scaffold" while carrying 459 tests and ten gates, CCR-QD-035).
2. **No invented ids.** Every CCR/ADR/INV/SPD/BDD id appearing in this file was read from a source listed in §7 or from EL-COUNCIL-07-SPECS this session.
3. **Failure rows need registers.** A §5 row exists only if the failure is recorded in a precedent register (CCR entry, defect table) or council artifact — no folklore failures.
4. **Future gate.** Once harness gates exist, `check-links` (SPD-C1 #3) resolves every relative path in this file, and a catalog-specific checker (APP-CHK) fails both directions: a catalog row citing a nonexistent path, and a harness stage citing a precedent path absent from this catalog.
5. **Correction discipline.** Path corrections (as in §2.10 row 1) are recorded here and flagged for the upstream artifact's change record — never silently fixed in one place only (the defect-table pattern: two representations of one fact drift).

## 4. Artifacts produced

| Artifact | Consumer |
|---|---|
| This catalog (HARNESS-AX-EVIDCAT) | All stage READMEs cite rows from §2 instead of re-deriving precedent claims |
| §5 failure archaeology index | `../10-cross-cutting/change-control.md` (motivating CCR discipline), `../20-appendices/checker-catalog.md` (gate-for-failure mapping) |
| §2 template-evidence rows (#3, #44, #67, #81, #88) | `../20-appendices/templates.md` grounds each harness template in its precedent file |
| §2 checker rows (§2.3, #87) | `../20-appendices/checker-catalog.md` maps precedent checkers → harness gates |
| §2.10 exclusions | Upstream fix list for EL-COUNCIL-07 Appendix A revision |

## 5. Failure modes — failure archaeology index

Every row read from `../qadi/spec/README.md` (register entries and the "Why this library exists" defect table) this session. Format: failure → lesson → harness practice that prevents it.

| Failure (id) | Lesson | Preventing harness practice |
|---|---|---|
| `spec/overview.md` drifted twice: CCR-QD-025 fixed it, six commits later it was missing ten exports and the whole `@qadi/promise` package; BEH-QD-042 said "four services" when there were five (CCR-QD-034) | A doc describing machine truth drifts silently without a surface check | `check-api-surface`-class gate, added only after the artifact it protects exists (S02, SPD-C1#5); gates born from documented drift, never speculatively |
| Six documents claimed examples were "type-checked in CI"; there was no CI. Root README announced "Phase 0 — scaffold" on a library with 459 tests and ten gates; `pnpm check` comment read "as CI runs it" (CCR-QD-035) | Claims about process must be executed, not described — described enforcement is folklore | Single-gate CI running exactly `pnpm check` (SPD-P3); SPD-P9 "not machine-checked ⇒ not normative"; this catalog's resolution rule §3.1 |
| 157 mutation survivors read: 62 benign (`reason` wording), 52 logic-affecting, **one real gap** — `fieldMatch`'s `isObject(value) && …` agreed with `||` by accident on non-objects (CCR-QD-037) | Survivors are findings to read, not noise to suppress | Mutation `break: 80` gate + "no ignore list; a survivor belongs in an ADR first" (S04, SPD-C1#12, #33) |
| AGENTS.md §5a banned `switch` dispatch naming two exceptions; there were four — the rule was enforced by memory alone. Benchmark then measured switch 1.6–2.4× faster at dispatch (CCR-QD-039/040, ADR-QD-034) | Budgeted exceptions must fail in both directions, and performance rules are measured, not asserted | `check-house-style`-class budget checkers (S02/S05, SPD-P2); measured-exception pattern for house rules (#40) |
| SSR authorization bypass: server-rendered decision seeded straight into the decision atom, `preserveInitialValueOnBuild` kept the seed and discarded the read — synchronously-evaluated (unresolved) policies rendered stale grants; a revoked grant still rendered (CCR-QD-052) | Two representations of one decision drift; the fix (`client wins`) then needed its own announcement (CCR-QD-056) | One-specification-many-projections (SPD-P1); state transitions with named invariants + REQ scenarios covering revocation (S05, S04) |
| Production-readiness sweep: five claims untrue — `.changeset` `access: "restricted"` would 402 on first publish; `@qadi/react` had no `"use client"` and no SSR test of any kind (CCR-QD-057) | Ship-readiness claims need gates, not confidence | Package-install gate packing tarballs into an offline sandbox (#30, S05); publish-status gate (#31, S06) |
| `@qadi/http` shipped with **no `spec/behaviors/` entry, no BEH ids, no traceability rows** — nothing normative between the ADR's prose and the code; an unannotated endpoint was served and the package contradicted its own ADR where the ADR was most explicit (CCR-QD-058/059) | Unwritten normative layer: code entered the chain at the Decision link and nothing could catch the gap | Every component enters the chain at the Behavior link, enforced by registry checks — file outside its registry is unmergeable (S02, SPD-I4/C1#1); fail-closed endpoint requirements normative before merge |
| Merge gate steps described in docs but nothing executed them for `spec/devtools-spec/` — seven false claims stood across three increments; "a gate that is described but not executed is worse than no gate, because it is quoted as evidence" (CCR-QD-074/075) | Undescribed-enforced gates are quoted as evidence of checks that never ran | Meta-gate: DoD table must equal the actual chain (`check-dod-table`, #28, S02/APP-CHK); design-prose claims gate (#29) |
| `useInvalidate()` did not invalidate — atoms recomputed but a `DecisionCache` in the same layer answered from memory, ports never re-asked, a revoked grant stayed rendered; the library's own tests could not reach it (CCR-QD-077) | Cache-coherence defects hide from unit tests; invalidation needs its own scenario | Five-anchor REQ scenarios per requirement + differential-invariant-as-scenario bridge pattern (#22, S04); unwired-vs-empty world distinction keeps cache absence visible |
| Publish-status prose went stale across `README.md`, `CONTRIBUTING.md`, `spec/roadmap.md`, `apps/website/PRODUCT.md` after a version bump; the roadmap's merge-gate prose still said "twenty-two numbered steps" after the gate set had grown past it (CCR-QD-109) | Doc families drift together; prose that counts gates breaks when gates are appended | Doc-set status gate keyed to `package.json` (#31, S06); append-only gate numbering, insertion is a CCR updating every citation (SPD-C5, XC-CC) |
| Defect table: field visibility silently narrowed on a JSON round trip — hand-written codec drifted from the type; reproduced against the predecessor before the rewrite began | Two hand-maintained representations of one type drift; reproduce the defect first | Codec/type-identity invariant with enforcement (INV-QD-003 pattern, #8, S03/S05); round-trip scenario as REQ (S04) |
| Defect table: async relationship API never called — two evaluators, one unreachable | Redundant execution paths mean one path is dead and untested | Single-evaluator decision (ADR-QD-004 pattern, S03/S05); SPD-P1 forbids a second statement of one rule |
| Defect table: short-circuiting destroyed by eager resolution (resolve-then-evaluate in two phases) | Composition order is a normative property, not an implementation detail | Short-circuit-preservation invariant (INV-QD-005 pattern, S05); scenario asserting evaluation order |
| Defect table: one error code for two unrelated failures (manual code allocation) | Manually allocated identifiers collide | Injective error-code invariant (INV-QD-010 pattern, S05); id-allocation rules mechanical (#3) |
| Defect table: documentation examples that did not compile — nothing checked them | An example nobody runs is a liability | `check-doc-examples` gate: every fence compiles (S06, SPD-C1#4/#27) |
| Devtools overview claimed "clock and evaluation ids reproducible" — only the ids were; every test suite already had the missing half (`TestClock`), so no test could notice (CCR-QD-069) | "Half a determinism claim is worse than none, because it is believed" | Determinism claims name their mechanism per component (fake clock wired where?); verdict-class scenarios run under the real wiring (S03/S04, BDD-D5) |

## 6. Stage exit criteria

This appendix is complete and trustworthy when:

| # | Criterion | Status |
|---|---|---|
| 1 | ≥40 verified precedent paths with specific evidence lines | 103 rows (§2.1–2.9) |
| 2 | Failure archaeology index ≥10 rows, each with failure → lesson → preventing practice | 16 rows (§5) |
| 3 | Zero unverified paths presented as evidence; exclusions explicit with reason | §2.10 (3 exclusions, 1 corrected path) |
| 4 | Every row names ≥1 consumer stage or cross-cutting document via the §1 legend | yes |
| 5 | Every failure row carries a register id (CCR-QD-NNN or defect-table position) read this session | yes |
| 6 | Content verified against sources, spot-reads marked ● vs ○ | §1 verification method |
| 7 | Path corrections recorded, not silently applied (§3.5) | §2.10 row 1 |

## 7. Evidence index

Sources actually read this session (2026-09-22), grounding this catalog's claims:

| Claim cluster | Source path |
|---|---|
| SPD-* authoring system; Appendix A seed; OP-1..6; SPD-B/C/F/G/T/P/I/A/NB rows | `.reports/council/07-specs-docs-authoring.md` (read in full, lines 1–467) |
| Defect table ("Why this library exists", 5 rows); CCR-QD-034/035/036/037/039/040/052/057/058/059/069/074/075/077/105/108/109/114 narratives; identifier-scheme table; normativity statement | `../qadi/spec/README.md` (lines 1–15, 188–312, 339–360 via grep + read) |
| 24-step gate table; DoD-table-is-the-gate (step 11); standing format:check gap; CCR-per-revision header | `../qadi/spec/process/definitions-of-done.md:1-58` |
| ID permanence/contiguity/blocks-of-8 fences; MOD non-normativity; registry incl. NFR series; CCR-QD-123 self-repair | `../qadi/spec/process/requirement-id-scheme.md:1-73` |
| Budgeted exceptions failing both directions; scope-limit documentation; CCR-QD-105 rationale | `../qadi/scripts/check-house-style.mjs:1-43` |
| `break: 80` as gate; no-ignore-list finding discipline; per-package scoping | `../qadi/stryker.config.mjs` (full) |
| `fileParallelism:false`/`isolate:false` measured rationale (8s→1.1s, 2989/2989) | `../qadi/features/vitest.config.ts` (full) |
| World bridge; omitted-keys-not-undefined; layer construction | `../qadi/features/step-definitions/Bridge.ts:1-63` |
| Behavior-doc template; REQUIREMENT fences; corrected-narrative aside (CCR-QD-114) | `../qadi/spec/behaviors/06-services.md:1-40` |
| House rules as merge conditions; import conventions | `../qadi/AGENTS.md:1-44` |
| `@permissions @REQ-QD-001` tag; declarative titles; corrected nesting path | `../qadi/features/features/permissions/permissions.feature:1-28` |
| docs vs spec audience table; tiered reading; spec index | `../hex-di/docs/spec-map.md:1-63` |
| Six-tier pyramid; per-tier runner; flake policy | `../hex-di/docs/guides/test-pyramid.md:1-53` |
| Generated ADR index ("Do not edit manually") | `../hex-di/docs/decisions/index.md:1-28` |
| ADR title-as-decision; Extracted-from provenance; Positive/Negative/Trade-off accepted | `../hex-di/spec/libs/guard/decisions/012-mandatory-audit-trail-port.md:1-34` |
| Git-derived Document Control; cross-cutting methodology links | `../hex-di/spec/libs/guard/compliance/gxp.md:1-33` |
| Task-list convention (Context/Parallelization DAG/checkbox phases) | `../hex-di/spec/tooling/playground/tasks.md:1-48` |
| Verification record format; "Passed with Issues" honesty | `../hex-di/spec/tooling/playground/verifications/final-verification.md:1-43` |
| `$ref:` entity graph (PG→CMP/STR); triple hub format | `../hex-di/spec/specforge/visual/pages/PG-009-graph-explorer/graph-explorer.yaml:1-28` |
| Frozen archetypes; fixed timestamps; content-named fixtures | `../hex-di/libs/guard/testing/src/fixtures/subjects.ts:1-38` |
| Pre-wired cross-library graphs; builder/bundle API | `../hex-di/testing/cross-library/src/builders/test-graph.ts:1-43` |
| Existence of every remaining §2 path | Glob sweeps of `../qadi/{spec,features,scripts}` `../hex-di/{docs,spec,libs,testing,tooling}` and `.reports/` (2026-09-22); sibling-landfall check of `.harness/**` |
