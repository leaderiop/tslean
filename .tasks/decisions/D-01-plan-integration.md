---
id: D-01
title: "How does the .tasks/ plan integrate with the existing .plan/ system, and how is the work sequenced?"
status: decided
decided_by: claude-decider-d01
date: 2026-09-30
epics: [TRK, BUG, FLOW, REF, BLT, VAL, NAME, RUN, PIPE, CLAIM, CHK, OUT, SRC]
adrs: [ADR-EL-003, ADR-EL-006, ADR-EL-012, ADR-EL-014, ADR-EL-015]
reopens: []
human_gate: null
---

# D-01 — `.tasks/` is a federated task root of the `.plan/` system

## Question

The architecture review of 2026-09-30 found 11 deepening candidates (C01–C11) and 4 confirmed bugs (B1–B4). The user asked for a detailed plan under `.tasks/**/*`, with tracking. The repository already runs a strict multi-agent plan in `.plan/`:
- 274 tasks.
- A binding protocol (`.plan/PROTOCOL.md`): claim lock, worktrees, review by a different agent, DoD §7, and CCR reservation.
- A generated tracker (`scripts/check-plan.mjs`, gated in `pnpm check` by check-step `10-plan-lint`).
- Six in-flight claims.

Several open `.plan` tasks already cover part of the findings. The question: how do the two plans coexist without double work, touch collisions, broken dependency graphs or a second, weaker process? And in what order does the work land?

## Constraints

- **The user's words:** the tasks live under `.tasks/**/*` and are tracked. Standing rule: never scope down. Every finding is planned to completion, including items the report called "follow-on":
  - replay through the Lean oracle (ADR-EL-015);
  - producers for TESTED and ASSUMED (ADR-EL-015, ARCHITECTURE §6);
  - the dormant `backward.ts`;
  - `tsir` `resolveDecl` not following aliases.
- **PROTOCOL rules:**
  - §2: the front matter is the source of truth, TRACKER is a generated view, and ids are permanent.
  - §3.4: no touch overlap with active tasks.
  - §5: a single lock, `.git/tsl-main.lock`.
  - §7: the DoD.
  - §8: CCR numbers are unique across the plan and above the high-water mark in `spec/README.md`.
  - §9: review by a different agent.
  - §10: the "plan is wrong" escalation.
  - §11: safety.
- **`scripts/check-plan.mjs`:**
  - Validates only `.plan/phases/*/tasks/*.md`.
  - Id regex `^T-([A-Z0-9]+)-(\d+[a-z]*(-F\d+)?|EXIT)$`; the phase must equal the id's prefix; phases come from `PHASE_ORDER`.
  - A `depends_on` target missing from the loaded set is an error, so today a `.plan` task cannot depend on a `.tasks` task.
  - Active touch overlap is only a *warning*; eligibility (§3.4) is applied by agents reading TRACKER.
  - `tests/check-plan.test.ts` covers it.
- **In-flight `.plan` claims (must not be touched, must be waited for):**

  | Task | Owner | Touches |
  |---|---|---|
  | T-P2-55 | claude-impl-p255 | 12 files in `packages/translate/src/**` plus `cli/src/corpus.ts` |
  | T-P4-07 | claude-impl-p407 | `drt/src/run.ts`, `drt/src/arbitrary.ts` |
  | T-PS-17 | claude-impl-ps17 | `smt/src/reify.ts` |
  | T-P2-56 | claude-impl-p256 | `front/src/lower/module.ts`, `lower/context.ts` |
  | T-PS-18, T-PS-22 | claude-impl-ps18 | `front/src/specs.ts` |
- **ADR acceptance** happens only in `.plan` phase exits (`.plan/decisions/README.md`):
  - Still todo: T-P2-EXIT, T-P3-EXIT (ADR-EL-012), T-P4-EXIT (ADR-EL-014), T-PS-EXIT (ADR-EL-015).
  - Already accepted at T-P0-EXIT: ADR-EL-003/004/005/006. BUG-02 and CHK restore compliance with ADR-EL-006 and ADR-EL-003; they do not reopen them.
- **Domain glossary:** there is no `CONTEXT.md`. The domain glossary is `.plan/GLOSSARY.md`.

## Options considered

### Option A — A separate, parallel plan system

`.tasks/` gets its own id scheme (`FLOW-01`), its own schema, a new `scripts/check-tasks.mjs` and its own tracker. Links to `.plan` go through a bespoke `fulfils`/`plan_depends_on` field.

