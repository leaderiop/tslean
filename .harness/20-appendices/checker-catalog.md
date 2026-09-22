# 20 — Checker Catalog: every machine check, its invariant, its precedent

> **Document ID:** HARNESS-AX-CHKCAT · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This appendix is the master catalog of machine checks. The stage files say *what* to do; the catalog says *what the machine will fail if you don't*. It exists because of two principles that artifact 07 states and both precedent repos paid for:

- **SPD-P2 — not machine-checked ⇒ not normative.** A rule nothing enforces is enforced by memory alone. qadi's house-style rule named two deliberate `switch` exceptions while four existed, "with nothing checking the count — the rule was enforced by memory alone" (`../qadi/spec/process/definitions-of-done.md`, CCR-QD-039 note).
- **SPD-P3 — one merge gate.** `pnpm check` *is* the definition of done; CI runs it and nothing else. "A workflow enumerating its own steps would be a second definition of done" (qadi CCR-QD-036). Effect-lean composes every gate in this catalog into one `pnpm check` (SPD-C2).

Inputs (all read this session):

| Input | Used for |
|---|---|
| `EL-COUNCIL-07-SPECS` (`.reports/council/07-specs-docs-authoring.md`) §6 SPD-C1, §11 rollout, SPD-B8, SPD-C2..C8 | Table 1 rows, DP-phase of introduction, flake policy adoption |
| `../qadi/spec/process/definitions-of-done.md` (QADI-PROC-02 Rev 1.11, 283 lines) | Table 2: the 24-step merge gate, meta-gates, non-gates, ordering rationale, failure archaeology |
| `../qadi/spec/scripts/verify-traceability.sh` (8 checks) | Precedent detail for Table 1 rows 1–3, 9 |
| `../qadi/spec/README.md` Document history (CCR register) | Exact CCR narratives cited below |
| `../hex-di/docs/guides/test-pyramid.md` | Table 3: tier → script → CI mapping + flake policy |
| `EL-COUNCIL-04-BDD` (§5.1 runner contract, BDD-D6 verdict binding) | Table 1 row 6 |

**Reading order with siblings:** `../00-process-model/README.md` §2 places this catalog at the joints of the loop (gate G3, `pnpm check`); `../03-spec-validation/README.md` owns the *human* checks (Fagan) that no script replaces (SPD-NB-4); `../20-appendices/evidence-catalog.md` owns *why each rule exists* (failure archaeology); `../20-appendices/checker-catalog.md` (this file) owns *what runs and in what order*.

---

## 2. Practices

