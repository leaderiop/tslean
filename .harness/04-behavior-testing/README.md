# 04 — Behavior Testing (TDD & Behavioral Testing)

> **Document ID:** HARNESS-04 · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This stage owns how effect-lean *knows* a behavior works: spec-first TDD, the BDD loop with its two executor layers, the seven-tier verification pyramid, the property-based supplement, the mutation gate, and the flake/coverage honesty policies. It elaborates artifact 04 (EL-COUNCIL-04-BDD: decisions BDD-D1..D8, tags BDD-T1..T9, gates BDD-G1/G2, properties BDD-P1..P6, anti-patterns BDD-AP1..AP9) and artifact 07 §7–8 (SPD-B1..B8, SPD-F1..F5) into stage-level practice. It feeds [../10-cross-cutting/traceability.md](../10-cross-cutting/traceability.md) (scenario→requirement edges), [../10-cross-cutting/evidence-gxp.md](../10-cross-cutting/evidence-gxp.md) (EV records), [../10-cross-cutting/measurement.md](../10-cross-cutting/measurement.md) (flake/mutation KPIs), and [../20-appendices/checker-catalog.md](../20-appendices/checker-catalog.md).

| Input | Used for |
|---|---|
| `.reports/council/04-bdd-strategy.md` | Five-anchor binding, verdict vocabulary, 10 feature files, runner contract, PBT properties, anti-patterns |
| `.reports/council/07-specs-docs-authoring.md` §7–8 | Two executor layers, SharedWorld adoption, Gherkin style, determinism, flake policy, fixture discipline |
| `../qadi/spec/process/definitions-of-done.md` | 24-step merge gate, "What done excludes", coverage policy, per-package mutation history |
| `../qadi/features/**` (SharedWorld.ts, SharedWorldLive.ts, Bridge.ts, step files, vitest.config.ts) | The adopted use-case executor machinery |
| `../qadi/stryker.config.mjs`, `spec/decisions/025-mutation-testing.md`, CCR-QD-026/037 | Mutation gate shape and survivor-sweep discipline |
| `../hex-di/docs/guides/test-pyramid.md`, `testing-strategies.md` | Tier/CI mapping, flake policy, testing-package design |
| `../hex-di/libs/guard/testing/src/fixtures/subjects.ts`, `tooling/testing/src/index.ts` | Fixture archetypes, counter builders, testing-package surface |
| `@.agents/084-koen-claessen.md`, `@.agents/085-john-hughes.md`, `@.agents/086-julien-verlaguet.md`, `@.agents/089-michael-e-fagan.md` | PBT architecture and taxonomy, golden/triage economics, inspection measurement |

## 2. Practices

### TEST-P1: Define done as "a test would fail", never as "code exists"

**Grounding.** qadi's definitions-of-done states it verbatim: *"A requirement is not done because code exists that appears to satisfy it. It is done when a test would fail if the behaviour regressed."* (`.reports/council/07-specs-docs-authoring.md` §10 adopts this as the program's done-excludes rule). This is not pedantry — the named precedent is that qadi's predecessor shipped an evaluation-trace feature whose timestamps came from `Date.now()` (untestable by construction), an asynchronous relationship API nothing called, and qualification evidence asserting properties never tested. *Each looked done.*

**Mechanism.** No task in this stage closes on "implementation merged". Closure requires, in the same change: (a) at least one test at the lowest capable tier whose red state demonstrably encodes the behavior (write the failing assertion first where the harness allows), (b) the scenario or DoD test id cited from the requirement, (c) for `@verdict:PROVEN` claims, proof-gate acceptance (TEST-P3 tier 0). A behavior with no regression-catching test is `UNVERIFIED`, not `done` — it keeps its ID and waits.

**Precedent.** `../qadi/spec/process/definitions-of-done.md` §"What done excludes"; artifact 07 §10 checklist. Fagan's measurement discipline (`@.agents/089-michael-e-fagan.md`) supplies the paired rule: defects escaped to "looks done" state are counted, not shrugged at.

### TEST-P2: State the invariant before the implementation; prove before code where feasible

**Grounding.** BDD-D2 makes the three-amigos ritual the *producer of the formal spec*, not just the scenario: business owner states the invariant in money/business terms, developer walks the code path, FM engineer drafts `{P} op {Q}` — "a scenario is a Hoare triple in business clothing" (artifact 04 §1, after `@.agents/054-c-a-r-hoare.md` as cited there). Artifact 07 §5 (SPD-T3) extends the order to docs: state-space and invariant first, transitions second. The Gries-style discipline — derive the program from its invariant rather than patching a proof onto finished code — is the feasible-case end of the same order: where the Lean statement can be written before the Effect implementation, write it first.