- **Depth:** shallow. A second module with the same interface as `check-plan.mjs` (schema, graph, overlap, tracker), and the knowledge is split.
- **Locality:** bad.
  - Overlap between the two plans is visible only to whichever lint an agent happens to run.
  - `.plan` agents claim from `.plan/TRACKER.md` and would never see an in-flight `.tasks` claim.
  - A `.plan` exit cannot wait on a `.tasks` epic.
- **Cost:** low now, permanent drift later: two graphs, two CCR counters to keep unique, two protocols to keep in sync.

### Option B — Federation: `.tasks/` is a second task root of the same plan (chosen)

`check-plan.mjs` loads task roots `[.plan/phases, .tasks/epics]` into one graph. `.tasks` epics play the role phases play:
- `.tasks/epics/<EPIC>/README.md` with an h1 of the form `# <EPIC> — <title>`;
- tasks in `.tasks/epics/<EPIC>/tasks/T-<EPIC>-NN-<slug>.md`.

One schema (plus four root-scoped fields), one id namespace, one dependency graph (edges may cross roots), one CCR counter, one lock, one protocol, one DoD. Two rendered views: `.plan/TRACKER.md` and `.tasks/TRACKER.md`.

- **Depth:** deep. One module owns "the plan", and the user-visible `.tasks/` root is a view of it.
- **Locality:**
  - Overlap, cycles, CCR duplicates and eligibility are computed once over the union.
  - A `.plan` phase exit can wait on a `.tasks` epic exit.
- **Cost:** one process task to extend `check-plan.mjs` and its tests (T-TRK-01), plus a small stand-alone tracker so tracking works from day one.

### Option C — Put the tasks into `.plan/phases/<new phase>/`

This gives full integration for free, but it contradicts the user's explicit `.tasks/**/*`. Rejected.

## Decision

**Option B.** `.tasks/` is a federated task root of the `.plan` system. Everything below is binding for task writers, implementers and reviewers.

### 1. Identity and protocol

**The protocol is reused verbatim.** `.plan/PROTOCOL.md` applies to `.tasks` tasks unchanged, with `.tasks` paths substituted:
- status machine §4;
- claim lock `.git/tsl-main.lock`, explicit-path commits, and the stale-claim rule (§5);
- worktree `../tsl-<id>` on branch `tsl/<id>-<slug>`, and commits `<id>: <imperative summary>` (§6);
- DoD §7 in full, including `pnpm check` on the branch;
- CCR reservation and the append-only files (§8);
- review by a different agent, with merge `--ff-only` or squash (§9);
- escalation (§10) and safety (§11);
- handoff entries using `.plan/templates/HANDOFF-ENTRY.md` (§12).

Plan commits are `plan(claim|merge): <id> …`, exactly as today.

**Id scheme:** `T-<EPIC>-NN` (two digits, optional letter). Each epic's closing task is `T-<EPIC>-EXIT`. The `T-` prefix keeps ids inside `check-plan`'s regex and filename rule, and epic codes never collide with phase codes. The working proposal is confirmed, with the `T-` prefix added. Epics, in display order:

| Epic | Scope | Report card / bugs |
|---|---|---|
| **TRK** | Tracking: federation, final re-review | — |
| **BUG** | The four confirmed bugs | B1–B4 |
| **FLOW** | One home for flow positions | C01 |
| **REF** | Declaration reference graph | C02 |
| **BLT** | One row per built-in | C03 |
| **VAL** | Round-trip-safe tsl-value/0 codec | C04 |
| **NAME** | Lean spelling of a reference | C05 |
| **RUN** | One real-TS runner, replay through TS and the Lean oracle | C06 |
| **PIPE** | One pipeline module, Lean toolchain seam | C07 |
| **CLAIM** | One claim-level judgement | C08 |
| **CHK** | Checker adapter | C09 |
| **OUT** | Per-declaration translator outcomes | C10 |
| **SRC** | Value sources | C11 |

**Front matter:** the `.plan` schema (all 15 required fields, same enums), where:
- `phase` holds the epic code, which must equal the id's prefix;
- `lane` uses the existing lanes.

Four fields are added. They are required in `.tasks` and forbidden in `.plan`, so `.plan` files stay unchanged:

```yaml
decision: [D-02]        # ≥1 decided record in .tasks/decisions/ (TRK and BUG tasks cite D-01)
findings: [C01.3, B1]   # atomic finding ids from .tasks/FINDINGS.md that this task closes (≥1, EXIT tasks excepted)
fulfils: [T-P4-12]      # .plan tasks whose acceptance this task delivers (see §3); [] if none
relates: [T-P3-13]      # informational cross-links, either root; [] if none
```

**No `wave` field.** Waves are computed from the graph, so they cannot drift.