This is a reference catalog, not a practice set — no P-ids are minted here. Every row cites the artifact-07 row it elaborates (SPD-C1 #n) or the precedent file it was read from.

### 2.1 Table 1 — Effect-lean gate inventory (SPD-C1, expanded)

Stage shorthand: **01** `../01-idea/` · **02** `../02-spec-writing/` · **03** `../03-spec-validation/` · **04** `../04-behavior-testing/` · **05** `../05-implementation/` · **06** `../06-docs-writing/` · **XC-T/E/M/C** `../10-cross-cutting/{traceability,evidence-gxp,measurement,change-control}.md`.

DP-phase is from the artifact 07 §11 rollout table. Three rows are **derived** (marked ◆) because §11 does not name them explicitly; the derivation is stated in the footnote below the table.

| ID | Script | Doc-invariant enforced (one sentence) | Stages | Precedent | DP-phase |
|---|---|---|---|---|---|
| SPD-C1 #1 | `check-registries.mjs` | Every `index.yaml` entry resolves to a file on disk and every `spec/*.md` is registered — a file outside its registry, or a registry row without a file, is unmergeable. | 01, 02, 04, 05, 06; XC-T, XC-C | qadi `verify-traceability.sh` checks 1 + 5: "The predecessor specification allowed orphaned documents to accumulate because nothing checked that the files on disk matched the declared registry" (script header comment) | DP-0 (§11: one of "the four needing no toolchain") |
| SPD-C1 #2 | `check-traceability.mjs` | Every INV/ADR/URS appears in the RTM, every URS carries ≥2 references, every `@REQ-EL-*` tag in `features/` is RTM-defined, every `BDD-Snn` has a §6 row consistent with artifact 04's skeleton, and five-anchor binding is complete (BDD-D1). | 02, 03, 04, 05, 06; XC-T, XC-E | qadi checks 2 (INV→RTM), 3 (ADR→RTM), 3b (URS→table: "a requirement added without a row is a requirement nobody has to satisfy"), 4 (feature tags), 6 (test paths exist) + artifact 04 BDD-G1 binding linter | DP-1 (§11: "`check-traceability` full (RTM live)") |
| SPD-C1 #3 | `check-links.mjs` | Every relative markdown link in `spec/` + `docs/` resolves, and a target that exists but is gitignored counts as broken. | 01–06 (all); XC all | qadi check 5: three links into `.scratch/` "resolved perfectly on the author's machine while failing on every clone, so CI was red for five commits" — "`-e` alone asks 'can *I* read this', which is the wrong question for a document other people have to read" | DP-0 (§11: one of the four) |
| SPD-C1 #4 | `check-doc-examples.mjs` | Every ` ```typescript ` fence in `spec/` + `docs/` compiles and imports what it uses; ` ```ts ` is reference-only by convention. | 02, 04, 05, 06 | qadi DoD step 9; the gate ran untabled until CCR-QD-026 — "the documented gate was *weaker* than the real one, which is the safe direction and still a defect in a normative document" | DP-0 (§11: one of the four) |
| SPD-C1 #5 | `check-api-surface.mjs` | `spec/overview.md` names every export of every public package, every name it lists is a real export, and every workspace package appears in its Packages table. | 02, 05, 06; XC-T | qadi CCR-QD-034: the overview drifted **twice** — CCR-QD-025 found it describing the library before any of seven enablers shipped; six commits later it was missing ten more exports and a whole package. "The third fix is a gate rather than an edit." | DP-1 (§11) |
| SPD-C1 #6 | `check-verdicts.mjs` | For every scenario the runner executes, `report.json`'s top-level `status`/`gate` equal the scenario's `@verdict:`/gate anchor (BDD-D6) — a claimed verdict that the report contradicts fails the gate. | 04, 05; XC-E, XC-M | `EL-COUNCIL-04-BDD` §5.1 (runner contract, verdict binding); qadi analog: `check-devtools-claims.mjs` — documents claiming absence must still be able to say why (CCR-QD-075) | DP-2 (§11: "needs the CLI + report schema") |
| SPD-C1 #7 ◆ | `check-dod-table.mjs` | The DoD table equals the chain `pnpm check` actually runs — the meta-gate that makes the table un-lying. | 01–06 (all stage exits cite gates); XC-C | qadi DoD step 11, born in CCR-QD-075: "Two gates for the documents nothing checked, and **the registry of gates turned out to be one of them**" — see §2.2 meta-gates | DP-0 ◆ (derived: §11 DP-0 exit is "`pnpm check` exists and runs all implemented gates in CI"; a chain without its meta-gate is exactly CCR-QD-075's defect) |
| SPD-C1 #8 ◆ | `check-house-style.mjs` | Budgeted exceptions (allowed `switch` dispatches, allowed untraced paths) fail in both directions — a new exception needs a written reason and a converted one needs the document updated. | 02, 05; XC-C | qadi CCR-QD-039: `SWITCH_BUDGET` — AGENTS §5a "named **two** deliberate exceptions while there were **four**"; the budget "declares each file and its exact number and fails in both directions" | DP-0 ◆ (derived: Node-only; §11 anti-scope rule — lands when the first budgeted house rule exists, which the harness conventions do at DP-0) |
| SPD-C1 #9 | `check-ccr.mjs` | Every CCR-EL cited anywhere appears in the `spec/README.md` register, and every register row is cited somewhere; KNOWN_SKIPS fail bidirectionally. | 01–06 (all); XC-C | qadi verify check 7 (every CCR-QD-NNN cited under `spec/` or AGENTS.md appears in the register); the register itself twice fell behind and needed backfill sweeps (CCR-QD-083–109 backfill note; re-audit sweep, issue #73, backfilled CCR-QD-112–122) | DP-0 (§11: one of the four) |
| SPD-C1 #10 ◆ | `check-prd-anchors.mjs` | Every "PRD §n" citation in `spec/` + `.reports/council/` resolves to exactly one heading in `PRD.md` body numbering. | 01, 02, 03, 06; XC-T | New (SPD-C8, finding not speculation): `PRD.md` carries two colliding numbering systems — `## 2.1 Vision` exists at two locations; `6.1` means *Financial invariants* in the §1 hierarchy sketch and *Effect evidence* in the body; all council artifacts cite body numbering | DP-0 ◆ (derived: §11 DP-0 deliverables include the "PRD anchor reconciliation CCR (SPD-C8)"; the checker needs no toolchain) |
| SPD-C1 #11 | `check-regression-evidence.mjs` | A claimed regression scenario (S04-class, `@verdict:UNPROVEN`) has its recorded failing log committed under `evidence/` **before** its fix merges. | 04, 05; XC-E | ALCOA+ contemporaneous record (`EL-COUNCIL-06` GXP-DI-03, via SPD-C1); qadi honesty analog: mutation survivors that cannot be killed are "a finding recorded in an ADR", never silently dropped (ADR-QD-025; CCR-QD-037 read all 157 survivors) | DP-2 (§11: "needs the CLI + report schema") |
| SPD-C1 #12 | `stryker run` per package | Mutation score ≥ 80 (`break: 80`) per package once packages exist; survivors are findings escalated to ADRs, never ignored. | 04, 05; XC-M | qadi: six Stryker configs run as merge-gate steps 16–21 (core CCR-QD-026, first score 89.22% over 1345 mutants; per-package split CCR-QD-080/086/108 because `vitest.dir` pinning makes cross-package mutants fail for the wrong reason); ADR-QD-025; hex-di pyramid tier 4 (CI `mutation` job, PR-only, path-filtered) | DP-2 (§11: "per-package mutation gates") |

**Plus the existing toolchain gates when they exist** — `tsc`, lint, `vitest`, the `features` BDD suite, and the `effect-lean check` proof gate — composing into the same single `pnpm check` (SPD-C1 closing note). Table 2 shows the full composition shape at 24 steps.

### 2.2 Table 2 — qadi precedent gate table: all 24 steps of `pnpm check`

Source: `../qadi/spec/process/definitions-of-done.md` (QADI-PROC-02 Rev 1.11), "Merge gate" table, transcribed as read. This is the **existence proof that a single-command merge gate of this size ships and runs in CI** — `.github/workflows/check.yml` "runs this command and nothing else" (CCR-QD-036). Effect-lean does not copy the 24 steps; it copies the *shape*: one table, one command, one workflow, meta-gate on the table itself.

| # | Command | Purpose (one line) |
|---|---|---|
| 1 | `tsc -b tsconfig.json` | Sources compile |
| 2 | `tsc -p tsconfig.test.json` | Tests compile |
| 3 | `oxlint` | Lint clean |
| 4 | `node scripts/check-house-style.mjs` | House rules the linter cannot express (budgeted exceptions, bidirectional — CCR-QD-039) |
| 5 | `madge --circular --extensions ts,tsx packages/*/src` | No circular imports across any package's sources (CCR-QD-048, ADR-QD-037) |
| 6 | `tstyche` | Type-level tests (`*.tst.ts`) pass, pinned to TypeScript `6.0.3` — a standing gap the ADR records rather than hides (CCR-QD-048; re-verified 2026-09-19, Rev 1.11) |
| 7 | `vitest run --coverage` | Tests pass; coverage thresholds **fail the run** (95% core, 90% workspace) |
| 8 | `pnpm --filter @qadi/features test` | Acceptance (Gherkin) scenarios pass |
| 9 | `node scripts/check-doc-examples.mjs` | Every runnable example in `spec/` compiles |
| 10 | `bash spec/scripts/verify-traceability.sh --strict` | Specification is internally consistent (8 structural checks; `--strict` makes SKIP fail) |
| 11 | `node scripts/check-dod-table.mjs` | This table is the merge gate `pnpm check` actually runs (meta-gate, CCR-QD-075) |
| 12 | `node scripts/check-devtools-claims.mjs` | `spec/devtools-spec/` says why each thing it calls absent still is (CCR-QD-075) |
| 13 | `node scripts/check-api-surface.mjs` | `spec/overview.md` names every export of every public package (CCR-QD-034, after two drifts) |
| 14 | `node scripts/check-package-install.mjs` | The packed packages install, resolve and authorize through their published `exports` maps — reads `tsconfig.build.json` statically because "it is the only check here that a stale directory cannot fool" (CCR-QD-038, ADR-QD-033) |
| 15 | `pnpm --filter @qadi/example-nextjs check` | The Next.js example type-checks, builds, and its claims hold in a real browser — the only step where a browser runs (CCR-QD-076) |
| 16 | `stryker run` | Mutation score on `packages/core` ≥ 80% (CCR-QD-026; replaces five hand-run passes "quoted into ADRs as prose, which nobody but their author could reproduce") |
| 17 | `stryker run stryker.devtools.mjs` | Mutation score on the `@qadi/devtools` **model** ≥ 80% (ran untabled from CCR-QD-067 until CCR-QD-075 tabled it — see below) |
| 18 | `stryker run stryker.predicate-sql.mjs` | Mutation score on `packages/predicate-sql` ≥ 80% — a surviving mutant makes wrong SQL, not slow SQL (CCR-QD-080) |
| 19 | `stryker run stryker.predicate-prisma.mjs` | Mutation score on `packages/predicate-prisma` ≥ 80% (CCR-QD-080, same reason) |
| 20 | `stryker run stryker.audit.mjs` | Mutation score on `packages/audit` ≥ 80% — a surviving mutant is a wrong audit trail (CCR-QD-086; mirrors core's barrel exclusion) |
| 21 | `stryker run stryker.http.mjs` | Mutation score on `packages/http` ≥ 80% — the one package with a *shipped* fail-open defect on record (CCR-QD-108; insertion renumbered old steps 21–22 to 22–23, and `check-dod-table.mjs` "verifies this rather than trusting the renumbering was done by hand correctly") |
| 22 | `node scripts/check-website-doc-examples.mjs` | Every runnable example in `apps/website`'s docs *content* compiles — sibling of step 9, same fence extraction via `scripts/lib/extract-code-fences.mjs` (CCR-QD-090) |
| 23 | `node scripts/check-website-build.mjs` | `apps/website` type-checks and builds on every CI matrix leg whose Node satisfies Astro's own declared floor; below the floor it names the skip and at least one leg must build or it fails outright (CCR-QD-091; runtime-scoped per CCR-QD-092, ADR-QD-059 "a gate runs where its toolchain runs") |
| 24 | `node scripts/check-publish-status.mjs` | Publish-status prose in five documents (homepage scanned twice — hero badge and status card) matches `package.json`'s version; deliberately never queries the npm registry, keeping the gate deterministic (CCR-QD-109, ADR-QD-038) |

**Meta-gates** (the two gates CCR-QD-075 added "for the documents nothing checked"):

- **Step 11, `check-dod-table.mjs` — the registry of gates checks itself.** Before it existed, the table documented one of the two `mutation` configs (step 17 had been "running untabled since CCR-QD-067"), "so the documented gate was **weaker than the real one** — the same defect `check-doc-examples.mjs` caused above, and one that misled a reader of this repository into reporting a devtools-only score as the whole picture." The checker now compares the table against `pnpm check`'s actual chain, so a third occurrence fails the build.
- **Step 12, `check-devtools-claims.mjs` — documents that claim absence must justify it.** Scoped from CCR-QD-074, which found seven false claims in `spec/devtools-spec/`, all seven made false by the three increments immediately before — "nothing gated prose there and nothing could have", so the gate forces each still-absent capability to carry a current reason.

**Deliberate NON-gates**, with the recorded reasons (SPD-C2's "cost accepted knowingly"):

| Non-gate | Reason as recorded |
|---|---|
| `pnpm bench` | "is **not** a gate and is not in `pnpm check` (ADR-QD-034). A timing threshold on a shared runner fails for reasons unrelated to the change under test." Benchmarks are a tool for *arguing about* a regression (`vitest bench --compare`, CCR-QD-040 measured `switch` at 1.6–2.4× the hoisted-`Match` dispatch); `packages/*/bench` stays type-checked so benchmarks cannot rot away from the API they measure. |
| `pnpm format:check` | Not in `pnpm check`; fails on **207 of 376 files** as of 2026-09-08 (clean-checkout snapshot, not a gated number — see AGENTS.md §17's CCR-QD-121 correction, which the DoD note had itself drifted from before that fix). "A pre-existing state nobody has decided about — recorded here rather than left for someone to discover." The lesson for effect-lean: anything outside the one gate must be a **dated, counted, standing-gap entry**, never an unstated omission. |

### 2.3 Table 3 — hex-di tier → script → CI mapping + flake policy

Source: `../hex-di/docs/guides/test-pyramid.md` (six tiers, "each catching different classes of defects"). Adopted for effect-lean's `docs/test-pyramid.md` (SPD-A1 tree) with the flake policy adopted verbatim in intent as SPD-B8.

| Tier | Local command | CI job | Runner |
|---|---|---|---|
| Unit | `pnpm test` | `test` | Vitest |
| Integration | `pnpm test` | `test` | Vitest |
| Type-Level | `pnpm test:types` (`.test-d.ts`, `expectTypeOf`) | `test-types` | Vitest typecheck |
| Mutation | `pnpm --filter <pkg> test:mutation` | `mutation` (**PR-only, path-filtered**) | Stryker |
| BDD / Acceptance | `pnpm --filter @hex-di/guard-features test` (plus `result`, `result-react`, `result-testing` `test:cucumber`) | `test` (guard-features step) | Cucumber |
| E2E | `pnpm test:e2e` | `e2e` | Playwright |

Local parity: `pnpm validate` = unit + integration + type-level; `pnpm validate:full` = validate + guard-features BDD + Playwright E2E; full parity checklist lives in hex-di `AGENTS.md` (linked from the pyramid page).

**Flake policy** (SPD-B8; rationale recorded there — "flake erodes the evidence value of every green run, which under ALCOA+ is a compliance property, not just a DX preference"):

| Rule | hex-di text (as read) |
|---|---|
| Unit/integration/BDD | **No tolerance** — "a test that passes inconsistently must be fixed immediately, not retried" |
| E2E | CI retry budget of **2 retries**, configured in `playwright.config.ts`, "since they depend on external processes" |
| Mutation | "may time out on slow runners — the CI matrix uses `--concurrency 2` to reduce flakiness" |
| Quarantine | 1. issue tagged `flaky-test` with test name + failure frequency; 2. if not fixed within **48 hours**, `.skip` with the issue referenced in a comment; 3. skipped tests "must be tracked and resolved within one sprint — do not let quarantined tests accumulate"; 4. `pnpm test` "must always run green on `main`; quarantining is a temporary measure" |
| Diagnosis | Check `docs/debug-playbook.md`; use `vi.useFakeTimers()` over real delays; ensure `beforeEach`/`afterEach` cleanup for order-dependent tests |


What each tier catches (tier descriptions as read from the pyramid page):

- **Unit** — "individual adapters, factories, and utilities in isolation with mocked dependencies."
- **Integration** — "service compositions with real or partially mocked dependency graphs," files under `tests/integration/` per package.
- **Type-Level** — "compile-time contracts using `.test-d.ts` files with `expectTypeOf` … regressions in generic type inference, branded types, and conditional type logic."
- **Mutation** — "test quality by introducing code mutations and checking that tests detect them" — the tier that grades the other tiers.
- **BDD / Acceptance** — Gherkin scenarios with TypeScript step definitions across the `result*` and `guard-features` packages.
- **E2E** — "full-stack browser and API tests against running example applications (react-showcase, hono-todo, pokenerve)."

Contrast with the qadi position (Table 2): qadi runs *everything* in one command with zero retries anywhere; hex-di splits tiers across four CI jobs and budgets E2E retries. Effect-lean follows qadi's single-command shape (SPD-P3, SPD-C2) and adopts hex-di's flake rules as the *quality bar inside* that command (SPD-B8).

### 2.4 Effect-lean composition: what `pnpm check` contains at each DP phase

The catalog rows are introduced per the §11 rollout; until a row's DP phase, it is a *planned* row with its trigger in the DoD doc (anti-scope rule), never a scaffolded always-pass. This is the concrete reading of §6's exit criteria:

| DP phase | Gates live in the single command | Explicitly still planned (with trigger) |
|---|---|---|
| DP-0 — Authoring scaffold | #1 registries, #3 links, #4 doc-examples, #9 ccr (the four needing no toolchain); #7 meta-gate verifying table = chain; #8 house-style and #10 prd-anchors as derived at Table 1 | #2 (RTM), #5 (overview doc), #6/#11 (CLI + report schema), #12 (packages) |
| DP-1 — Extractor MVP | + toolchain `tsc`/lint/`vitest`; #2 `check-traceability` full (RTM live); #5 `check-api-surface`; cucumber harness exemplars; `tools/bdd/run.sh` for F07–F10 | #6, #11, #12 |
| DP-2 — Pilot | + #6 `check-verdicts`, #11 `check-regression-evidence`, #12 per-package `stryker run`; `effect-lean check` proof gate; `features` BDD suite | — |

At every phase the invariant holds: **one command, one workflow, table equals chain** — and every citation of a gate as evidence names a row live at the current phase (§6, last bullet).

---

## 3. Machine enforcement

**One gate, one workflow (SPD-C2).** Every Table-1 checker plus the toolchain gates compose into `pnpm check`; CI is one workflow running that command and nothing else (precedent: CCR-QD-036 — CI pinned to a fixed Node rather than floating on `latest`, "so a toolchain change cannot report a failure that is not about the change"). Adding a gate means editing `pnpm check` **and** the DoD table together; `check-dod-table` fails the build if they diverge (SPD-C1 #7).

**Ordering principle — cheap doc gates before slow suites.** qadi's placement rationale, quoted from the DoD doc:

- Steps 5–6 (madge, tstyche) sit "after the lint family, before the slower runtime suite … for the same reason `check-doc-examples.mjs` already sits ahead of mutation testing: each takes under two seconds combined, so a regression in either fails before anything slower even starts."
- Step 13 runs before step 16 "deliberately: it takes milliseconds and mutation testing takes ninety seconds, so a drifted document fails fast."
- Step 15 sits after step 14 (packages are built, so the example compiles "against what ships") and before mutation testing, because "it takes about a minute and mutation testing takes rather more."

Effect-lean ordering, derived from the same rule: registry/link/example/anchor/ccr checks (milliseconds) → compile + lint + type tests → unit/integration suites → BDD scenarios → verdict/report equality → evidence-presence check → mutation gates (minutes). A drifted document must fail before anything expensive starts.

The recorded latencies behind that rule (all from the qadi DoD doc, as read):

| Recorded measurement | Placement it justifies |
|---|---|
| Steps 5–6 "each take under two seconds combined" (CCR-QD-048) | Ahead of the runtime suite — "a regression in either fails before anything slower even starts" |
| Step 13 "takes milliseconds"; step 16 "takes ninety seconds" (CCR-QD-034 note) | Doc gate before mutation — "a drifted document fails fast" |
| Step 15 "takes about a minute"; mutation "takes rather more"; placed after step 14 because the example "is a consumer, and it should compile against what ships" (CCR-QD-076) | Slow-but-cheaper consumer gates sit between build and mutation |
| Step 16 "adds about 75 seconds … the price of the gate being real rather than described" (CCR-QD-026) | Mutation gates run last; their cost is stated, not hidden |
| Step 23 runtime-scoped per CCR-QD-092 / ADR-QD-059 | "A gate runs where its toolchain runs, and says so where it does not" — placement interacts with CI matrix reality |

**Ergonomics (SPD-C4).** Checkers are small Node scripts sharing `scripts/lib/` — qadi's `extract-code-fences.mjs` pattern: "one extraction library, many gates" (Table 2 steps 9 and 22 are explicit siblings on this basis). Every checker prints a PASS/FAIL/SKIP table and supports `--strict` where SKIP must fail (merge context) and default leniency elsewhere (local iteration).

**Append-only numbering (SPD-C5).** Gates are numbered as stable anchors; insertion renumbers and is a CCR event updating every citation. qadi appended steps 22–23 to preserve numbers 1–20 (CCR-QD-090/091), then had to *give that up* when the sixth Stryker run landed inside the `mutation` alias ahead of them (CCR-QD-108) — and `check-dod-table.mjs` verified the renumbering rather than trusting it was done by hand.

**Honesty about limits (SPD-C3).** Each checker documents what it does *not* verify in the DoD doc — "honesty about gaps is load-bearing: it is what lets an auditor trust the rest" (SPD-C3). Recorded qadi limits that define the pattern: the traceability script "checks existence only — not that the file actually covers what its row claims" (check 6); the ID-scheme doc states the heading-anchor *fragment* is not verified (repeated as SPD-I3); step 24 "deliberately does **not** query the npm registry" — it keeps the version number honest "once that fact is true", while the publish fact "stays a human, occasionally-re-verified claim, dated in prose where it is stated" (ADR-QD-038); step 6's `tstyche` TypeScript pin is "a real, standing gap the ADR records rather than hides — a `.tst.ts` assertion passing is not the same claim `tsc -b` makes" (ADR-QD-037, re-verified 2026-09-19 in Rev 1.11); step 12 exists precisely because a claims doc without a gate said seven false things (CCR-QD-074/075). And the boundary over the whole catalog (SPD-NB-1): checkers "verify structure, registries, links, compilability, binding — not semantic correctness. Truth comes from proofs (kernel), tests, and inspection; checks only make drift unmergeable."

**Anti-scope rule for rollout (§11).** "A gate is added only when the artifact it protects exists (qadi added `check-api-surface` only after overview drifted twice). Aspirational gates are listed in the DoD doc as *planned* with their trigger, never scaffolded empty." A scaffolded, always-green gate is CCR-QD-075's failure mode wearing a halo.

## 4. Artifacts produced

| Artifact | Home | Content | Governed by |
|---|---|---|---|
| DoD doc (the gate table) | `spec/process/definitions-of-done.md` | Table 1 rows as executed; per-change checklist; each checker's stated limits; planned gates with triggers; standing-gap register (the format:check pattern) | SPD-C1..C3, SPD-C5; harness `../00-process-model/README.md` |
| Checker scripts + shared lib | `spec/scripts/`, `scripts/lib/` | One extraction/registry/regex library, many gates; PASS/FAIL/SKIP output; `--strict` | SPD-C4 |
| Test pyramid page | `docs/test-pyramid.md` | Tier → script → CI mapping (Table 3) + flake policy | SPD-B8, SPD-T7 |
| Gate logs | CI artifacts, fed to KPI | Doc-drift catches per month; doc-gate wall-clock share (gates > 10% of CI wall-clock ⇒ optimize or split) | SPD-K §12; `../10-cross-cutting/measurement.md` |
| CCR-EL register rows | `spec/README.md` Document History | Every gate addition/renumbering is one narrative row | SPD-C6; `../10-cross-cutting/change-control.md` |
| Evidence records | `evidence/` | Failing logs required by SPD-C1 #11 before a regression fix merges | `../10-cross-cutting/evidence-gxp.md` |

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Gate described but not executed — the table documents less than the chain runs | CCR-QD-075: step 17 ran untabled since CCR-QD-067; a reader "report[ed] a devtools-only score as the whole picture"; "the registry of gates turned out to be one of them" | SPD-C1 #7 `check-dod-table` meta-gate; SPD-C5 (append-only numbering, CCR on renumber) |
| Docs claim CI or type-checking that does not exist | CCR-QD-035: "Six documents claimed runnable examples were 'type-checked in CI' and there is no CI" | CI-is-the-gate (CCR-QD-036 shape) + SPD-C1 #4 compiled examples + SPD-P9 ("documentation examples that are not compiled are folklore") |
| Normative doc drifts from the code it describes, repeatedly | CCR-QD-034: overview drifted twice in one session (CCR-QD-025, then ten exports + a package); "nothing connected an export to its documentation, so the connection survived only as long as someone remembered it" | SPD-C1 #5 `check-api-surface`; §11 anti-scope (gate added *because* drift recurred) |
| Orphaned/unregistered documents accumulate | `verify-traceability.sh` header: "The predecessor specification allowed orphaned documents to accumulate" | SPD-C1 #1 registries, bidirectional disk↔registry |
| Links that resolve only on the author's machine | qadi check 5: `.scratch/` links "resolved perfectly on the author's machine while failing on every clone, so CI was red for five commits" | SPD-C1 #3: gitignored targets count as broken |
| House rule enforced by memory alone, budget rots | CCR-QD-039: two exceptions declared, four real | SPD-C1 #8: budgets fail in both directions (also `../00-process-model/README.md` obligation L5) |
| Evidence quoted but unreproducible | CCR-QD-026: five hand-run mutation passes "quoted into ADRs as prose, which nobody but their author could reproduce"; step 16 costs ~75s, "the price of the gate being real rather than described" | SPD-C1 #11 (contemporaneous failing log) + #12 (mutation in-gate); qadi non-gate honesty for what stays out |
| Shipped fail-open because no normative layer sat between ADR and code | CCR-QD-058/059: unannotated endpoint served; `PermissionRegistry`'s route unguarded by default; caught "only by a later manual read of the code against the ADR" | Same-change rule (L1 in `../00-process-model/README.md`) enforced via SPD-C1 #2 traceability (a behavior without REQ/scenario rows cannot merge) |
| Flaky green runs erode evidence value | hex-di flake policy rationale: "Flaky tests erode trust in CI and make it harder for agents to determine whether their changes broke something" | SPD-B8 (zero tolerance, retry budget, 48h/sprint quarantine, `main` always green) |
| Undocumented gap discovered by surprise | format:check failing 207/376 files, a state "nobody has decided about" | SPD-C2: standing gaps recorded with dated counts in the DoD doc; SPD-C3: checkers state their limits |
| Documented gate weaker than the real one (the "safe direction") | CCR-QD-026 on step 9: "still a defect in a normative document" | Same meta-gate as row 1 — table-vs-chain equality catches both directions |

## 6. Stage exit criteria

- No stage claims completion while `pnpm check` is red; the catalog above is the normative definition of what "green" means at each DP phase.
- **DP-0** exits with gates #1, #3, #4, #9 live (§11: "the four needing no toolchain"), the meta-gate #7 verifying table = chain, #8 and #10 as derived at Table 1, and `pnpm check` running all implemented gates in CI.
- **DP-1** adds #2 (full RTM) and #5. **DP-2** adds #6, #11, and per-package #12.
- A gate not yet implemented appears in the DoD doc as *planned* with its trigger (§11 anti-scope rule) — never as a stub that always passes.
- Stage exits in `../01-idea/` … `../06-docs-writing/` may add stage-local checklists, but the machine gate remains exactly this catalog composed into one command; a stage that needs a new gate opens a CCR-EL and extends both the chain and the table together (L6).
- Any citation of a gate as evidence ("CI checks this") is legitimate **only** for gates live in the chain at that DP phase — CCR-QD-035's six phantom-CI claims are the standing counterexample.

## 7. Evidence index

| Claim | Source path |
|---|---|
| SPD-C1 12-row checker inventory; ordering discipline note | `.reports/council/07-specs-docs-authoring.md` §6 |
| DP-0/1/2 gate introduction; anti-scope rule | `.reports/council/07-specs-docs-authoring.md` §11 |
| Single gate / CI = one command; standing-gap cost (format:check) | `.reports/council/07-specs-docs-authoring.md` §6 SPD-C2 |
| Flake policy adoption + ALCOA+ rationale | `.reports/council/07-specs-docs-authoring.md` §7 SPD-B8 |
| PRD numbering collision (two numbering systems, examples) | `.reports/council/07-specs-docs-authoring.md` §6 SPD-C8 |
| All 24 steps + gate names; placement rationale paragraphs; non-gates (`pnpm bench` ADR-QD-034; format:check 207/376, CCR-QD-121) | `../qadi/spec/process/definitions-of-done.md` (QADI-PROC-02 Rev 1.11) |
| CCR-QD-034 (api-surface, two drifts), CCR-QD-035 (six phantom-CI docs), CCR-QD-036 (CI workflow), CCR-QD-039 (SWITCH_BUDGET 2-vs-4), CCR-QD-058/059 (fail-opens), CCR-QD-075 (check-dod-table + check-devtools-claims), CCR-QD-026 (mutation step, 89.22%/1345 mutants, hand-run passes), CCR-QD-080/086/108 (per-package Stryker; renumber), CCR-QD-109 (publish status) | `../qadi/spec/README.md` Document history (register rows as read) |
| 8 traceability checks (registry↔disk, INV/ADR/URS/REQ→RTM, links incl. gitignored, test paths exist, CCR citations) | `../qadi/spec/scripts/verify-traceability.sh` (check headers 1–7 as read) |
| Six-tier pyramid, tier→script→CI table, `validate`/`validate:full` parity, flake policy + quarantine + diagnosis | `../hex-di/docs/guides/test-pyramid.md` |
| Verdict/report binding (BDD-D6), runner contract | `EL-COUNCIL-04-BDD` §5.1 (via artifact 07 §6 row 6) |
| Catalog's place in the loop (gate G3), loop-back obligations L1–L6 | `.harness/00-process-model/README.md` §2, §5 |