**Mechanism.** Ritual order per BDD-D2 is fixed: Discover → Formulate → Automate → Verify. The scenario and the Lean statement are produced by the same three people in the same session — *formulation is not translation* (artifact 07 §10). Universal claims ("for every execution…") are written as every-execution claims from the start so they decompose into per-edge proof obligations (Floyd's flowgraph method, BDD-D2). A scenario drafted after the code exists is a review defect: it can only confirm what the code does, not constrain what it must do.

**Precedent.** `.reports/council/04-bdd-strategy.md` BDD-D2 table and §2 loop; BDD-F01's `Rule: the claim covers every execution, not just tested ones` (BDD-S03) is the canonical shape.

### TEST-P3: Run the seven-tier pyramid under one proof gate

**Grounding.** hex-di documents a six-tier pyramid with an explicit tier→script→CI mapping (`../hex-di/docs/guides/test-pyramid.md`); artifact 04 BDD-F10 adds the CI proof gate as the tier above all — a proven invariant is a protected CI asset, and any change dropping PROVEN→UNPROVEN fails the pipeline under mandatory policy (PRD §82). Verlaguet's triage economics (`@.agents/086-julien-verlaguet.md`) set the criticality tags that decide inspection depth per tier.

**Mechanism.** Seven tiers, one gate on top. Local commands are per-tier; CI runs the single `pnpm check` chain (TEST-P12 ordering; §3 below). E2E is scarce by design — qadi runs exactly one browser suite, and the DoD justifies it: happy-dom has no layout, so the one claim that needed a real engine got one, and nothing else did (`../qadi/spec/process/definitions-of-done.md` step 15).

| # | Tier | Tool | Local command | CI (inside the one gate) | Evidence produced | Precedent |
|---|---|---|---|---|---|---|
| 0 | **Proof gate** (above all tiers) | `effect-lean check` + `lean check` second opinion | `pnpm proof` | Blocking; exit 2 blocks merge under §82 mandatory policy | `EV:gate-log`, `EV:invariant-report` | artifact 04 BDD-F10 (BDD-S33..S36); PRD §82 |
| 1 | Unit | Vitest | `pnpm test` | Early in chain, before slow tiers | test log; coverage rows | hex-di pyramid tier 1 |
| 2 | Integration | Vitest (`tests/integration/` per package) | `pnpm test` (same run) | With unit | test log; coverage rows | hex-di pyramid tier 2 |
| 3 | Type-level | tstyche over `*.test-d.ts` | `pnpm test:types` | After lint family, before runtime suites (<2 s) | type-test log | qadi DoD step 6 (`tstyche`, `*.tst.ts`); hex-di tier 3 (`.test-d.ts` + `expectTypeOf`) |
| 4 | BDD acceptance | `@effect-cucumber/gherkin` + `@effect-cucumber/vitest` (use-case layer); `tools/bdd/run.sh` (toolchain layer) | `pnpm --filter @effect-lean/features test`; `bash tools/bdd/run.sh` | After unit suites | `EV:differential-log`, `EV:golden-diff`, `EV:diagnostic-log` per oracle | qadi features/ stack (artifact 07 Appendix A: `@effect-cucumber ^0.10.1`); artifact 04 §5.1 |
| 5 | Property-based | PBT runner, fixed seeds; Effect Schema arbitraries allowed | `pnpm test:properties` | With unit suites (seeded → deterministic) | failing-seed log → shrunk fixture | artifact 04 BDD-D7; `@.agents/084`/`@.agents/085` |
| 6 | Mutation | Stryker, per-package configs, `break: 80` | `stryker run stryker.<pkg>.mjs` | Late in chain (slow); PR-gated | `reports/mutation/mutation.json`, survivor sweep records | qadi DoD steps 16–21; hex-di tier 4 |
| 7 | E2E | Playwright against a running pilot app | `pnpm test:e2e` | Only where a browser-engine claim exists; else a recorded standing gap | E2E evidence paths (SPD-T6 verification doc) | qadi DoD step 15; hex-di tier 6 |

**Tier → defect-class mapping** (what each tier exists to catch, and what it must hand off):

| Tier | Catches | Hands off to |
|---|---|---|
| Unit | Pure-logic regressions, boundary values in one function | Wiring and type drift → tiers 2–3 |
| Integration | Service composition, layer wiring, wrong port substitution | Business meaning → tier 4 |
| Type-level | API-contract regressions: generic inference, branded types, conditional-type logic (hex-di tier 3 list) | Everything runtime → tiers below |
| BDD acceptance | Business-rule regressions against five-anchor scenarios; traceability rot — a scenario that stops matching the tool fails the build like a regression (BDD-D1) | Universal claims → tier 0 |
| Property-based | Unspecified edge inputs; round-trip/metamorphic/invariant violations across extractor and IR that no example anticipated (Claessen/Hughes) | Confirmed bugs → fixtures + tier 4 re-run |
| Mutation | Assertion-quality defects: tests that execute code but assert nothing meaningful — qadi's gate exists because *"coverage says which lines executed, not which assertions mean anything"* (CCR-QD-026) | Semantic truth → tier 0 |
| E2E | Engine/real-browser claims no other tier can reach (layout, real navigation) | — |
| Proof gate | Universal claims: *all* execution paths, not tested instances (BDD-S03 class); PROVEN→UNPROVEN regressions | Counterexamples re-enter the ritual as business questions (BDD-D2) |

### TEST-P4: Bind every scenario with five anchors and one fixed verdict vocabulary

**Grounding.** BDD-D4 defines the five-anchor binding (use case `@UC-X`, command `@cmd:verb`, expected artifact/verdict, `[KPI-xx]` hook, `@EV:type` evidence); BDD-T1..T9 fix the tag syntax; BDD-D6 fixes the verdict vocabulary once — `VERIFIABLE`, `PARTIALLY-VERIFIABLE`, `REQUIRES-CONTRACT`, `UNSUPPORTED`, `PROVEN`, `UNPROVEN` (hyphenated so tag and prose forms coincide). The runner never re-derives verdicts: it reads `report.json` top-level `status`/`gate` and requires `status` to equal the scenario's `@verdict:` tag.

**Mechanism.** Tags are machine-greppable and linter-checked (binding completeness is a `check-traceability` input, artifact 07 SPD-C1 #2). A scenario missing any anchor fails BDD-G1 inspection and cannot be automated. Unbound behavior is `@phase:future` and excluded from all gates (AP7) — a gate that can lie is worse than no gate.

Condensed tag dictionary (full table: artifact 04 §3, BDD-T1..T9):

| Tag | Binds to | Vocabulary / example |
|---|---|---|
| `@BDD-Snn` | scenario identity — the traceability key across all artifacts | `BDD-S01`…`BDD-S36` |
| `@UC-X` (feature) | PRD use case §11–§16; toolchain files cite requirement sections | `UC-A`…`UC-F`, `UC-TOOL` (F07–F10) |
| `@phase:pilot\|mvp\|future` | GAMP-style validation stage; `future` = outside all gates | `@phase:pilot` |
| `@criticality:high\|medium\|low` | risk class; sets inspection depth (triage, `@.agents/086-julien-verlaguet.md`) | `@criticality:high` |
| `@cmd:verb` | CLI command under test; `check` = full pipeline (extract→IR→gen→build→proofs) | `init`, `extract`, `check`, `report`, `prove`, `contract` |
| `@verdict:V` | expected Lean artifact verdict | the six BDD-D6 tokens |
| `@oracle:class` | how the Then is checked | `proof` (§43), `differential` (§46), `golden` (§47), `report` (§80), `diagnostic` (§48), `gate` (§82) |
| `[KPI-xx]` in description | KPI placeholder resolved at integration | `[KPI-xx]` until resolved |
| `@EV:type` + `[GXP-xx]` | GxP evidence category | `EV:invariant-report`, `EV:gate-log`, `EV:golden-diff`, `EV:differential-log`, `EV:diagnostic-log`, `EV:verification-report`, `EV:inspection-record` |

**Precedent.** `.reports/council/04-bdd-strategy.md` §3 tables (BDD-T1..T9, evidence-type table); artifact 07 SPD-B4 (in-file `@REQ-EL-nnn` tags cross-checked against the RTM; unmapped tags fail the gate).

### TEST-P5: Author Gherkin by convention — `Rule:`, `Outline`/`Examples`, business purity, banned anti-patterns

**Grounding.** Artifact 04 §3 + BDD-AP1..AP9; artifact 07 SPD-B5 (which also records OP-4: qadi's plain `Scenario:` style is *not* adopted — artifact 04's `Rule:`/`Scenario Outline` conventions govern).

**Mechanism.**
- First line of each file: stable ID + PRD anchors as a comment; feature-level tags `@<capability> @REQ-EL-nnn`.
- One `Rule:` per business rule; scenario titles read as business statements ("a duplicate submission returns the original receipt"); one business outcome per scenario (BDD-G1 checklist).
- Data-driven behavior uses `Scenario Outline` + `Examples` covering happy, negative, and boundary rows — checked per feature file, never sibling scenarios differing only by data (AP6).
- Business-language purity: no Lean identifiers in use-case scenarios; the model-projection scenarios (S03–S05, S07, S09, S12, S16, S19) are whitelisted because they assert the Lean obligation namespace by design (BDD-D3).
- Banned outright (BDD-AP1..AP9): proving the verifier via scenarios (AP1); asserting generated artifact text in use-case steps (AP2 — that belongs to goldens, BDD-F07/F08); tautological `Then the command exits 0` (AP3); fuzz/randomized content as scenarios (AP4 — PBT's job); performance assertions inside scenarios (AP5 — KPI dashboards); unbound aspirational scenarios (AP7); logic in step definitions / a Turing-complete runner (AP8); concurrency scenarios before sequential semantics stabilize (AP9).
- No scenario is automated until its Fagan inspection (BDD-G1) is recorded as `EV:inspection-record`, with defects logged at major/minor severity and *measured* (SPD-G2; `@.agents/089-michael-e-fagan.md`).
- Exemplar — BDD-F02's invalid-transfer rule shows the shape in full (quoted from artifact 04 §4): anchors on the scenario, one outcome, `Examples:` carrying the negative and boundary rows (`0`, `-5`, insufficient funds) that a happy-path-only file would miss:

```gherkin
Rule: invalid transfers are rejected without state changes
  @BDD-S08 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
  Scenario Outline: Transfers violating preconditions fail with typed errors
    Given account "alice" has balance <balance>
    When a transfer of <amount> from "alice" is attempted
    Then the transfer fails with error <error>
    And the balance of "alice" is still <balance>
    Examples:
      | balance | amount | error             |
      | 100     | 0      | InvalidAmount     |
      | 100     | -5     | InvalidAmount     |
      | 20      | 50     | InsufficientFunds |
```

**Precedent.** `.reports/council/04-bdd-strategy.md` §3, §7; BDD-F01..F10 files mirror the conventions (BDD-D8 byte-for-byte rule).

### TEST-P6: Execute use-case scenarios on Effect-cucumber with a fresh SharedWorld per scenario

**Grounding.** Artifact 07 SPD-B1/B2/B3 adopt qadi's exact stack for the six business features (F01–F06): `@effect-cucumber/gherkin` + `@effect-cucumber/vitest` on vitest, Effect-native generator step bodies. (This is the bounded BDD-D5 amendment, ratified as OP-1 in CCR-EL-001: determinism, exit codes, and the fixed step map for F07–F10 are unchanged.)

**Mechanism** (all names kept from `../qadi/features/step-definitions/`):
- **SharedWorld.ts**: one flat readonly `WorldState` record in a single `Ref`, exposed as `Context.Service<World>` (`"features/World"`); helpers `readState / patch / resetWorld`. **"Unwired" is distinct from "empty"**: qadi's `WorldState.relationships` defaults to a wired-but-empty store while `undefined` means the port is unwired — "the two produce different denials". A missing service in a pilot app is a *named, different outcome*, never silently an empty one.
- **SharedWorldLive.ts**: `WorldLive = Layer.effect(World, Ref.make(initialWorldState))` — a fresh Layer per scenario. This is what makes `fileParallelism: false, isolate: false` safe: no state survives between scenarios regardless of module identity, and disabling vitest's per-file module registry cut qadi's suite wall time **~8 s → ~1.1 s** (import phase 5.6 s → 0.8 s, 2989/2989 tests identical across 5 shuffled runs — `../qadi/features/vitest.config.ts`). The one file mutating real global state unregisters itself in `AfterAllScenarios` *because* `isolate: false` lets it persist.
- **Step files split domain × keyword** (`PaymentGivenSteps.ts`, `TransferWhenSteps.ts`, `AuthorizationThenSteps.ts`, …); a feature's runner registers only the modules it uses:
  ```typescript
  describeFeature(feature, WorldLive, ({ use }) => {
    use(subjectGivenSteps); use(transferWhenSteps); use(accessThenSteps);
  });
  ```
- **Cucumber expressions** for parameters (`"they request a transfer of {string}"`); steps contain no branching beyond world mutation and assertion (preserves AP8).
- **Assertions** use `node:assert/strict` with a contextual renderer: qadi's `Then("access is denied")` asserts `assert.equal(s.outcome.denied, true, `expected denial, got ${describeOutcome(s)}`)` — a failed Then prints the whole decision, never `false ≠ true`.

**Precedent.** `../qadi/features/step-definitions/SharedWorld.ts` (WorldState, `initialWorldState`, `describeOutcome`), `SharedWorldLive.ts`, `AccessThenSteps.ts`, `../qadi/features/features/permissions/permissions.steps.test.ts`, `../qadi/features/vitest.config.ts`; `.reports/council/07-specs-docs-authoring.md` SPD-B3.

### TEST-P7: Assert invariants as scenarios through a Bridge, not ad-hoc probes

**Grounding.** qadi's `Bridge.ts` holds the world's behaviors: run workflows under test layers, record outcomes into the Ref, and — the load-bearing part — **assert invariants as scenarios**. Its `agreesWith` runs two interpreters (compiled predicate filter and policy evaluator) over the same rows and compares them inside every scenario: INV-QD-018 *as a scenario*, not as prose. Artifact 07 SPD-B3 binds our equivalent: the bridge asserts the §46 differential agreement whenever both sides are available in a use-case scenario.

**Mechanism.** Scenario When-steps call bridge methods (`run`, `runGuarded`, `runSubjectSet`, `compile`, `agreesWith`, `roundTrip`); Then-steps assert only on recorded world state. An invariant that two implementations must agree on is exercised *per scenario*, so a drift is caught by the very next business scenario instead of by a dedicated differential suite nobody runs.

**Precedent.** `../qadi/features/step-definitions/Bridge.ts` (`agreesWith` compares interpreters; `unreachableHistory` stub kept out of the world); `.reports/council/07-specs-docs-authoring.md` SPD-B3.

### TEST-P8: Execute toolchain scenarios with the deterministic step-map runner; exit codes are the only truth

**Grounding.** BDD-D5 (unchanged for F07–F10 per SPD-B2): the runner consumes a fixed per-scenario tag→command binding table; no free-text step parsing. An ID without an entry — or an entry reaching outside the anchor vocabulary — is an inspection defect. Artifact 07 SPD-B1 assigns this layer to toolchain features (F07–F10: extraction subset, determinism, diagnostics, CI proof gate) where scenarios assert CLI exits, goldens, and report fields.

**Mechanism.** `tools/bdd/run.sh` primitives: `begin` (one log per scenario ID, combined stdout+stderr, no `.diag` files), `extract`/`check`/`proof`/`verdict`/`golden`/`diag`/`gate_blocks`/`expect_exit`. Exit codes per artifact 04 §5.1: `0` pass (proof gate green), `1` extraction/spec/diagnostic failure, `2` proof-gate failure (mandatory policy), `3` toolchain mismatch, `4` contract/config error. An independent `lean check gen/<Module>.lean` second-guesses `@oracle:proof` scenarios. Determinism rules: pinned fixtures, pinned toolchain, fixed seeds, no clock, no network. `check-verdicts` (SPD-C1 #6) enforces BDD-D6: `report.json` `status`/`gate` must equal the scenario's `@verdict:`/gate anchor.

**Precedent.** `.reports/council/04-bdd-strategy.md` §5.1 runner excerpt and step-text mapping table; exit-code classes from artifact 03 §3 as cited there.

### TEST-P9: Treat fixtures as evidence — frozen, deterministic, named for content, born by promotion only

**Grounding.** Artifact 07 SPD-F1..F5. hex-di's fixture discipline is the mechanical model: frozen archetype exports (`adminSubject`/`readerSubject`/`anonymousSubject` in `../hex-di/libs/guard/testing/src/fixtures/subjects.ts` are `Object.freeze`d with **fixed** `authenticatedAt: "2026-01-01T00:00:00.000Z"`), and counter builders with explicit `resetSubjectCounter()` for `beforeEach` determinism. qadi's done-excludes names the counter-case: the predecessor's trace timestamps came from `Date.now()`, so no test could ever assert trace contents.

**Mechanism.**
- Layout per SPD-F1: `fixtures/apps/` (pinned pilot sources), `fixtures/golden/` (recorded IR/Lean diff targets), `fixtures/negative/` (refusal corpus: `promise-race.ts`, `dyn-lookup.ts`, `mutation.ts`, …), `fixtures/worlds/` (SharedWorld builders, frozen state archetypes), `fixtures/provenance/` (a provenance file for each fixture: fixture → owning scenario/REQ/component section, verified both directions).
- Determinism is a rule, not a habit: fixed clock and deterministic ID counter in the world — **never `Date.now()`** (SPD-B7). Note the wrinkle in the adopted model itself: hex-di's frozen archetypes pin timestamps, but `createTestSubject`'s default is still `new Date().toISOString()` (`subjects.ts` line 80). Our builders do not get that loophole: default `authenticatedAt` is a fixed constant; only an explicit override may vary it.
- Deep-frozen exports where shared; builders return fresh frozen state compositionally (`givenAccount("alice", { balance: 100 })`), so `Examples:` rows stay data-only and scripting lives in reviewed builder code (SPD-F3, preserving AP8).
- Named for *content*, not test (`payment_reordered.ts`, not `test3.ts`) — names appear in diagnostics and evidence logs.
- **Only two births**: planned with its scenario (listed in `fixtures/provenance/` in the same change), or promoted from a shrunk PBT failure (SPD-F4; TEST-P10). A golden changes only via `pnpm fixtures:update <name>` which prints the diff for the PR description; a golden diff inside an unrelated change is a review defect (SPD-F5).

**Precedent.** `../hex-di/libs/guard/testing/src/fixtures/subjects.ts`; `../hex-di/tooling/testing/src/index.ts` (dedicated `@hex-di/testing` package surface: builders, partial mocks that throw on unstubbed, graph snapshots); `../qadi/spec/process/definitions-of-done.md` §"What done excludes"; artifact 07 §8.

### TEST-P10: Keep PBT a supplement with a taxonomy, fixed seeds, and shrink-to-fixture promotion

**Grounding.** BDD-D7 scopes the property-based supplement to the toolchain (extractor, IR, generator, diagnostics), owned by FM engineers; business invariants stay in Gherkin and randomized content never becomes a scenario (AP4). The property taxonomy is Hughes' (`@.agents/085-john-hughes.md`, *How to Specify It!*): round-trip, invariant, metamorphic, oracle; the generator/property/shrink architecture is Claessen's (`@.agents/084-koen-claessen.md`, QuickCheck 2000).

**Mechanism.** Properties BDD-P1..P6, each with generator, oracle, and shrink column (artifact 04 §5.2): P1 IR serialize→parse round trip; P2 generated identifiers stable; P3 equivalent TS lowers to equivalent IR (metamorphic); P4 supported constructs never emit malformed Lean; P5 Effect execution equals Lean model result (§46 oracle); P6 every diagnostic carries file/line/reason. Fixed seed and iteration count per CI run — a seeded run is deterministic evidence, an unseeded one is neither reproducible nor evidence. **Shrinking is the exit path**: a failure shrinks to a minimal reproducer, which is *promoted* — named negative fixture plus a `BDD-S` scenario — never answered by loosening the property (SPD-B6/SPD-F4; the only path a PBT finding takes back into BDD). State-machine PBT of the fiber runtime is deferred with the §15 concurrency semantics (AP9).

**Precedent.** `.reports/council/04-bdd-strategy.md` §5.2 table; `@.agents/084-koen-claessen.md`, `@.agents/085-john-hughes.md`; artifact 07 SPD-B6.

### TEST-P11: Gate on mutation score, and read every survivor — never keep an ignore list

**Grounding.** qadi's ADR-QD-025: *"Mutation testing is a merge gate, and its evidence must be reproducible by someone else"* — it replaced five hand-run passes quoted into ADRs as prose, "evidence nobody but its author could reproduce". The first enforced run scored **89.22% over 1345 mutants** (141 survived, 5 timed out — CCR-QD-026). qadi grew one config per package (steps 16–21), each added only when a surviving mutant in that package would be *wrong, not slow* (predicate compilers, audit trail, and finally `@qadi/http` — the package with a *shipped fail-open defect on record*, caught only by a later manual read of code against the ADR). `break: 80` is what makes it a gate rather than a report (`thresholds: { high: 90, low: 80, break: 80 }`).

**Mechanism.**
- Per-package `stryker.<pkg>.mjs` configs (the `vitest.dir` pin means a mutant in another package would have no covering test and fail the gate for irrelevant reasons); barrels excluded (`!…/src/index.ts` — a mutant there is a build error, not a survivor). Floor `break: 80` per package; component specs may raise it (SPD-C7).
- **Survivors are findings, not noise**: qadi's config keeps *no ignore list* — "a survivor that cannot be killed is a finding to record, not a number to suppress; if one becomes necessary it belongs in an ADR first." The sweep discipline is CCR-QD-037: all 157 survivors **read and classified** — 62 were `StringLiteral` (diagnostic `reason` wording, where surviving is *correct*, since no security property depends on a sentence); 52 affected logic, and of those exactly **one was a real gap** (`fieldMatch` used `isObject(value) && …` where every test passed a non-object, so `&&` and `||` agreed by accident — `"hello"` has a real `length`). Read and classify; escalate to an ADR; never batch-ignore.
- Mutation-infrastructure changes are gate changes: qadi's score once collapsed to **~18% with no code change of our own** — a Vitest/Stryker `testNamePattern` mismatch (upstream issue, fixed by a pinned `pnpm patch` recorded as ADR-QD-074). Pin, patch, and record; a gate that silently stops measuring is worse than a red one.

**Precedent.** `../qadi/stryker.config.mjs` (thresholds, no-ignore-list comment, vitest.dir rationale, tsconfig workaround); `../qadi/spec/decisions/025-mutation-testing.md`; `../qadi/spec/README.md` CCR-QD-026/037; `../qadi/spec/roadmap.md` §"The survivors have now been read"; `../qadi/spec/process/definitions-of-done.md` steps 16–21.

### TEST-P12: Enforce zero flake below E2E, with a quarantine protocol and fake time

**Grounding.** hex-di's flake policy, adopted verbatim in intent by SPD-B7/B8: *"no tolerance for flaky unit/integration tests — a test that passes inconsistently must be fixed immediately, not retried"*; E2E retry budget 2; the `pnpm test` job must always run green on `main`. The recorded rationale is compliance, not DX: flake erodes the evidence value of every green run, which under ALCOA+ (accurate, contemporaneous) is a process property.

**Mechanism.**
- Quarantine: issue tagged `flaky-test` with failure frequency → if not fixed within **48 hours**, `.skip` referencing the issue → resolved within **one sprint**; quarantined tests never accumulate silently.
- Timing-sensitive tests use `vi.useFakeTimers()`, never real delays; order-dependent tests get proper `beforeEach`/`afterEach` cleanup (hex-di "Diagnosing Flakes").
- Scenario-level determinism (SPD-B7): fake clock and deterministic ID counter live *in the world* (TEST-P9); no network; fixtures pinned; seeds fixed (TEST-P10). CI timing (PRD §50 intent, AP5) is watched on KPI dashboards, never asserted inside a scenario.

**Precedent.** `../hex-di/docs/guides/test-pyramid.md` §"Flake Policy" (zero tolerance, retry budget 2, `--concurrency 2` for mutation runners, 48 h/sprint quarantine steps, fake-timer guidance); `.reports/council/07-specs-docs-authoring.md` SPD-B7/B8.

### TEST-P13: Hold coverage thresholds that fail the run — and interrogate uncovered branches

**Grounding.** qadi's coverage policy: thresholds are configured in `vitest.config.ts` and **fail the run**, rather than being reported for someone to notice — core held at 95% because it is pure logic with no untestable branches, workspace at 90%. And the honesty half: *"Where coverage highlights an uncovered branch, the first question is whether the branch should exist — twice during initial implementation the answer was no, and the code was simplified rather than tested."* Chasing the last percent by testing trivia is discouraged by policy.

**Mechanism.** Thresholds in the workspace vitest config; a red threshold is a red build, never a dashboard note. An uncovered branch triggers a three-way decision, recorded in the PR: (a) cover it with a real regression test (TEST-P1), (b) delete the branch if it should not exist (the twice-taken qadi path), (c) justify and record exclusion as a budgeted, dated exception (the `SWITCH_BUDGET` pattern of artifact 07 SPD-C1 #8 — failing in both directions). The toolchain counterpart is mutation testing (TEST-P11): coverage says lines executed; mutation says the assertions mean anything.

**Precedent.** `../qadi/spec/process/definitions-of-done.md` §"Coverage policy"; qadi per-change checklist ("Coverage thresholds still met (95% core, 90% workspace)"); artifact 07 SPD-C1 #8/#12.

## 3. Machine enforcement

One gate. `pnpm check` is the definition of done; CI runs it and nothing else (qadi CCR-QD-036: a workflow enumerating its own steps would be a second definition of done and would drift from the DoD table exactly as `spec/overview.md` drifted from the exports — twice). Ordering follows qadi's placement rule: milliseconds-cheap checks fail before anything expensive starts.

| Order | Gate | Tier(s) | Enforced by |
|---|---|---|---|
| 1 | `tsc -b` sources + tests compile | — | compiler |
| 2 | Lint + house-style checks | — | linter, `check-house-style` |
| 3 | Doc/registry gates: `check-traceability` (incl. five-anchor binding completeness, `@REQ-EL` ↔ RTM), `check-links`, `check-doc-examples` | — | artifact 07 SPD-C1 #1–4 |
| 4 | `tstyche` over `*.test-d.ts` | 3 | type-level runner |
| 5 | `vitest run --coverage` (unit + integration + PBT, thresholds **fail the run**) | 1, 2, 5 | vitest config |
| 6 | `pnpm --filter @effect-lean/features test` (use-case BDD) | 4 | vitest + `@effect-cucumber/vitest` |
| 7 | `bash tools/bdd/run.sh` (toolchain BDD; exit codes per TEST-P8) | 4 | step-map runner |
| 8 | `check-verdicts` + `check-regression-evidence` (claimed regression scenario has its committed failing log before the fix merges) | 0, 4 | artifact 07 SPD-C1 #6, #11 |
| 9 | `stryker run stryker.<pkg>.mjs` per package, `break: 80` | 6 | Stryker configs |
| 10 | E2E where a browser-engine claim exists; otherwise a dated standing gap recorded in the DoD doc (qadi's honesty pattern for the 207-of-376 `format:check` failures) | 7 | Playwright |
| 11 | `effect-lean check` proof gate; `lean check` second opinion; exit 2 blocks merge | 0 | artifact 04 BDD-F10 |

Additional enforcement surfaces:

- **Append-only gate numbering** (SPD-C5): qadi paid CCR-QD-108 when a sixth Stryker config landed *inside* the `mutation` alias and renumbered two website gates — every citation had to move, and `check-dod-table.mjs` verifies the renumbering rather than trusting it was done by hand. New gates append; insertion is a change-control event.
- **The DoD table is checked against reality** (`check-dod-table` pattern): qadi twice had a documented gate *weaker* than the real one (`check-doc-examples` running untabled, CCR-QD-026; devtools mutation running untabled since CCR-QD-067, tabled only in CCR-QD-075) — the meta-gate makes the table un-lying.
- **Binding linter** (BDD-G1 automated portion): every scenario carries all five anchors; `@verdict:` matches report `status` at run time (BDD-D6 via `check-verdicts`).
- **Deliberately not enforced** (SPD-C3 honesty): doc gates verify structure and binding, not semantic truth — soundness is the kernel's job (BDD-D1, SPD-NB-3); scenarios are a traceability and review spine, never a soundness argument.

## 4. Artifacts produced

| Artifact | Path | Consumed by |
|---|---|---|
| Feature files + step definitions | `features/**/*.feature`, `features/step-definitions/{SharedWorld,SharedWorldLive,Bridge,*Steps}.ts` | tier-4 gates; `check-traceability` (tags) |
| Step-map runner + per-scenario logs | `tools/bdd/run.sh`, `.reports/bdd/out/<scenario>.log` | `check-verdicts`; evidence pack |
| Scenario logs and reports | `out/report.json` (`status`, `gate`) | BDD-D6 checks; `EV:verification-report` |
| Fixtures + provenance table | `fixtures/{apps,golden,negative,worlds}/`, `fixtures/provenance/` | BDD-F07..F09; `check-traceability` (both directions) |
| Golden updates | `pnpm fixtures:update <name>` diffs in PR descriptions | review; `EV:golden-diff` |
| PBT suites + promoted fixtures | `pnpm test:properties` logs; shrunk reproducers → `fixtures/negative/` + `BDD-S` scenario | TEST-P10 promotion path |
| Mutation reports + survivor sweeps | `reports/mutation/{index.html,mutation.json}`, per-package `stryker.<pkg>.mjs` | ADRs for surviving-but-correct mutants |
| Inspection records | `inspections/*.yaml` (BDD-G1 defect logs) | GXP-FI gates; KPI feed |
| Evidence records | `EV:invariant-report`, `EV:gate-log`, `EV:golden-diff`, `EV:differential-log`, `EV:diagnostic-log`, `EV:inspection-record` | `evidence/` register; [../10-cross-cutting/evidence-gxp.md](../10-cross-cutting/evidence-gxp.md) |
| Quarantine records | `flaky-test` issues + `.skip` references | [../10-cross-cutting/measurement.md](../10-cross-cutting/measurement.md) |
| Standing-gap records | DoD doc entries with dated counts (e.g. unbuilt E2E) | DoD doc; [../20-appendices/checker-catalog.md](../20-appendices/checker-catalog.md) |

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Code "looks done" but no test could fail if it regressed | qadi predecessor shipped `Date.now()`-timestamped traces (untestable), an async relationship API nothing called, and qualification evidence asserting untested properties (`../qadi/spec/process/definitions-of-done.md` §"What done excludes") | TEST-P1 (done = failing test exists), TEST-P9 (deterministic clock/IDs by rule) |
| Gate described but not executed — and quoted as evidence | qadi CCR-QD-075: devtools mutation ran since CCR-QD-067 but was tabled only in 075; "a gate that is described but not executed is worse than no gate, because it is quoted as evidence"; misled an external reader into reporting a devtools-only score as the whole picture | §3 single gate + `check-dod-table` meta-gate; TEST-P4/TEST-P8 |
| Docs claim verification that does not exist | qadi CCR-QD-035: **six documents** claimed runnable examples were "type-checked in CI" — there was no CI | §3 CI-runs-`pnpm check`-and-nothing-else; standing-gap recording |
| Coverage numbers mistaken for assertion quality | qadi ADR-QD-025/CCR-QD-026: five hand-run mutation passes quoted into ADRs as prose, irreproducible by anyone else | TEST-P11 (reproducible mutation gate, `break: 80`) |
| Survivors suppressed wholesale instead of read | qadi CCR-QD-037: 157 survivors read — 62 `StringLiteral` where surviving is *correct*, 52 logic, 1 real gap (`fieldMatch` `&&`/`||` accident) | TEST-P11 (no ignore list; classify, escalate to ADR) |
| Mutation gate silently stops measuring | qadi score collapsed to ~18% with no code change — Stryker/Vitest `testNamePattern` bug, fixed by pinned patch (ADR-QD-074) | TEST-P11 (pin/patch/record infra changes as gate changes) |
| Flaky tests erode trust in every green run | hex-di flake policy rationale; qadi's order-dependent devtools-screens singletons noted in `vitest.config.ts` | TEST-P12 (zero tolerance, 48 h quarantine, fake timers) |
| Uncovered branch papered over with trivia tests | qadi coverage policy: twice the answer was "the branch should not exist" and the code was simplified instead | TEST-P13 (thresholds fail the run; interrogate, don't pad) |
| Invariant violated in shipped code for revisions because nothing sat between ADR prose and code | qadi `@qadi/http` fail-open endpoint, silently allowed for three revisions, caught only by a manual read (DoD step 21) → `stryker.http.mjs` gate | TEST-P3 tier 6 (per-package mutation where a survivor means *wrong*, not slow) |
| PBT failure disposed by loosening the property | artifact 07 SPD-B6/SPD-F4 promotion rule (grounded in BDD-D7; the only path back into BDD is a shrunk fixture + scenario) | TEST-P10 (shrink-to-fixture promotion) |
| Fixture nondeterminism smuggled in through a builder default | hex-di `subjects.ts`: frozen archetypes pin `authenticatedAt`, but `createTestSubject` still defaults `new Date().toISOString()` | TEST-P9 (fixed-clock defaults mandatory; determinism as rule, not habit) |

## 6. Stage exit criteria

- [ ] Every automated scenario carries all five anchors (BDD-D4) and a `@verdict:` that `check-verdicts` can reconcile with `report.json` (BDD-D6).
- [ ] Every feature file passed BDD-G1 inspection; inspection records exist with severity-classified defects (SPD-G2).
- [ ] Use-case features execute on `@effect-cucumber/vitest` with `WorldLive` fresh per scenario; toolchain features execute via `tools/bdd/run.sh` with exit codes as the only truth.
- [ ] The 7-tier pyramid is wired into the single `pnpm check` chain in fast-before-slow order; CI runs that and nothing else.
- [ ] Every package with a mutation config holds `break: 80`; the current survivor list has been read and classified, and each surviving-but-correct class is recorded in an ADR.
- [ ] PBT runs with fixed seeds and iteration counts; every shrunk failure to date is either a promoted fixture+scenario or a recorded open finding.
- [ ] Zero flaky tests below E2E on `main`; any quarantine has an issue, a `.skip` reference, and a sprint-bounded resolution.
- [ ] Coverage thresholds fail the run; every currently-uncovered branch has a cover/delete/justify decision recorded.
- [ ] `fixtures/provenance/` complete and verified both directions; no fixture uses wall-clock time or unreset counters.
- [ ] "Done" for this stage's own requirements means TEST-P1's definition: each practice above is falsifiable by a check that would fail if the practice regressed.

## 7. Evidence index

| Claim | Source (read 2026-09-22) |
|---|---|
| "Done when a test would fail"; `Date.now()` traces, uncalled API, untested evidence | `../qadi/spec/process/definitions-of-done.md` §"What done excludes" |
| 24-step merge gate; steps 15–21 narrative (browser, per-package Stryker, http fail-open); coverage policy; append-only numbering cost | `../qadi/spec/process/definitions-of-done.md` |
| WorldState in one `Ref`; unwired ≠ empty; `describeOutcome`; `initialWorldState` | `../qadi/features/step-definitions/SharedWorld.ts` |
| `WorldLive = Layer.effect(World, Ref.make(initialWorldState))` | `../qadi/features/step-definitions/SharedWorldLive.ts` |
| `agreesWith` two-interpreter comparison; bridge methods | `../qadi/features/step-definitions/Bridge.ts` |
| `node:assert/strict` + contextual renderer in Then steps; cucumber expressions | `../qadi/features/step-definitions/AccessThenSteps.ts` |
| `describeFeature`/`loadFeature`/`use` registration of only used step modules | `../qadi/features/features/permissions/permissions.steps.test.ts` |
| `fileParallelism: false`, `isolate: false` measured ~8 s → ~1.1 s (2989/2989, 5 runs); threads pool; singleton caveat | `../qadi/features/vitest.config.ts` |
| `break: 80` (`thresholds: { high: 90, low: 80, break: 80 }`); no ignore list; `vitest.dir` per-package reason; ~18% collapse + patch (ADR-QD-074) | `../qadi/stryker.config.mjs` |
| "Mutation testing is a merge gate, and its evidence must be reproducible by someone else" | `../qadi/spec/decisions/025-mutation-testing.md` (title) |
| First enforced run 89.22% / 1345 mutants, 141 survived, 5 timeouts (CCR-QD-026); survivor sweep 62 `StringLiteral`, `fieldMatch` gap (CCR-QD-037) | `../qadi/spec/README.md` Document history; `../qadi/spec/roadmap.md` §"The survivors have now been read" |
| Six tiers + tier→script→CI mapping; flake policy (zero tolerance, retry 2, 48 h quarantine, fake timers, `--concurrency 2`) | `../hex-di/docs/guides/test-pyramid.md` |
| `createAdapterTest`, `TestGraphBuilder`, `createMockAdapter` (throws on unstubbed), `assertGraphComplete`, `serializeGraph` | `../hex-di/docs/guides/testing-strategies.md`; `../hex-di/tooling/testing/src/index.ts` |
| Frozen archetypes with fixed `authenticatedAt`; `resetSubjectCounter`; `createTestSubject` `new Date()` default wrinkle | `../hex-di/libs/guard/testing/src/fixtures/subjects.ts` (lines 7–38, 40–81) |
| BDD-D1..D8, BDD-T1..T9, BDD-G1/G2, BDD-AP1..AP9, BDD-P1..P6, BDD-F01..F10, §5.1 runner + exit codes, §6 traceability rows | `.reports/council/04-bdd-strategy.md` |
| SPD-B1..B8 (executor layers, SharedWorld, Gherkin style, determinism, flake), SPD-F1..F5 (fixtures), SPD-C1..C8 (gates), OP-1/OP-4, `@effect-cucumber ^0.10.1` | `.reports/council/07-specs-docs-authoring.md` §6–§8, §14, Appendix A |
| QuickCheck generator/property/shrink architecture; state-machine PBT deferral | `@.agents/084-koen-claessen.md` |
| Property taxonomy (round-trip, oracle, invariant, metamorphic); shrinking discipline | `@.agents/085-john-hughes.md` |
| Golden-test substrate and triage economics (criticality tags) | `@.agents/086-julien-verlaguet.md` |
| Inspected-and-measured review beside proofs; defect measurement feeding KPIs | `@.agents/089-michael-e-fagan.md` |