**`priority` in `.tasks`:**
- `critical-path` means *soundness-bearing*: a miss is a silent wrong translation, a false claim level, or a spurious or missed DRT divergence.
- `normal` means structural.

Eligible `critical-path` tasks are preferred, as in PROTOCOL §3.

**`size`:** S ≤ ½ day, M 1–2 days, L 3–5 days. Anything bigger is split.

**`.tasks/` layout:**

```text
.tasks/
├── README.md                      map + the deltas from .plan/PROTOCOL.md (this decision, summarised)
├── FINDINGS.md                    the finding register: atomic ids C01.1 … C11.n, B1 … B4, with evidence
├── TRACKER.md                     generated view (never hand-edited)
├── tracker.mjs                    stand-alone generator until T-TRK-01 federates it into check-plan (then deleted)
├── decisions/D-NN-<slug>.md       binding design records (D-01 … D-09); change only by a superseding D-NN
├── epics/<EPIC>/README.md         "# <EPIC> — <title>", goal, findings, decisions, exit gate
├── epics/<EPIC>/tasks/T-<EPIC>-NN-<slug>.md
├── reports/<EPIC>-exit.md         written by each T-<EPIC>-EXIT; reports/FINAL.md by T-TRK-EXIT
└── templates/{TASK.md,DECISION.md}   TASK.md = .plan/templates/TASK.md + the four fields + three sections:
                                   "Findings addressed", "Decision", "Tests replaced (deleted / moved)"
```

**Decisions are binding like ADRs, for implementers.** An implementer who finds a D-NN wrong follows PROTOCOL §10: record the evidence, set the task to `blocked`, and propose a superseding D-NN. They never improvise.

### 2. Tracking

