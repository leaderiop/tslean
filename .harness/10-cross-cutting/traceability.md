# 10 — Traceability

> **Document ID:** HARNESS-10-TRACE · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

---

## 1. Purpose and inputs

Traceability is the spine that makes stage handoffs **mechanical**: a reviewer, a dispatching agent, or an auditor moves between documents by following identifiers, and a script — not a memory — decides whether the graph is complete. Two chains are maintained, at two granularities:

- **Capability-level spine** (EL-COUNCIL-06-GXP §10): `URS → FR → DS → BDD → KPI → Evidence`. Every user requirement must end in measured, committed evidence; the audit-closure edge runs backward.
- **Invariant-level chain** (PRD §87, carried per invariant by artifact 06 §10's `invariants` records): `Requirement → Specification → Source → IR → Theorem → Proof-result`. This is Heitmeyer's SCR-to-TAME bridge — a requirements model each of whose statements is mechanically checked against a proof — read concretely: the `@.agents/091-constance-heitmeyer.md` persona files *Using the SCR Toolset…* (IEEE Software 1998) and *Using TAME to prove requirements properties* (ASE 1998) as "directly analogous to Effect Lean's IR-to-Lean proof obligations". Cofer's DO-333 practice (`@.agents/093-darren-cofer.md`) makes traceability itself a certification objective: Effect Lean's evidence taxonomy "should mirror DO-333's objective modifications", and DO-333 credits come from *documented V&V evidence*, not declared trust (GXP-NB-06). Floyd (`@.agents/055-robert-w-floyd.md`) supplies the per-edge granularity: a proof obligation attached to each edge of the flowgraph — the invariant record's `sourceLocations` → `irNode` → `formalSpecification` triple is that obligation list, materialized.

**Inputs read for this document:** artifact 06 §10 (traceability scheme, mermaid, master-matrix JSON), §2 (GXP-URS-01..12 seed rows), GXP-AT-04; artifact 07 (SPD-I1..I4, SPD-B4, SPD-C1..C3, SPD-G5, SPD-T3..T6); artifact 04 §3 (five-anchor binding, BDD-D4/T1), §6 (traceability skeleton), §8 (open integration points); artifact 05 (KPI-01/02 registry); qadi `spec/traceability.md`, `spec/process/requirement-id-scheme.md`, `spec/scripts/verify-traceability.sh`, `spec/behaviors/06-services.md`, `spec/invariants.md`, `features/features/permissions/permissions.feature`; hex-di `spec/specforge/visual/` (per-entity triples, master `index.yaml`, `scripts/verify.sh`), `spec/libs/guard/tasks.md`, `spec/tooling/playground/tasks.md`. See §7 for the exact-claim index.

**Sibling documents this one serves:** the stage playbooks `../01-idea/README.md` … `../06-docs-writing/README.md` each say *which links their stage writes* (§3 table here is the contract); `../10-cross-cutting/measurement.md` consumes the KPI edge; `../10-cross-cutting/evidence-gxp.md` owns the Evidence edge; `../10-cross-cutting/change-control.md` owns ID permanence events (withdrawals, renames); `../20-appendices/checker-catalog.md` inventories the checkers; `../20-appendices/templates.md` carries the row templates.

---

## 2. Practices

### TRACE-P1: Make the ID registry the single join key

**Grounding.** Artifact 07 SPD-I1: one table in `spec/process/requirement-id-scheme.md` is the *single source of ID truth*, infix `EL`, and the checker enforces it. Every link in both chains is an identifier, and two independently maintained ID lists are a defect by construction (SPD-P1).

**Mechanism.** The registry (artifact 07 SPD-I1, restated — authoritative there):

| Prefix | Meaning | Defined in | Notes |
|---|---|---|---|
| `GXP-URS-NN` / `NFR-EL-NNN` | User / non-functional requirement | `spec/urs.md` | Seed = artifact 06 §2 `GXP-URS-01..12`, namespace retained (OP-2 ratified, CCR-EL-001) |
| `BEH-EL-NNN` | Functional behavior requirement | `spec/behaviors/NN-*.md` headings | Blocks of 8 per file (TRACE-P2) |
| `INV-EL-NNN` | Runtime invariant | `spec/invariants.md` | Each names its enforcement mechanism |
| `ADR-EL-NNN` | Architecture decision | `spec/decisions/NNN-*.md` | Status in file **and** `index.yaml` |
| `REQ-EL-NNN` | BDD-testable acceptance requirement | `features/**/*.feature` tags | Joins the chain; scenario identity stays `BDD-Snn` (BDD-T1) |
| `MOD-EL-NNN` | Supported-subset record | `spec/subset/NN-*.md` | The one **non-normative** series: "describing a capability cannot be mistaken for having verified one"; normative only by acquiring BEH/INV/REQ IDs |
| `SPEC-EL-<slug>` | Component feature spec | `spec/components/<slug>/` | SPD-T6 lifecycle |
| `FR` / design elements | `API-*` requirement-level rows; `ARC-*` + `API-*` design elements | artifact 06 §10 columns | FR/DS node ids until superseded by a 03-owned scheme |
| `DoD n`, `CCR-EL-NNN`, `EL-*`, `BDD-*`, `KPI-nn`, `EV:*`, `GXP-*` | Gates, change records, doc IDs, artifact 04/05/06 namespaces | SPD-I1 | This artifact only *links* them |

Every `spec/` subdirectory carries `index.yaml` (`kind` / `package` / `infix` / `entries[{id,file,title}]`; decisions add `status:`). The registry is authoritative: file on disk but not in registry, or the reverse, is a verification failure (SPD-I4).

**Precedent.** qadi `requirement-id-scheme.md` §2 — and its own Change History records the registry drifting: revision 1.2 added the missing `NFR-QD-NNN` row, "a real series `urs.md` declares and `verify-traceability.sh` mechanically traces" (CCR-QD-123). Even the join-key table needs a join-key check.

### TRACE-P2: Allocate IDs permanently, contiguously, in blocks of eight

**Grounding.** qadi `requirement-id-scheme.md` §3, three REQUIREMENT/RECOMMENDED fences; artifact 07 SPD-I2 adopts them "verbatim discipline".

**Mechanism.** (a) *Permanence* — a withdrawn requirement keeps its ID marked `Withdrawn`; the number is never reused, because "reuse would silently repoint every existing cross-reference and invalidate the traceability matrix". (b) *Contiguity* — gaps only via recorded withdrawal. (c) *Blocks of eight* per behavior file, so a later sub-requirement never renumbers a neighboring file. (d) Budgets (`KNOWN_SKIPS` / `KNOWN_GAPS`) fail **in both directions** — an undeclared gap fails, and so does a stale budget entry (SPD-I2). Permanence applies to numbers, not spellings: qadi's infix rename EG→QD kept every number (`BEH-EG-001` ≡ `BEH-QD-001`, CCR-QD-005) — the same pattern as the GXP-URS→URS-EL renumber.

**Precedent.** qadi CCR-QD-005 (infix rename, zero renumber); `verify-traceability.sh` check 7's bidirectional KNOWN_GAPS commentary ("a reviewed admission, not silent drift").

### TRACE-P3: Write every cross-reference in one syntax — and document what it does not check

**Grounding.** qadi `requirement-id-scheme.md` §5; artifact 07 SPD-I3.

**Mechanism.** Cross-references are relative markdown links whose *text is the identifier*: `[INV-EL-003](../invariants.md#inv-el-003-...)`. Heading anchors are GitHub slugs. **The anchor fragment is not verified** — qadi states this in its own scheme doc and we repeat the honesty rather than pretend otherwise: "An anchor naming a heading that does not exist therefore passes the merge gate, so these examples must cite real ones or they teach the wrong thing by being copied." Mitigation, not pretense: registry entries carry the full title, and the RTM §2/§3 tables pair each ID with its link, so a rotted fragment is caught by a reader following the table, and `check-registries` catches a rotted *file*.

**Precedent.** qadi `requirement-id-scheme.md` §5 (verbatim caveat); the `.scratch/` link incident below (TRACE-P8, check 6) shows why "the file resolves" and "the reference is readable" are different questions.

### TRACE-P4: Bind in-file, in both directions

**Grounding.** qadi `spec/behaviors/06-services.md` + `spec/invariants.md`; artifact 07 SPD-T3/T4 templates.

**Mechanism.** Every `## BEH-EL-0NN` heading carries a reference blockquote directly beneath it:

```markdown
## BEH-EL-0NN: <Title>
> **Invariant:** [INV-EL-0NN](../invariants.md#…) · **See:** [ADR-EL-0NN](../decisions/…) · **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)
```

Every invariant entry carries the back-links:

```markdown
**Related**: [BEH-EL-0NN](…), [ADR-EL-0NN](…)
```

"The graph is therefore navigable in both directions" (qadi §5). A forward link without a back-link is asymmetric — the same asymmetry rule the matrix enforces (TRACE-P8) applies to prose navigation. Invariant entries also name `Source` (file + enforcing mechanism) and `Implication` (the defect class foreclosed), because "an invariant nobody enforces is a wish" (qadi `invariants.md` header).

**Precedent.** `../qadi/spec/behaviors/06-services.md:19` — `> **See:** [ADR-QD-010](../decisions/010-context-service-and-layers.md)` under BEH-QD-041; `../qadi/spec/invariants.md:32` — `**Related**: [BEH-QD-002](behaviors/01-permissions.md), [ADR-QD-007](decisions/007-permission-token-representation.md)` under INV-QD-001.

### TRACE-P5: Tag every feature file into the chain

**Grounding.** artifact 04 §3 five-anchor binding (BDD-D4) + BDD-T1 (scenario identity `@BDD-Snn`); artifact 07 SPD-B4.

**Mechanism.** Feature-level tag = capability slug + requirement ID: `@payment @REQ-EL-001` — qadi's exact shape (`@permissions @REQ-QD-001`, first line of `features/features/permissions/permissions.feature`). Each scenario additionally carries its ID tag plus the five anchors (`@cmd:`, `@verdict:`, `@oracle:`, `@EV:`, `@criticality:` / `@phase:`); a docstring under `Feature:` states the invariant in one sentence. `check-traceability` cross-checks `@REQ-EL-*` tags against the RTM §5 table; an unmapped tag fails the gate (SPD-B4). The RTM maps `REQ-EL → BDD-Snn → URS → KPI → EV`.

**Precedent.** qadi §5 Acceptance-scenario table (31 tags, each row naming feature file + behaviors covered, with honest gap notes in-row — e.g. REQ-QD-022's note that two requirements "are asserted only in `Evaluate.test.ts`'s property tests — no scenario here counts resolver calls"); artifact 04 §6's 36-row skeleton.

### TRACE-P6: Point every task at a spec section

**Grounding.** hex-di task conventions (`spec/libs/guard/tasks.md`, `spec/tooling/playground/tasks.md`); artifact 07 SPD-T6.

**Mechanism.** A task body cites its normative source as `**Spec:** <file> Section N` — hex-di forms: `**Roadmap:** Item 1 | **Spec:** Sections 5-8 | **Dependencies:** None` and `**Spec:** `02-shared-infrastructure.md` Section 5.2`. This is "the exact-pointer convention that makes task→spec→test traceability trivial for both humans and dispatching agents" (SPD-T6). It depends on hex-di's **continuous section numbering across files** in a component spec (DoD file `09` holds sections 43–44) — a pointer must resolve to exactly one section. Each DoD section then carries a `#### DoD <section>.<n>: <contract>` test table, closing task → spec → test.

**Precedent.** `../hex-di/spec/libs/guard/tasks.md:23` (19 task groups, every one carrying a `Spec:` pointer); `../hex-di/spec/tooling/playground/tasks.md:80` (file+section form); hex-di `verifications/final-verification.md` header cites the spec root and records `Status: Passed with Issues` — verification is itself a traced record.

### TRACE-P7: Keep entity references a closed, global `$ref` graph

**Grounding.** hex-di SpecForge (`../hex-di/spec/specforge/visual/`); artifact 07 §1 (adopted answer to "How do docs relate?").

**Mechanism.** Each entity is a **triple** — `<id>.md` (human prose), `<id>.yaml` (machine graph), `<id>.feature` (executable behavior) — under a **global namespace**: `PG/STR/CMP/ACT/EVT/ELM/WF-NNN-slug`. The YAML carries `docs:` / `tests:` pointers and cross-entity `$ref`s (`consumers: [{ $ref: CMP-004-filter-bar }]`, event ids like `EVT-018-filter-changed`); the feature file's first line repeats the entity id as a tag (`@STR-001-filter-store`) and its steps reference only namespace ids. One master `index.yaml` lists all 88 triples; `scripts/verify.sh` enforces the graph is **closed**: (1) ID uniqueness, (2) every `$ref` resolves to a declared ID, (3) no orphans, (4) flux-cycle completeness, (5) `docs:` exists, (6) `tests:` exists, (7) index completeness. Effect Lean adopts the triple shape only where it pays (component specs: spec/prose + machine front-matter + feature), and the RTM remains the single hub — SpecForge's per-entity graph is the *local* weave, the RTM the *global* one.

**Precedent.** `../hex-di/spec/specforge/visual/stores/STR-001-filter-store/` (triple read in full); `visual/index.yaml` header ("88 triads (264 files) across 7 entity types"); `visual/scripts/verify.sh` (7 checks).

### TRACE-P8: Verify the matrix mechanically — in both directions

**Grounding.** qadi `spec/scripts/verify-traceability.sh` (8 checks); artifact 06 §10 rules 1–2; SPD-C1 #2.

**Mechanism — the qadi checks, enumerated precisely (they become `check-traceability.mjs`):**

| # | Script label (qadi) | Check |
|---|---|---|
| 1 | registry ↔ disk | Every `index.yaml` entry resolves to a file on disk, and every file on disk is registered — both directions |
| 2 | INV → RTM | Every `INV-QD-NNN` defined in `invariants.md` appears in `traceability.md` |
| 3 | ADR → RTM | Every `decisions/NNN-*.md` file maps to an `ADR-QD-NNN` present in `traceability.md` |
| 4 | URS → RTM (script label `3b`) | Every `URS-QD-NNN`/`NFR-QD-NNN` heading in `urs.md` has a row in its traceability table — "The heading declares a requirement; the table is where it is tied to a behavior and a test. A requirement added without a row is a requirement nobody has to satisfy." |
| 5 | feature tag → RTM | Every `REQ-QD-NNN` tag used in a `.feature` file is defined in `traceability.md` |
| 6 | links resolve | No broken relative markdown link anywhere in `spec/`; links inside fenced code blocks are skipped (illustrative syntax, not references); **a target that exists but is gitignored counts as broken** — `-e` alone asks "can *I* read this, which is the wrong question for a document other people have to read" |
| 7 | test paths exist | Every `packages/...` test-file path cited in the §4 test-file map exists on disk — existence only |
| 8 | CCR register | Every `CCR-QD-NNN` cited anywhere under `spec/` or `AGENTS.md` appears in the register; `KNOWN_SKIPS` (never-used numbering skips) and `KNOWN_GAPS` (cited-but-not-backfilled) fail in both directions |

Exit discipline: `--strict` treats SKIP as FAIL (merge gate always passes `--strict`); any FAIL exits 1; PASS/FAIL/SKIP table printed.

**The asymmetry rule (artifact 06 §10, binding on the matrix build):** (1) *forward completeness* — every URS has ≥1 FR, every FR ≥1 BDD scenario; (2) *backward validity* — every FR node and every BDD scenario carries an explicit `urs` backlink, and **the build fails on asymmetry**: each backlink must mirror the referenced URS row's forward links. The link table is normalized into first-class nodes (`frs[].urs`, `bddScenarios[].urs`), not bare string arrays; GXP-FI-00/FI-01 enforce inspection-side. Rule 3: KPI rows carry the URS acceptance criterion they measure (no orphan metrics). Rule 4: evidence rows are hash-linked to the exact revision (TRACE-P10, GXP-AT-04). Effect-lean additions (SPD-C1 #2): every `@REQ-EL-*` tag defined in the RTM; every `BDD-Snn` has a §6 row consistent with artifact 04's skeleton; five-anchor binding completeness per BDD-G1; every URS referenced ≥2 times (its heading + its RTM row).

**Precedent.** The whole check exists because the qadi predecessor "allowed orphaned documents to accumulate because nothing checked that the files on disk matched the declared registry" (script header); check 6's gitignore rule exists because three `.scratch/` links in ADR-QD-036/037 "resolved perfectly on the author's machine while failing on every clone, so CI was red for five commits with nothing local to show for it".

### TRACE-P9: State the matrix's limits inside the matrix

**Grounding.** qadi `spec/traceability.md`, "Traceability chain" section; SPD-C3 ("honesty about gaps is load-bearing: it is what lets an auditor trust the rest").

**Mechanism.** The RTM carries its own limits paragraph, copied in intent from qadi — the script "confirms every `INV-QD-NNN` … every `ADR-QD-NNN` … every `URS`/`NFR` id … every `@REQ-QD-NNN` tag … that every test file path cited in §4 exists on disk, and that no relative link anywhere in `spec/` is broken. **It does not validate §1's behavior ranges against the source files they name, that a §4 'Covers' cell is accurate, or §6's coverage percentages.** Column order is still a contract for readability, even where nothing enforces it." Every checker documents its own limits in the DoD doc (SPD-C3). A Covers cell or a range that needs machine truth gets promoted to a check; until then it is prose with declared enforcement (`checked by script | inspected under GXP-FI | explicitly unchecked` — SPD-P2).

**Precedent.** qadi `traceability.md:34-37` (the admission, verbatim discipline); qadi CCR-QD-075's lesson generalizes: "a gate that is described but not executed is worse than no gate, because it is quoted as evidence" — the same logic applied to limits: a limit nobody states is a claim nobody can audit.

### TRACE-P10: Resolve placeholders once, at integration — and hash evidence to revisions

**Grounding.** artifact 04 §8 (open integration points); artifact 07 SPD-G5; artifact 06 GXP-AT-04.

**Mechanism.** Feature files and the artifact 04 §6 skeleton carry literal `[KPI-xx]` / `[GXP-xx]` placeholders. They resolve **once**, at integration: `[KPI-xx]` against the artifact 05 registry (`KPI-01` critical-invariant coverage, `KPI-02` proof coverage ≥ 0.90 sorryAx-free, …), `[GXP-xx]`/`EV:*` against the GxP artifact's evidence register (ownership table in artifact 04 §8). After resolution, `check-traceability` fails any document citing a nonexistent EV/KPI ID **and** any EV record unreferenced by the RTM (SPD-G5, bidirectional). Evidence rows are **hash-linked to the exact revision** (GXP-AT-04): signature commits reference report hash, toolchain-lock hash, and source revision — "copying to another revision fails verification". The resolution event itself is a CCR-EL row (the renumber cross-map is CCR-EL-001), so no placeholder dies silently and no resolution is unrecorded.

**Precedent.** artifact 04 §6's 36 `[KPI-xx]`/`[GXP-xx]` rows; artifact 06 §10 worked row `GXP-EV-2026-0007 … report @ rev 8a31f6c`; qadi CCR-QD-035 as the anti-precedent (six documents claimed examples were "type-checked in CI" when no CI existed — an unresolved promise that read as evidence).

---

## 3. Machine enforcement

One checker owns the spine — `check-traceability.mjs` (SPD-C1 #2) — composed into the single merge gate `pnpm check` (SPD-C2; CI runs that and nothing else). It implements: qadi checks 1–8 (table above), the asymmetry rule (build fails on asymmetry), `@REQ-EL`/`BDD-Snn` cross-checks, five-anchor binding (BDD-G1 linter), and post-integration EV/KPI bidirectional citation checks (SPD-G5). Companion checkers it composes with: `check-registries` (SPD-C1 #1), `check-links` (C1 #3, gitignored-targets-are-broken), `check-ccr` (C1 #9, bidirectional register), `check-verdicts` (C1 #6 — `report.json` `status`/`gate` equal the scenario's `@verdict:`/gate anchor, which is what makes the Evidence edge of the spine factual rather than claimed).

| Property | Rule |
|---|---|
| Ordering | Milliseconds-cheap doc gates run before slow suites, so a drifted document fails before anything expensive starts (qadi placement rule) |
| Strictness | Merge context runs `--strict` (SKIP = FAIL); local iteration may be lenient (SPD-C4) |
| Failure meaning | A failed traceability check makes the change **unmergeable** — not "reported" (qadi: "a shortfall fails the run; it is not merely reported") |
| Checker numbering | Append-only; gate numbers are stable anchors, renumbering is a CCR event updating every citation (SPD-C5; qadi CCR-QD-108 absorbed exactly this cost) |
| Meta-drift | The checker catalog (`../20-appendices/checker-catalog.md`) and the DoD table must equal the actual gate chain — the qadi scheme doc drifted from its own script (listed six checks, eight performed; CCR-QD-123), so the catalog is itself gate-checked, in the spirit of `check-dod-table` (SPD-C1 #7) |
| What is *not* enforced | TRACE-P9's declared limits — ranges, Covers-cell accuracy, coverage percentages — plus anchor fragments (TRACE-P3). Declared, not hidden |

Matrix build: `spec/traceability.md` is the human hub; the master-matrix JSON (below) is "single source for the integrated site" (artifact 06 §10). The build renders one from the other's shared registries and **fails on asymmetry** between them.

---

## 4. Artifacts produced

| Artifact | Location | Producer stage | Content |
|---|---|---|---|
| ID scheme + registry table | `spec/process/requirement-id-scheme.md` | 02-spec | TRACE-P1/P2/P3 rules; the SPD-I1 table |
| Directory registries | `spec/**/index.yaml` | 02-spec (updated each stage) | `entries[{id,file,title}]`; bidirectionally checked |
| RTM hub | `spec/traceability.md` | 02-spec seeds; 04/05 extend | §1 behavior→source, §2 invariant table, §3 decision table, §4 test-file map, §5 scenario-tag table, §6 coverage + limits paragraph (TRACE-P9) |
| Master matrix | `evidence/traceability/master-matrix.json` (generated) | integration (05→06) | The JSON data model below; rendered for the evidence pack |
| Feature tags | `features/**/*.feature` | 04-behavior-testing | `@REQ-EL-NNN` + five anchors |
| Task pointers | `spec/components/<slug>/tasks.md` | 05-implementation | `**Spec:** <file> Section N` |
| Evidence rows | `evidence/<year>/GXP-EV-*/` | 05-implementation (CI) | report.json/md, ci-run.log, toolchain.lock, signatures.yaml — hash-linked (GXP-AT-04) |
| Resolution record | `spec/README.md` CCR-EL register | integration | CCR-EL-001 ratifications (URS namespace retained); `[KPI-xx]`/`[GXP-xx]` resolutions |

**Master traceability-matrix data model** — reproduced from artifact 06 §10 (shape is the schema; values are the worked idempotency example):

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

Note the asymmetry rule is *visible in the shape*: `requirements[].links.*` holds forward edges; `frs[].urs` and `bddScenarios[].urs` hold mandatory backward edges — first-class nodes, not bare string arrays. The `invariants[]` records carry the invariant-level chain fields per PRD §88 (`sourceLocations` → `irNode` → `formalSpecification` → `proofFile` → `status`/`lastVerifiedRevision`).

**The spine (capability level)** — reproduced from artifact 06 §10:

```mermaid
flowchart LR
    U["URS: GXP-URS-nn (this doc, §2)"] --> F["FR: functional requirements (API-* requirement-level rows)"]
    F --> D["DS: design elements (ARC-* design decisions + API-* design elements)"]
    D --> B["BDD: scenario IDs (BDD-S*) — living documentation"]
    B --> K["KPI: KPI-nn — measured acceptance"]
    K --> E["Evidence: EV:* tags + GXP-EV-yyyy-nnnn records — committed §58 reports, CI logs, signatures (§11)"]
    E -.->|"audit closure"| U
```

**The invariant-level chain** (PRD §87, per invariant record):

```mermaid
flowchart LR
    R["Requirement (URS/BEH statement)"] --> S["Specification (proof/Spec/*.lean)"]
    S --> I["Source implementation (src/*.ts @ revision)"]
    I --> IR["Effect IR node (irNode)"]
    IR --> T["Lean theorem (proof/Proof/*.lean)"]
    T --> P["Proof-result (status, lastVerifiedRevision)"]
    P -.->|"evidence row EV:* (GXP-AT-04 hash link)"| R
```

**Who writes which link when** — the handoff contract (stage playbooks own their rows):

| Link | Written in stage | When / trigger | Enforced by |
|---|---|---|---|
| Idea → PRD § anchor (no IDs yet) | `01-idea` | idea accepted into a component `IDEA.md` | 02-spec refuses unanchored features (SPD-T6: IDEA.md carries no IDs) |
| URS → FR (forward row) | `02-spec` | FR row added to RTM + `requirements[].links.fr` | check 4 (URS→RTM) + asymmetry rule 1 |
| FR → DS | `02-spec` | design element cited in FR node | asymmetry rule 1; registry checks |
| DS/ADR → affected INVs (both ADRs' status lines for narrowing chains) | `02-spec` | ADR written/narrowed | check 3; `index.yaml` status both directions |
| BEH heading → `Invariant/See/DoD` blockquote | `02-spec` (author), `05-implementation` (same-change update) | behavior doc drafted; every later code change to the behavior (qadi AGENTS §11: same change) | check-links; Fagan GXP-FI-02 |
| INV → `Related:` back-links | `02-spec` | invariant entry written; maintained on every citing change | bidirectional-navigability review (GXP-FI-02); asymmetry by analogy |
| Feature file → `@REQ-EL-NNN` tag + `BDD-Snn` | `04-behavior-testing` | feature authored under BDD-G1 inspection | check 5 (tag→RTM); BDD-G1 binding linter |
| Scenario → RTM §6 row + PRD + proof obligation | `04-behavior-testing` | scenario inspected (BDD-G1 gate) | BDD-Snn→§6 row check; five-anchor linter |
| Task → `**Spec:** file Section N` | `05-implementation` (authored at spec finalization in `02-spec` handoff) | task group written | pointer resolves to exactly one section (continuous numbering, SPD-T6) |
| Test file → RTM §4 `Covers` row | `05-implementation` | test lands | check 7 (path exists); Covers-cell accuracy = *declared unchecked* (TRACE-P9) |
| Evidence row → revision hash + toolchain lock | `05-implementation` (CI) | verdict-class scenario runs; report committed | GXP-AT-04; `check-verdicts`; `check-regression-evidence` (SPD-C1 #11) |
| `[KPI-xx]`/`[GXP-xx]` → real IDs | integration (`05-implementation` → `06-docs-writing` boundary; DP-1 gate) | placeholder resolution, one time, recorded as CCR-EL | SPD-G5 bidirectional EV/KPI citation check |
| Docs page → spec ID (link, never restate) | `06-docs-writing` | docs page written | `docs/spec-map.md` precedence rule (SPD-A2); check-links |

---

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Orphaned documents accumulate off-registry | qadi predecessor: "allowed orphaned documents to accumulate because nothing checked that the files on disk matched the declared registry" (`verify-traceability.sh` header) | TRACE-P7/P8 — check 1, both directions |
| Registry table itself drifts from what is traced | qadi CCR-QD-123: scheme §2 missed `NFR-QD-NNN`, "a real series `urs.md` declares and `verify-traceability.sh` mechanically traces" | TRACE-P1 — registry is gate-checked, not self-evident |
| Requirement declared but never tied to behavior/test | qadi check-3b comment: "A requirement added without a row is a requirement nobody has to satisfy" | TRACE-P8 — check 4 |
| Normative gap between prose and code ships a defect | qadi CCR-QD-058/059: fail-open HTTP endpoint shipped because "nothing normative sat between the ADR's prose and the code" | TRACE-P4/P5 — in-file binding + scenario tags make the gap unmergeable |
| A gate described but not executed is quoted as evidence | qadi CCR-QD-075 (merge gate described, not run) | TRACE-P8/P9 — checks live in `pnpm check`; limits declared where unchecked |
| Link resolves on author's machine, breaks every clone | qadi ADR-QD-036/037 `.scratch/` links; CI red five commits | TRACE-P8 — check 6: gitignored targets count as broken |
| Doc claims CI enforcement that does not exist | qadi CCR-QD-035: six docs claimed examples "type-checked in CI"; no CI existed | TRACE-P9/P10 — declared enforcement column; placeholders resolve once, recorded |
| CCR cited in docs but missing from register | qadi CCR-QD-112–117/119–122 backfilled late; CCR-QD-152 found missing *while the check was written* | TRACE-P8 — check 8, bidirectional KNOWN_GAPS |
| One-directional links (URS lists FR; FR has no `urs` backlink) | artifact 06 §10 rule 2 makes asymmetry a build failure; GXP-FI-00/FI-01 | TRACE-P8 — asymmetry rule, first-class nodes |
| IDs reused or renumbered, silently repointing references | qadi §3 REQUIREMENT fence: "Reuse would silently repoint every existing cross-reference" | TRACE-P2 — permanence, contiguity, blocks of 8 |
| Anchor fragments rot as headings rename | qadi §5: fragments "not verified by `verify-traceability.sh`" | TRACE-P3 — stated caveat + registry titles; never claim fragment enforcement |
| Placeholder leaks into released docs as pseudo-evidence | artifact 04 §8 open points; SPD-G5 | TRACE-P10 — one-time resolution + bidirectional citation check |
| Task implemented against a spec that moved | hex-di tasks re-verified against updated specs (`libs/guard/tasks.md` note: "the code must match the updated spec definitions") | TRACE-P6 — section pointers + continuous numbering; final-verification re-check |
| Coverage percentages quoted as enforced when nothing checks them | qadi `traceability.md` §6 note (percentages not validated by the script) | TRACE-P9 — limits paragraph in the matrix itself |

---

## 6. Stage exit criteria

A stage is not "done" while its link rows in §3's table are unwritten. Per stage:

- **`01-idea`**: every accepted idea names its PRD § anchor; no IDs allocated (SPD-T6). No idea enters `02-spec` unanchored.
- **`02-spec`**: every URS/BEH/INV/ADR/REQ-EL ID allocated per TRACE-P2 and registered in `index.yaml`; RTM rows exist for every ID (checks 2–4); every BEH heading carries its blockquote and every INV its `Related:` line (TRACE-P4); forward links complete URS→FR→DS; limits paragraph present in the RTM skeleton (TRACE-P9).
- **`03-spec-validation`**: `check-traceability --strict` green on `spec/` alone; asymmetry check green (build would fail otherwise); checker limits documented next to the checker (SPD-C3).
- **`04-behavior-testing`**: every `@REQ-EL-*` tag defined in RTM §5 (check 5); every `BDD-Snn` has a §6 row with five-anchor binding (BDD-G1); no unmapped capability-slug tags.
- **`05-implementation`**: every task's `Spec:` pointer resolves to exactly one section; every test file cited in §4 exists (check 7); evidence rows committed hash-linked to revisions (GXP-AT-04); `[KPI-xx]`/`[GXP-xx]` either resolved (with CCR-EL row) or carried on the integration checklist with a named owner.
- **`06-docs-writing`**: docs link IDs instead of restating rules (SPD-A2); the auditor reading path renders `spec/traceability.md` + evidence pack (SPD-A3); post-resolution bidirectional EV/KPI citation check green (SPD-G5); no placeholder survives into released docs.

Program-level exit (DP-1, artifact 07 §11): "Every URS traced ≥1 FR ≥1 scenario, checked mechanically."

---

## 7. Evidence index

| Claim | Source path |
|---|---|
| Spine mermaid, rules 1–4, master-matrix JSON, worked URS row | `.reports/council/06-gxp-assurance.md` §10 (lines 332–426) |
| GXP-URS-01..12 seed rows with acceptance criteria | `.reports/council/06-gxp-assurance.md` §2 (lines 85–97) |
| GXP-AT-04 signature/hash-link rule | `.reports/council/06-gxp-assurance.md` (line 149) |
| SPD-I1 registry table; SPD-I2 allocation; SPD-I3 reference syntax + anchor caveat; SPD-I4 registries | `.reports/council/07-specs-docs-authoring.md` §4 |
| SPD-B4 feature tags; SPD-C1 checker inventory; SPD-C3 declared limits; SPD-G5 placeholder resolution; SPD-T6 task pointers; SPD-P2 enforcement trichotomy | `.reports/council/07-specs-docs-authoring.md` §§5–6, 7, 9 |
| BDD-D4 five anchors; BDD-T1 scenario identity; §6 skeleton (36 `[KPI-xx]`/`[GXP-xx]` rows); §8 resolution ownership | `.reports/council/04-bdd-strategy.md` (lines 91–103, 696–737, 755–760) |
| KPI-01/KPI-02 definitions and thresholds | `.reports/council/05-kpis-metrics.md` (lines 143–144) |
| Traceability chain + honesty paragraph ("does **not** validate §1's behavior ranges… §4 'Covers' cell… §6's coverage percentages") | `../qadi/spec/traceability.md` (lines 17–37) |
| ID registry §2, allocation §3, cross-reference obligations §4, reference syntax §5, directory registries §6; CCR-QD-123 drift | `../qadi/spec/process/requirement-id-scheme.md` |
| Checks 1–8 (labels, gitignore rule, KNOWN_SKIPS/KNOWN_GAPS, orphan-prevention header) | `../qadi/spec/scripts/verify-traceability.sh` (at `spec/scripts/`, not repo-root `scripts/`) |
| BEH ref blockquote (`> **See:** ADR-QD-010` under BEH-QD-041) | `../qadi/spec/behaviors/06-services.md` (line 19) |
| INV `Related:` back-links; "an invariant nobody enforces is a wish" | `../qadi/spec/invariants.md` (lines 17, 32, 49) |
| Feature tag form `@permissions @REQ-QD-001` | `../qadi/features/features/permissions/permissions.feature` (line 1) |
| Per-entity triple (md/yaml/feature), `$ref: CMP-004-filter-bar`, `docs:`/`tests:` pointers, `@STR-001-filter-store` feature tag | `../hex-di/spec/specforge/visual/stores/STR-001-filter-store/` (3 files) |
| Global namespaces PG/STR/CMP/ACT/EVT/ELM/WF; 88-tripad master index | `../hex-di/spec/specforge/visual/index.yaml` |
| SpecForge graph closure: 7 checks (uniqueness, ref resolution, orphans, flux, docs, tests, index) | `../hex-di/spec/specforge/visual/scripts/verify.sh` |
| `**Spec:** Sections 5-8` task pointers (19 groups); spec-changes note | `../hex-di/spec/libs/guard/tasks.md` (lines 23, 801) |
| `**Spec:** `file` Section N` file+section form | `../hex-di/spec/tooling/playground/tasks.md` (lines 80–414) |
| SCR→TAME requirements-to-proof bridge | `@.agents/091-constance-heitmeyer.md` (References) |
| DO-333 traceability-as-objective; tool qualification ≠ correctness | `@.agents/093-darren-cofer.md` (References; artifact 06 GXP-NB-06) |
| Per-edge proof obligations (`sourceLocations`→`irNode` granularity) | `@.agents/055-robert-w-floyd.md` (Why this engineer) |