The rules below are **one module**. It is delivered in two steps, and the second deletes the first (replace, don't layer).

**Step 1: now, by the planner.** `.tasks/tracker.mjs`:
- Imports `loadPlan` from `scripts/check-plan.mjs` to read `.plan` state (statuses, owners, touches, CCRs).
- Validates `.tasks` and writes only `.tasks/TRACKER.md`.
- Default mode `--check` exits 1 on any error or a stale TRACKER; `--write` regenerates it.
- It is not a `pnpm check` step yet. It modifies no gate and no `.plan` file.

**Step 2: T-TRK-01, a normal task with review.**
- Federate the same rules into `scripts/check-plan.mjs`. `loadPlan` takes both roots and `EPIC_ORDER` is read from the epic READMEs. `node scripts/check-plan.mjs --write` renders both trackers, and check-step `10-plan-lint` gates `.tasks` inside `pnpm check`. No new check-step.
- `.plan/TRACKER.md` gains an "Active in .tasks" section, rendered only when non-empty, so that it stays byte-identical otherwise. `.plan` agents then see `.tasks` claims when they pick a task.
- Cross-root `depends_on` becomes legal in both directions.
- Extend `tests/check-plan.test.ts` and add a §14 "Federated task roots" section to `.plan/PROTOCOL.md`. Add `.tasks/TRACKER.md` to the implementer prompt in `.plan/DISPATCH.md`.
- Delete `.tasks/tracker.mjs`.

**Validation rules.** Errors unless marked as a warning. These are root-scoped where noted.

| # | Rule |
|---|---|
| V1 | Schema: the `.plan` required fields, enums and owner/claimed_at/needs-human rules, plus the four `.tasks` fields (arrays of strings; `decision` non-empty; `findings` non-empty except EXIT tasks). Id regex `^T-(TRK\|BUG\|FLOW\|REF\|BLT\|VAL\|NAME\|RUN\|PIPE\|CLAIM\|CHK\|OUT\|SRC)-(\d{2}[a-z]?\|EXIT)$`, filename prefix, and phase = id prefix. |
| V2 | Ids are unique across both roots. A CCR is unique across both roots and above the `spec/README.md` high-water mark. |
| V3 | `depends_on` resolves in the union. A done task never depends on a non-done task. There are no cycles over the union graph. |
| V4 | Every `decision` id resolves to `.tasks/decisions/D-NN-*.md` with `status: decided`. A superseded record is an error for non-done tasks. |
| V5 | Every `findings` id exists in `FINDINGS.md`. **Coverage:** every atomic finding is closed by ≥1 non-dropped task; an uncovered finding is an error. T-TRK-EXIT depends on every task that closes a finding. |
| V6 | `fulfils`. The target exists in `.plan` and is not `dropped`.<br>**While the `.tasks` task is active:** each target is `done`, or claimed/in-progress/review by the **same owner**.<br>**When the `.tasks` task is done:** each target is `done`.<br>**Ordering:** the `.tasks` task must reach every one of the target's own `depends_on` through its dependency closure, so it cannot land before the `.plan` task's prerequisites. |
| V7 | `relates` ids exist in either root. |
| V8 | **Static serialization.** Take two non-done `.tasks` tasks whose `touches` overlap, excluding the PROTOCOL §8 append-only paths. One must reach the other through `depends_on`, otherwise report an "unordered overlap" error. This forces every shared-file order to be decided in the plan, not by whoever claims first. |
| V9 | **Active overlap.** An active `.tasks` task overlapping an active `.plan` task, or another active `.tasks` task, is a warning. The overlapping tasks are excluded from "eligible now". |
| V10 | **In-flight dependency.** A non-done `.tasks` task whose touches overlap a `.plan` task that is claimed, in progress or in review must list it in `depends_on`. See §3 R-inflight. |

**Rendered `.tasks/TRACKER.md`.** Deterministic: sorted, no timestamps.
1. Totals by status, overall and per epic, with a size-weighted % done (S = ½, M = 1½, L = 4, as in `.plan`).
2. **Eligible now:**
   - status `todo`;
   - every dependency `done`, in either root;
   - `human_gate` null or resolved;
   - no overlap with any active task in either root;
   - every `fulfils` target is `todo` or `done`;
   - every decision is decided.

   `critical-path` tasks are listed first.
3. **External waits:** every `.plan` task that `.tasks` tasks depend on and that is not done, with its status, its owner and the waiting ids.
4. **Fulfils ledger:** each `.plan` task, the `.tasks` task that fulfils it, and both statuses.
5. **Findings coverage:** finding id → closing tasks → statuses. A finding is closed when all its closing tasks are done.
6. **Waves:** `wave(t)` is 0 if t has no `.tasks` dependency, otherwise 1 + the maximum wave of its `.tasks` dependencies. `.plan` dependencies show up as external waits, not waves.
7. **Critical path:** the longest path by size weight over the `.tasks` subgraph, marked ★.
8. **Per-epic tables:** id, title, status, owner, size, priority, wave, depends_on, decision, findings, fulfils.
9. **Warnings:** active overlaps, and fulfils targets claimed by another owner.

### 3. Relationship to existing `.plan` tasks

**Rule.** A `.tasks` task relates to a `.plan` task in exactly one of three ways.

**`fulfils`.** Used when the `.plan` task is `todo` and its deliverable is a subset of the `.tasks` task, or would be rewritten by it, so doing it first would be thrown away. The mechanics:
- The claim commit of the `.tasks` task also sets the `.plan` task to `claimed`, with the same owner and `claimed_at`. PROTOCOL §5 allows paired claims when a task says it is paired. One lock, one commit.
- The reviewer re-runs the `.plan` task's own acceptance commands. The merge commit then sets both tasks to `done`, with a handoff entry in each pointing at the other.
- `fulfils` is a reservation, not a lock, until the claim. If a `.plan` agent claims the target first, a plan commit converts the edge to `depends_on`. The `.tasks` task then builds on that fix and keeps its regression test.
- Dropping `.plan` tasks is not used. Dropping re-plans dependents, and some targets have dependents (T-PS-07 unblocks T-PS-09 and T-P6-03a/b/c).

**`depends_on`.** Used when the `.plan` task is in flight, or is an independent fix the `.tasks` task must build on.

**`relates`.** An informational link; no ordering.

| `.plan` task | Status today | Relationship | `.tasks` side | Why |
|---|---|---|---|---|
| T-P2-55 cross-module value reference | claimed (p255) | **depends_on** | BUG-04, every REF/NAME/OUT task, and every task touching `translate/src/**` or `cli/src/corpus.ts` that overlaps it | In flight. Its qualification and `moduleDependencies` fix becomes the baseline that REF and NAME absorb. Its `cross-module-ref.test.ts` tests must survive unchanged. |
| T-P2-34 cross-module TSL-E507 closure | todo | **fulfils** (REF) | The REF task that computes refusal reach and throwers over the whole program | Its deliverable ("compute every module's refusals first, then close") is what the program-wide reference graph does. |
| T-P2-59 `new Map(entries)` row | todo | **fulfils** (BLT) | The BLT task that brings constructors into the rows | A standalone fix would be rewritten by the row migration. Its test (`JsMap` from entries elaborates and agrees with Node) goes into the row test. |
| T-P4-12 sentinel string encoding | todo | **fulfils** (BUG-03) | BUG-03 | The same bug, B3. T-P4-12's touches (`value.ts`, `Value.lean`, spec 009) are BUG-03's core. |
| T-P2-57 unconverted record flows ill-typed | todo | **fulfils** (FLOW) | The FLOW task that drives the translator's record conversion from the flow enumeration | "Every flow position is either converted or refused" is exactly T-P2-57's goal. |
| T-PS-07 claim levels + report-claims gate | todo, critical-path | **fulfils** (CLAIM) | The CLAIM task that makes the report carry all five levels and adds `check-report-claims` | It is the planned producer of the five levels. The CLAIM task inherits its `depends_on` (V6) and unblocks its dependents T-PS-09 and T-P6-03a/b/c. |
| T-P2-58 verify workspace, stale lake manifest | todo | **fulfils** (PIPE) | The PIPE task that owns Lean-workspace preparation behind the toolchain seam | The workspace code moves behind the seam, so a fix in `verify.ts` would be rewritten. |
| T-P0-67 tuple ElementFlags bits | todo | **fulfils** (CHK) | The CHK task that moves flag decoding into `tsapi.ts` | Checker flag bits are exactly what the adapter owns. The fix needs a test pinned against the TS enum. If a `.plan` agent claims it first, the edge becomes depends_on (rule above). |
| T-P4-07 DRT mutation check | claimed (p407) | **depends_on** | RUN and VAL tasks touching `drt/src/run.ts` or `drt/src/arbitrary.ts` | In flight. The seeded-bug harness should also run against the unified runner, so the RUN exit re-runs it. |
| T-PS-17 SMT fraction refinement | claimed (ps17) | **depends_on** | RUN and CLAIM tasks touching `smt/src/reify.ts` | In flight. |
| T-P2-56 module statements | claimed (p256) | **depends_on** | CHK and FLOW tasks touching `front/src/lower/context.ts` or `lower/module.ts` | In flight. |
| T-PS-18, T-PS-22 spec signals | claimed (ps18) | depends_on only if touched | Probably none (`front/src/specs.ts`) | In flight. V10 enforces it if a writer touches `specs.ts`. |
| T-P3-13 exact-boundary assumption kind | todo | **relates** | FLOW, CLAIM (the ASSUMED producer) | An adjacent feature. The ASSUMED producer must read whatever assumption kinds exist when it lands. |
| T-P5-03c DRT for Effect functions | todo | **relates** | RUN | T-TRK-01 adds `T-P5-03c depends_on` the RUN runner task, so Effect DRT is built on the unified runner rather than on `runTs`. |
| T-P2-53, T-P0-45, T-P2-26 (registry and library rows) | todo | **relates** | BLT | Not blocked. BLT migrates whatever rows exist when it lands. |
| T-P3-12 realm refusals (TSL-E310) | todo | **relates** | SRC, CHK | Adjacent (accessors, `valueOf`). |

**R-inflight.** No `.tasks` task may ever list a claimed, in-progress or in-review `.plan` task's files in its touches without a `depends_on` edge on it (V10). `.tasks` waits for those tasks. It never edits their files and never re-claims them, unless the stale-claim rule of PROTOCOL §5 applies.

**Phase-exit edges.** An ADR must not be accepted while the code violates it. T-TRK-01 adds these cross-root edges to the todo exit tasks:

| Exit task | Waits for | Why |
|---|---|---|
| T-P3-EXIT (ADR-EL-012) | T-FLOW-EXIT | R-Exact is only sound when every flow position is checked. |
| T-P4-EXIT (ADR-EL-014) | T-VAL-EXIT | The canonical encoding must round-trip. |
| T-PS-EXIT (ADR-EL-015) | T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01, T-BUG-02 | Replay runs on the real TS and the Lean oracle, the report carries all five levels, `analyze` never crashes and never verifies ill-typed input. |
| T-P2-EXIT (gate TSL-S2) | T-BUG-04 | BUG-04 is a silent mistranslation of the error type. |

The ADRs already accepted (003/004/005/006) get no edges. BUG-02 and CHK restore compliance with them, and each of those tasks' handoff says so.

### 4. Bugs first

The four confirmed bugs are **standalone BUG tasks** (`priority: critical-path`). Each carries a regression test at the **public interface**, the same interface the later deepening keeps:

| Task | Bug | Regression test | Order |
|---|---|---|---|
| T-BUG-01 | B1: `analyze` crashes on an unused `bigint` parameter | `ts-lean analyze` on `f(x: number, u: bigint)`, plus `runTs` resolving an outcome for a bigint post-state instead of throwing | Wave 0 |
| T-BUG-02 | B2: `analyze` extracts without type-valid extraction (ADR-EL-006) | `analyze` on a project with an ill-typed sibling exits 2 with TSL-E001, like `extract` | Wave 0 |
| T-BUG-03 | B3: `"NaN"`, `"+Inf"` and `"-Inf"` strings do not round-trip | `fromJson(toJson(str "NaN")) = str "NaN"` in TS and in Lean (`Value.lean`), and the `analyze` workaround deleted; fulfils T-P4-12 | Wave 0 |
| T-BUG-04 | B4: bare-name thrower and TSL-E507 collisions | `translateProgram` on a local lambda named like a throwing or refused module function: the caller's ε and refusal are unchanged. Keys `collectCallees`/`declUses` by declaration id. | depends_on T-P2-55 |

**Why not fold the bugs into the epics:**
- They are live now. B1, B2 and B4 give wrong or absent verdicts today; B3 gives spurious or missed DRT divergences.
- The epics that would absorb them (RUN, PIPE, VAL, REF) sit behind in-flight claims and their own decisions, so folding them in would leave the bugs live for weeks.
- Each fix is S-sized and local.
- The regression tests sit at an interface the deepening keeps: the CLI, `translateProgram`, and the codec round trip. They therefore survive the epics unchanged (replace, don't layer).
- The epics then delete the patched code paths without ever losing the guard.

Where a bug fix touches a file behind an in-flight claim, that part moves to the owning epic. The epic task lists it in `findings`, so coverage stays exact (V5). Known cases:
- The workaround deletion in `drt/src/run.ts` waits for T-P4-07 and moves to VAL.
- Any `smt/src/reify.ts` change for B1 waits for T-PS-17 and moves to RUN.

### 5. Sequencing

The graph (`depends_on`) is authoritative. Waves are computed. Writers add edges by these rules, in precedence order:

| Rule | Statement |
|---|---|
| **S1 Soundness first** | BUG tasks, then soundness-bearing work (FLOW, REF, VAL, RUN's oracle replay, CLAIM's level rule) ahead of structural work (NAME, CHK, OUT, SRC) on any shared file. |
| **S2 Producer before consumer** | A task that reads a deep module another epic creates depends on the *task* that creates it, not on the whole epic. |
| **S3 Deleter first** | On a shared file, the task that deletes more of it goes first, which shrinks the surface the next one edits. |
| **S4 Report order** | Tie-break: FLOW, REF, BLT, VAL, NAME, RUN, PIPE, CLAIM, CHK, OUT, SRC. |
| **S5 In-flight** | R-inflight (V10). |
| **S6 Split epics** | An epic that spans two packages with different predecessors splits by package: FLOW's TSIR/ownership half, translator half and checker half; VAL's `tsir`, `drt`/`cli` and `translate` halves; BLT's front and translate halves. Each half is ordered on its own. |
| **S7 Epic exits** | Each epic ends with `T-<EPIC>-EXIT`, which depends on all its tasks. T-TRK-EXIT depends on every epic exit and on every finding-closing task (V5). |

**Serialization per hot file** (V8 makes these edges mandatory):

| Hot file | Order |
|---|---|
| `translate/src/expr.ts`, `stmt.ts`, `oracle.ts`, `funs.ts`, `fresh-names.ts` | T-P2-55 → BUG-04 → REF (funs, emit, oracle, externals, fresh-names) ∥ FLOW translator half (expr and stmt conversion sites) → VAL translator half (oracle codec + stmt `tslValueEncoder` unified) → BLT translator half (`LIB_CALL_TABLE` …) → NAME → OUT |
| `front/src/ownership/exact.ts`, `lower/call-flows.ts`, `lower/expr.ts`, `types.ts` | T-P2-56 → CHK (tsapi, types scratch mode, flag decoding) ∥ FLOW TSIR/ownership half → FLOW checker half (after CHK) → BLT front half → SRC |
| `cli/src/commands/analyze.ts`, `verify.ts`, `drt.ts`, `corpus.ts` | BUG-02 → BUG-03 (`analyze` workaround) → PIPE → CLAIM |
| `drt/src/run.ts`, `tsrunner.ts`, `arbitrary.ts`, `compare.ts`; `smt/src/reify.ts` | T-P4-07, T-PS-17, BUG-01 → VAL `drt`/`cli` half → RUN → CLAIM SMT and TESTED/ASSUMED producers |

**Expected wave shape.** Advisory; the tracker computes the real one.

| Wave | Tasks |
|---|---|
| W0 | T-TRK-01; T-BUG-01, T-BUG-02, T-BUG-03 (T-BUG-04 is waiting on T-P2-55) |
| W1 | FLOW TSIR/ownership half; CHK; REF (after T-P2-55 and BUG-04); VAL `tsir` half; PIPE |
| W2 | FLOW translator and checker halves; VAL `drt`/`cli` half; RUN (after T-P4-07 and T-PS-17); CLAIM PROVEN rule |
| W3 | VAL translator half; BLT (front, then translate); NAME; CLAIM SMT, TESTED and ASSUMED producers (after RUN and PIPE) |
| W4 | OUT; SRC |
| W5 | Epic exits; T-TRK-EXIT (a re-run of the architecture review over the changed areas, plus `reports/FINAL.md`) |

### 6. Spec and ADR governance

**No existing ADR is contradicted:**
- FLOW reopens a **task-level** choice (T-P3-14's black-box guard over a shared flow table), not an ADR. D-02 records it.
- CHK restores ADR-EL-003 and BUG-02 restores ADR-EL-006.
- RUN and CLAIM implement ADR-EL-015 as written.
- VAL keeps `tsl-value/0`, as T-P4-12 does: `{utf16}` becomes canonical for sentinel-spelled strings.

**Therefore there is no human gate now.** If a D-NN (D-02 … D-09) ever has to change an ADR's decision text, it opens **H-13 or later** in `.plan/DECISIONS-NEEDED.md`, with its recommendation, and its tasks set `human_gate`. One case that would need it: a `tsl-value/1` bump, which would change the name ADR-EL-014 carries. New ADR numbers are not used; D-NN records are the design records.

**CCRs.** Reserve at claim time (PROTOCOL §8), one per task that changes a normative spec doc:

| Epic | Expected normative changes |
|---|---|
| BUG-03 | 009 drt-encoding (canonical form, from T-P4-12) |
| BUG-01 | 010 smt (a replay outcome for an out-of-model value), if the text changes |
| FLOW | 007 ownership §6 (the flow positions R-Exact checks). 005 TSIR plus a version bump if D-02 adds nodes (ADR-EL-004 migration policy). 008 diagnostics if codes are added. |
| REF | 008 (TSL-E507 across modules, from T-P2-34); 013 if census counts change |
| BLT | 014 jsarray, 015 jscollections, 016 construct coverage (rows and constructors) |
| VAL | 009 (encodability rule, alias resolution) |
| RUN | 010 (replay on the real TS **and** the Lean oracle), 009 (runner protocol) |
| PIPE | 013 report (verify steps and the audit as data), `docs/cli.md` (not normative) |
| CLAIM | 013 (five levels, from T-PS-07), 010 (verdict ladder) |
| CHK, NAME, OUT, SRC | Normally none (behaviour-preserving). A precision change in SRC that alters refusals needs 007. |

**Epic closing tasks: yes.** Each `T-<EPIC>-EXIT`:
- measures the epic's exit gate (the "Verification" section of its D-NN);
- runs the deletion test: the listed shallow modules, tables and walkers are gone (checked with `rg`);
- verifies test replacement: old waste tests deleted, and new tests at the new interface;
- adds the epic's domain terms to `.plan/GLOSSARY.md` (the repo's glossary; no separate `CONTEXT.md`);
- writes `.tasks/reports/<EPIC>-exit.md`.

`T-TRK-EXIT` closes the program. It:
- re-runs the architecture review walk over the touched areas;
- proves every atomic finding is closed (V5);
- confirms every `fulfils` target is done;
- writes `.tasks/reports/FINAL.md`.

## Rationale

Option B is the only one where "the plan" stays one deep module. Collisions, CCR duplicates, cycles and eligibility are computed once over everything agents can claim. The `.tasks/` root the user asked for is a view of it, and `.plan` agents cannot collide with `.tasks` work unknowingly. It reuses a protocol that 187 merged tasks have already exercised, instead of writing a weaker second one.

The two-step tracker gives tracking immediately without changing a gate outside a reviewed task. `fulfils` with paired claims avoids both double work and breaking `.plan` dependents. Static serialization (V8) moves the shared-file ordering the review exposed (`expr.ts`, `exact.ts`, `verify.ts`) into the plan, where it is decided once, instead of into rebase conflicts. Bugs-first with interface-level tests closes the live soundness holes now, and the tests survive the refactors.

## Interface sketch

```ts
// scripts/check-plan.mjs after T-TRK-01 (the module's interface; .tasks/tracker.mjs implements the same rules until then)
export function loadPlan(root?: string): {
  root: string
  roots: ReadonlyArray<{ kind: "plan" | "tasks"; dir: ".plan/phases" | ".tasks/epics"; groups: Map<string, Group> }>
  tasks: ReadonlyArray<Task & { root: "plan" | "tasks"; file: string }>
  decisions: ReadonlyMap<string, { id: string; status: "decided" | "superseded"; file: string }>
  findings: ReadonlySet<string>          // atomic ids from .tasks/FINDINGS.md
  ccrHighWater: number; registeredCcrs: ReadonlySet<string>; errors: string[]
}
export function validatePlan(plan): { errors: string[]; warnings: string[]; tasksById: Map<string, Task> }   // V1–V10
export function renderTracker(plan): string        // .plan/TRACKER.md (+ "Active in .tasks" when non-empty)
export function renderTasksTracker(plan): string   // .tasks/TRACKER.md (sections 1–9 above)
export function checkPlan(opts?: { root?: string; write?: boolean }): { errors: string[]; warnings: string[] }
// CLI: node scripts/check-plan.mjs [--write]   → exit 1 on any error or stale tracker (either file)
```

## Consequences for the plan

**The planner does now, outside any task:**
- `.tasks/README.md`, `.tasks/FINDINGS.md`, `.tasks/templates/TASK.md`;
- `.tasks/tracker.mjs` and the first `.tasks/TRACKER.md` (it must pass `--check`);
- every epic README and task file, following this decision and D-02 … D-09.

**Tasks that must exist:**
- T-TRK-01: federation, the §3 phase-exit edges, `T-P5-03c → RUN`, PROTOCOL §14 and DISPATCH. `lane: process`, M.
- T-BUG-01 … 04.
- Each epic's tasks, with FLOW, VAL and BLT split per S6.
- 11 epic exits.
- T-TRK-EXIT.

**Tests:**
- T-TRK-01 extends `tests/check-plan.test.ts`: fixture roots for V1–V10, byte-identical `.plan/TRACKER.md` when nothing in `.tasks` is active, and both trackers stale-detected.
- Each BUG task's regression test lives at the public interface.
- Epic tasks list, in "Tests replaced", the tests they delete. Examples:
  - `translate/test/widening-flows.test.ts` once FLOW's enumeration test covers every position;
  - the sentinel-workaround tests once VAL lands.

**Spec and CCR:** per §6. **ADR changes:** none, and any future one goes through H-13+.

## Migration path

1. The planner writes `.tasks/` as above. `node .tasks/tracker.mjs --check` exits 0. `.plan/` and `scripts/` are untouched, and `pnpm check` is unaffected.
2. W0 starts: T-TRK-01 and T-BUG-01/02/03 are eligible at once (their touches do not overlap). T-BUG-04 becomes eligible when T-P2-55 is done.
3. T-TRK-01 merges. `node scripts/check-plan.mjs --write` renders both trackers, `pnpm check` gates `.tasks`, and `.tasks/tracker.mjs` is deleted. The phase-exit edges are in place.
4. The epics proceed by the computed waves. Each `fulfils` pair is claimed and merged together.
5. Epic exits, then T-TRK-EXIT.

## Verification

- `node .tasks/tracker.mjs --check` (then `node scripts/check-plan.mjs`) exits 0.
- Coverage is 100 %: every atomic finding in `FINDINGS.md` maps to ≥1 task.
- Zero unordered overlaps (V8), and zero `.tasks` tasks overlapping an in-flight `.plan` claim without an edge (V10).
- After T-TRK-01:
  - `.plan/TRACKER.md` is byte-identical to today's when no `.tasks` task is active;
  - a `.plan` task overlapping an active `.tasks` task is not listed eligible;
  - tampering tests (a `fulfils` target claimed by another owner, a cycle through a `.plan` task, a duplicate CCR across roots) make `check-plan` exit 1.
- At T-TRK-EXIT, every finding's closing tasks are done and every `fulfils` target is done.

## Open risks

| Risk | Mitigation |
|---|---|
| **In-flight claims stall** (T-P2-55 blocks the whole translator column). | The PROTOCOL §5 stale-claim rule applies unchanged. The tracker's "External waits" section makes the stall visible. The rest of the waves proceed. |
| **`fulfils` race** (a `.plan` agent claims a reserved target). | V9/V6 warn. The conversion rule (§3) turns the edge into `depends_on` with no lost work. |
| **Static serialization over-constrains** `packages/translate` (many S-sized tasks in one chain). | Writers split touches to the files a task really edits. The chain is intended: `expr.ts` has 13 edits in 300 commits and is the most-changed file in the repository. |
| **Tracker bootstrap drift** (the rules in `.tasks/tracker.mjs` diverge from the federated ones). | T-TRK-01 moves the same functions and deletes the stand-alone file (replace, don't layer). Its tests run the `.tasks` fixture through both before the deletion. |
| **Glossary and spec churn** across 11 epics in parallel. | Glossary and spec Change History cells are append-only (PROTOCOL §8); a rebase keeps both entries. |
