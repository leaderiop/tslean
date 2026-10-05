---
id: T-TRK-01
title: "Federate `.tasks` into check-plan and pnpm check; order the .plan phase exits after the epics that restore their ADRs"
phase: TRK
lane: process
status: done
owner: impl-trk-01
claimed_at: 2026-10-05T02:39Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".plan/DISPATCH.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-EXIT-p3-exit.md"
  - ".plan/phases/P4-drt/tasks/T-P4-EXIT-p4-exit.md"
  - ".plan/phases/PS-smt/tasks/T-PS-EXIT-ps-exit.md"
  - ".plan/phases/P5-adapters/tasks/T-P5-03c-effect-drt.md"
  - ".plan/TRACKER.md"
  - ".tasks/tracker.mjs"
  - ".tasks/README.md"
  - ".tasks/templates/TASK.md"
  - ".tasks/TRACKER.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-10, D-11, D-12]
findings: [T1, T2]
fulfils: []
relates: [T-P2-EXIT, T-P3-EXIT, T-P4-EXIT, T-PS-EXIT, T-P5-03c]
---

# T-TRK-01 — Federate `.tasks` into check-plan and pnpm check; order the .plan phase exits after the epics that restore their ADRs

## Goal
After this task:
- `scripts/check-plan.mjs` loads both task roots into one graph and enforces rules V1–V10 (D-01 §2), so `pnpm check` gates `.tasks`, and `.plan/TRACKER.md` shows active `.tasks` claims.
- The `.plan` exits T-P2, T-P3, T-P4 and T-PS-EXIT wait on the epics that restore their ADRs, and T-P5-03c waits on T-RUN-01.
- PROTOCOL gains §14, plus the two append-only additions of D-10 §10.
- `.tasks/tracker.mjs` is deleted.

## Why
- **T1.** `.tasks` is validated today by a stand-alone script outside `pnpm check` (`.tasks/tracker.mjs`), so:
  - `.plan` agents claim from `.plan/TRACKER.md` and cannot see an active `.tasks` claim touching their files;
  - `scripts/check-plan.mjs:68` loads `.plan/phases` only;
  - a `.plan` task cannot depend on a `.tasks` task: `validatePlan` reports "missing dependency" (`:228`).
- **T2.** An ADR must not be accepted while the code violates it. The `.plan` phase exits accept ADRs (T-P3-EXIT: ADR-EL-012, T-P4-EXIT: ADR-EL-014, T-PS-EXIT: ADR-EL-015), but nothing orders them after the epics that bring the code into line (D-01 §3 "Phase-exit edges").
- **The fix.** D-01 Option B, federation: one module owns "the plan", and `.tasks` is a second root of it. D-01 §2 step 2 names this task, and D-10 §10 adds the append-only paths. (D-10 §4 also gave this task the H-13 row; H-13 was resolved on 2026-10-01 and recorded by D-12, so that deliverable is gone.)

## Findings addressed
- **T1, fully:** one loader, one graph, one validator and two rendered trackers. `pnpm check` gates both roots, and the stand-alone script is deleted.
- **T2, fully:** the cross-root phase-exit edges exist and validate.

## Decision
- **D-01 §2** (binding): step 2, rules V1–V10, and the nine sections of `.tasks/TRACKER.md`. The interface sketch: `loadPlan` (both roots), `validatePlan`, `renderTracker`, `renderTasksTracker`, `checkPlan`.
- **D-01 §3:** the edge table.

  | Exit | Waits for |
  |---|---|
  | T-P3-EXIT | T-FLOW-EXIT |
  | T-P4-EXIT | T-VAL-EXIT |
  | T-PS-EXIT | T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01, T-BUG-02 |
  | T-P2-EXIT | T-BUG-04 |

  Also T-P5-03c waits for T-RUN-01 (the runner task). D-10 §12 maps D-06's RUN-01 onto T-RUN-01.
- **D-12** supersedes D-10 §4's H-13 row deliverable: the gate is already recorded as resolved (rejected) in `.plan/DECISIONS-NEEDED.md`, and the loader must read it as resolved. **D-10 §2 and §10:** add `packages/tsir/src/index.ts` (export block) and `spec/process/definitions-of-done.md` (new merge-gate rows) to PROTOCOL §8's append-only list. `.plan/GLOSSARY.md` is appended by the epic exits (D-01 §6), so it goes on the list too.
- **Replace, don't layer.** The rules move from `.tasks/tracker.mjs` into `check-plan.mjs`, and the stand-alone file is deleted in the same change (D-01 "Open risks": tracker bootstrap drift).

## Read first
- `scripts/check-plan.mjs` (all 333 lines): `loadPlan` `:68-116`, `validatePlan` `:171-254`, `renderTracker` `:260-306`, `checkPlan`/`main` `:308-333`.
- `.tasks/tracker.mjs` (all): the V1–V10 implementation and `renderTracker` for `.tasks`. It is the reference implementation to move.
- `tests/check-plan.test.ts` (104 lines): the `makePlan` fixture helper.
- `scripts/check-steps/10-plan-lint.mjs` (the `pnpm check` step).
- `.plan/PROTOCOL.md` §2, §3, §5–§9 and §13; `.plan/DISPATCH.md` "Prompt: implementer" and "Prompt: reviewer"; `.plan/DECISIONS-NEEDED.md` (the table format and the resolution log).
- `.tasks/decisions/D-01-plan-integration.md` §1–§3; `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §2, §4 and §10; `.tasks/README.md`.

## Deliverables
- **`scripts/check-plan.mjs`:**
  - **`loadPlan(root)`:**
    - Loads `.plan/phases/*` as today (`root: "plan"`), plus `.tasks/epics/<EPIC>/README.md`, requiring the h1 `# <EPIC> — <title>` with the directory equal to the epic.
    - Loads `.tasks/epics/<EPIC>/tasks/*.md` (`root: "tasks"`).
    - Loads `.tasks/decisions/D-NN-*.md` (id and status), the finding ids of `.tasks/FINDINGS.md`, and the resolved gates of `.plan/DECISIONS-NEEDED.md`.
    - If `.tasks/` is absent, everything behaves exactly as today.
    - The epic *set* comes from the READMEs. The display order is the epic order of the id regex (`TRK, BUG, FLOW, REF, BLT, VAL, NAME, RUN, PIPE, CLAIM, CHK, OUT, SRC`), and an epic directory outside it is an error.
  - **`validatePlan(plan)`:**
    - `.plan` tasks keep every current rule.
    - `.tasks` tasks get V1–V10 exactly as `.tasks/tracker.mjs` implements them, including the root-scoped fields (`decision`, `findings`, `fulfils`, `relates` are required in `.tasks` and **forbidden** in `.plan`).
    - The union graph applies to both roots:
      - `depends_on` resolves across roots, in both directions;
      - one cycle check covers both roots;
      - a `done` task never depends on a non-`done` one;
      - ids and CCRs are unique across roots.
    - The `.tasks` append-only list is the tracker's `APPEND_ONLY`. It stays in sync with PROTOCOL §8 through one exported constant.
    - **Regenerated artifacts (D-11).** The tracker's `REGENERATED` list (glob, generator, gate) moves too, exported and exempt from V8/V9/V10 and from the eligibility overlap test like `APPEND_ONLY`. It applies to **both** roots: a `.plan` task and a `.tasks` task sharing only a regenerated glob are not an active overlap. The two TRACKER files are in `REGENERATED`, not `APPEND_ONLY`. `renderTasksTracker` keeps §10 "Regenerated artifacts".
  - **`renderTracker(plan)`** (`.plan/TRACKER.md`): byte-identical to today's output, except for two things. The Depends-on cells of the five `.plan` tasks this task edits change. A section `## Active in .tasks` is rendered, **only when** at least one `.tasks` task is claimed, in-progress or in review, with columns `ID | Task | Status | Owner | Touches`.
  - **`renderTasksTracker(plan)`** (`.tasks/TRACKER.md`): the nine sections of D-01 §2 plus §10 "Regenerated artifacts" (D-11), byte-identical to what `.tasks/tracker.mjs` renders for the same input. Links stay relative to `.tasks/`.
  - **`checkPlan({ root, write })`:** with `write`, writes both trackers (only when there are no errors).
  - **CLI.** `node scripts/check-plan.mjs [--write] [--check-trackers]`:
    - exit 1 on any error;
    - a stale tracker (either file) is a **warning** by default and an **error** with `--check-trackers`;
    - see Pitfalls for why the default is a warning.
- **`tests/check-plan.test.ts`:** extend `makePlan` with optional `.tasks` epics, tasks, decisions and findings. New cases:
  - V1: an invalid `.tasks` id, a `.tasks`-only field in a `.plan` task, and an EXIT exemption for empty `findings`.
  - V2: a duplicate id across roots, and a duplicate CCR across roots.
  - V3: a `.plan` task depending on a `.tasks` task resolves; a cycle through a `.plan` task is reported; a `done` `.plan` task depending on a `todo` `.tasks` task is an error.
  - V4: an unknown decision, and a superseded decision on an open task.
  - V5: an uncovered finding, and T-TRK-EXIT missing a finding-closing task from its closure.
  - V6: a `fulfils` target claimed by another owner, and a target's not-done prerequisite outside the closure.
  - V7: an unknown `relates`.
  - V8: two open `.tasks` tasks touching one file without an edge; the same pair with an edge passes; an append-only path is exempt; a pair sharing only a `REGENERATED` glob (e.g. `fixtures/golden/tsir/**`) passes, and the same pair sharing a hand-written file does not (D-11).
  - V9: an active overlap warning, and the overlapping task absent from "eligible now".
  - V10: an in-flight `.plan` claim overlapping an open `.tasks` task without an edge.
  - Tracker: `.plan/TRACKER.md` renders byte-identically for a fixture with a `.tasks` root and no active `.tasks` task, and gains "Active in .tasks" when one is claimed.
  - Stale detection: both files are stale-detected (a warning without the flag, exit 1 with `--check-trackers`).
  - Round-trip: `renderTasksTracker` equals `.tasks/tracker.mjs`'s output on the same fixture. This case is written first and deleted in the final commit, together with the script it compares against.
- **The five `.plan` task files:** append the cross-root ids to `depends_on`, each with a handoff entry citing D-01 §3. This is a plan-maintenance edit on `main`, not a claim:
  - T-P2-EXIT += T-BUG-04;
  - T-P3-EXIT += T-FLOW-EXIT;
  - T-P4-EXIT += T-VAL-EXIT;
  - T-PS-EXIT += T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01, T-BUG-02;
  - T-P5-03c += T-RUN-01.
- **`.plan/PROTOCOL.md`:**
  - A new **§14 "Federated task roots"**, summarising D-01 §1:
    - ids and the four fields;
    - `priority` meaning soundness;
    - V8 static serialisation and V10 in-flight waits;
    - paired `fulfils` claims and merges;
    - epic exits;
    - decisions binding like ADRs for implementers.
  - §2 names both trackers and the `--write` command.
  - §8's append-only list gains `packages/tsir/src/index.ts` (the export block), `spec/process/definitions-of-done.md` (new merge-gate rows, already implied) and `.plan/GLOSSARY.md`.
  - §8 gains a **"Regenerated artifacts"** row (D-11): the closed list of globs with their generators and staleness gates (the `REGENERATED` table of D-11 §Decision), rules R1–R5 (list the artifact in `touches` when the task changes it; name the generator in acceptance; the digest's claims comparison; never hand-edit), and the class-entry conditions (deterministic, in-repo offline generator, a `pnpm check` staleness gate; new entries need a decision).
  - §9 gains reviewer duty R4: after rebasing onto `main`, re-run the generators of every regenerated artifact the task lists in the order TSIR goldens → Lean corpus → digest, commit the result as `<id>: regenerate <artifact> after rebase`, compare the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) against the rebased `main` and require a handoff justification for every change, then run `pnpm check`.
  - §5's claim script regenerates both trackers and commits `.tasks/TRACKER.md` alongside.
- **`.plan/DISPATCH.md`:** the implementer prompt reads `.tasks/README.md` and `.tasks/TRACKER.md` beside `.plan/TRACKER.md`. The reviewer prompt re-runs a fulfilled `.plan` task's acceptance commands and merges the pair together.
- **`.tasks/README.md`:** every `node .tasks/tracker.mjs` becomes `node scripts/check-plan.mjs`; the "Tracking" section describes the federated check.
- **`.tasks/tracker.mjs`:** deleted.
- **`.tasks/TRACKER.md`** and **`.plan/TRACKER.md`:** regenerated by `node scripts/check-plan.mjs --write`.

## Interface
```ts
// scripts/check-plan.mjs (D-01 interface sketch, as implemented)
export const PHASE_ORDER: readonly string[]            // unchanged
export const EPIC_ORDER: readonly string[]             // TRK … SRC (the V1 id-regex order)
export const APPEND_ONLY: readonly string[]            // PROTOCOL §8 paths, exempt from V8/V9/V10
export const REGENERATED: readonly { glob: string; generator: string; gate: string }[]   // D-11, exempt from V8/V9/V10; §8 row
export function loadPlan(root?: string): {
  root: string
  phases: Map<string, Phase>; epics: Map<string, Epic>
  tasks: ReadonlyArray<Task & { root: "plan" | "tasks"; file: string }>
  decisions: ReadonlyMap<string, { id: string; status: "decided" | "superseded"; file: string }>
  findings: ReadonlyMap<string, string>                // id → summary, from .tasks/FINDINGS.md
  resolvedGates: ReadonlySet<string>
  ccrHighWater: number; registeredCcrs: ReadonlySet<string>; errors: string[]
}
export function validatePlan(plan): { errors: string[]; warnings: string[]; tasksById: Map<string, Task> }   // .plan rules + V1–V10
export function renderTracker(plan): string            // .plan/TRACKER.md (+ "Active in .tasks" when non-empty)
export function renderTasksTracker(plan): string       // .tasks/TRACKER.md, D-01 §2 sections 1–9 + §10 (D-11)
export function checkPlan(opts?: { root?: string; write?: boolean }): { errors: string[]; warnings: string[]; stale: string[] }
// CLI: node scripts/check-plan.mjs [--write] [--check-trackers]
```

## Instructions
1. **Claim.** Claim this task per PROTOCOL §5. It touches `.plan/TRACKER.md` and the five `.plan` task files, all maintained on `main` by plan commits. Do the claim itself with `node .tasks/tracker.mjs --write` (the stand-alone tracker still exists).
2. **Round-trip test first.** In the worktree, add the fixture helpers and the round-trip case: `renderTasksTracker(loadPlan(fixture))` must equal `.tasks/tracker.mjs`'s `renderTracker` on the same fixture. It fails until the code is moved.
3. **Move the rules.** Move `loadTasksRoot`, `validate` (V1–V10), `waves`, `criticalPath`, `eligible` and the renderer from `.tasks/tracker.mjs` into `check-plan.mjs`. Adapt them to the union `tasks` array, and keep the `.plan` behaviour unchanged. Run `pnpm vitest run tests/check-plan.test.ts`: every existing case passes unchanged, plus the round-trip case.
4. **Add the V1–V10 fixture cases and the tracker cases** listed under Deliverables.
5. **Real repository, before the edges.** `node scripts/check-plan.mjs` → exit 0 over the real repository, with the same warnings `node .tasks/tracker.mjs` gives plus the existing `.plan` warnings. `diff <(node scripts/check-plan.mjs --write >/dev/null; cat .tasks/TRACKER.md) <(git show HEAD:.tasks/TRACKER.md)` → empty.
6. **Edges.** Add the cross-root `depends_on` entries to the five `.plan` task files. Run `node scripts/check-plan.mjs` → exit 0 (no cycle, all resolve). `git diff .plan/TRACKER.md` after `--write` must show changes only in those five rows' Depends-on cells.
7. **Process documents.** Write PROTOCOL §14 and the §2/§5/§8 edits, the DISPATCH edits and the `.tasks/README.md` edits.
8. **Delete the stand-alone tracker.** Delete `.tasks/tracker.mjs` and the round-trip test case, in the same commit. `rg -n 'tracker\.mjs' .tasks .plan scripts tests` → no match, except in D-01/D-10, which are historical decision text and stay unedited.
9. **Gates.** `pnpm check` in the worktree, including step 10 plan-lint. Then `node scripts/check-plan.mjs --check-trackers` on the branch after `--write` → exit 0.

## Tests replaced (deleted / moved)
- **New at the interface:** the V1–V10, tracker and stale cases in `tests/check-plan.test.ts`, all through `checkPlan`, `renderTracker` and `renderTasksTracker`.
- **Deleted:**
  - `.tasks/tracker.mjs` itself;
  - the temporary round-trip case, which only proves the move lost nothing and becomes waste once the source is gone.
- **Kept unchanged (regression guards):** every existing case in `tests/check-plan.test.ts` (`:47-104`). Case `:65` ("warns without failing when active tasks touch the same path") must still pass.

## Acceptance criteria
- [x] `pnpm vitest run tests/check-plan.test.ts` → all passed, including at least one case per rule V1–V10 and the tracker and stale cases.
- [x] `node scripts/check-plan.mjs` → exit 0 on the branch. Its task count equals the `.plan` count plus the `.tasks` count (274 + 78 at planning time).
- [x] `node scripts/check-plan.mjs --write && git diff --stat .plan/TRACKER.md` → only the five edited rows differ from `main` (or the "Active in .tasks" section, if a `.tasks` task is active at merge time).
- [x] Tampering, each on a scratch copy of the repository (`cp -R`), must make `node scripts/check-plan.mjs` exit 1:
  - T-BUG-03 set `claimed` with an owner different from its fulfilled T-P4-12;
  - a `.plan` task edited to depend on T-TRK-EXIT while T-TRK-EXIT (transitively) depends on it;
  - the same CCR set in a `.plan` and a `.tasks` task.
- [x] `grep -n 'T-FLOW-EXIT' .plan/phases/P3-ownership/tasks/T-P3-EXIT-p3-exit.md`, and likewise for the other four edges → each present.
- [x] The federated loader reads H-13 as resolved: `node scripts/check-plan.mjs` prints no "waits on human gate H-13" warning, since T-PIPE-06 carries no gate after D-12, and a fixture task with `human_gate: H-13` is eligible in the rendered "Eligible now" section of a test tracker.
- [x] `grep -n '^## 14' .plan/PROTOCOL.md` → present, and `grep -n 'packages/tsir/src/index.ts' .plan/PROTOCOL.md` → present in §8. (PROTOCOL §14 already existed as "Machine resources", so the federation section is **§15**; see Deviations 1)
- [x] Regenerated artifacts (D-11): `grep -n 'Regenerated artifacts' .plan/PROTOCOL.md` → present in §8, and §9 names reviewer duty R4. `node -e 'import("./scripts/check-plan.mjs").then(m => console.log(m.REGENERATED.map((e) => e.glob).join("\n")))'` prints exactly the six globs of D-11, and a test asserts that each glob and generator appears in PROTOCOL §8's text.
- [ ] Deletion check: `test ! -e .tasks/tracker.mjs && ! rg -n 'tracker\.mjs' .tasks/README.md .plan scripts tests` → exit 0. (**NOT MET on purpose**: `.tasks/tracker.mjs` stays as a thin compatibility shim at the orchestrator's instruction; see Deviations 2)
- [x] `pnpm check` exits 0.

## Pitfalls
- **Stale-tracker errors would break every task branch.**
  - PROTOCOL §5: "`TRACKER.md` is edited only on `main`". PROTOCOL §6.2: the implementer sets `status: in-progress` *on the branch*.
  - So on every task branch, the front matter and the committed tracker disagree by design. If step 10 failed on a stale tracker, every branch's `pnpm check` would fail.
  - D-01 §2 asks for "exit 1 … on a stale tracker". PROTOCOL wins on conflicts (PROTOCOL preamble). So staleness is a warning by default and an error only under `--check-trackers`, which plan commits and reviewers use on `main`.
  - Record this deviation in the handoff, citing both texts.
- **Byte-identity of `.plan/TRACKER.md` is the proof that `.plan` behaviour did not change.** Render it before and after every refactor step, not only at the end.
- **The epic exits depend on these edges.** Before merging, check that no `.tasks` task depends (transitively) on a `.plan` phase exit. Otherwise the new edges create a cycle, and V3 reports it. Resolve such a cycle by removing the new edge and recording a PROTOCOL §10 finding, never by weakening V3.
- **`fulfils` targets.** V6 errors when a `.tasks` task is active but its target is held by another owner. At merge time T-BUG-03 and T-BUG-05 may be active, so check that their targets are claimed by the same owner.
- **Append-only list drift.** `APPEND_ONLY` in code and PROTOCOL §8 must say the same thing. Export the constant, and add a test asserting that each entry appears in PROTOCOL §8's text. The same holds for `REGENERATED` (D-11): never widen it here; the class is closed and a new glob needs a superseding decision.

## Out of scope
- Accepting any ADR: human-only. H-13 is already resolved (D-12); this task only reads its state.
- Filing tasks: this task only adds the edges D-01 §3 lists.
- Changing the DoD merge-gate numbering or adding a new check step: step 10 already runs `check-plan.mjs` (D-01 §2: "No new check-step").

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T05:15Z · impl-trk-01 · claimed → review
- Did: `scripts/check-plan.mjs` now loads both roots into one graph and validates `.plan` tasks (rules unchanged, plus the four `.tasks`-only fields forbidden) and `.tasks` tasks (V1–V10 moved verbatim from `.tasks/tracker.mjs`, same messages); exports `EPIC_ORDER`, `APPEND_ONLY`, `REGENERATED`, `compareTaskIds`, `renderTasksTracker`; `renderTracker` is unchanged apart from the conditional `## Active in .tasks` section; `checkPlan` writes both trackers and returns `stale`; CLI gains `--check-trackers`. `.tasks/tracker.mjs` is now a ~45-line shim over `loadPlan`/`validatePlan`/`renderTasksTracker` that prints the historical `tracker:` lines with the historical exit codes. Five `.plan` tasks got their cross-root edges (each with a handoff entry citing D-01 §3). PROTOCOL: §2 (both trackers, `--check-trackers`), §5 claim script (both trackers), §7 cheap gate set, §8 (append-only gains `packages/tsir/src/index.ts`, `.plan/GLOSSARY.md`, the DoD file path; new "Regenerated artifacts" block with the six-row table and R1–R5), §9 reviewer duty R4 and the fulfils-pair duty, new §15 "Federated task roots". DISPATCH implementer and reviewer prompts. `.tasks/README.md` (map, claim script, Tracking) and `.tasks/templates/TASK.md` (one checklist line). Tests: 74 new cases in `tests/check-plan.test.ts` (87 total).
- Acceptance:
  - `pnpm vitest run tests/check-plan.test.ts` → exit 0, 87 passed (the 13 existing cases unchanged and green)
  - `node scripts/check-plan.mjs` → exit 0, `396 tasks valid (2 warning(s))` = 280 `.plan` + 116 `.tasks`; the 2 warnings are the stale trackers (expected on a branch)
  - `node scripts/check-plan.mjs --write && git diff --stat .plan/TRACKER.md` → only the five edited rows' Depends-on cells plus the `## Active in .tasks` section (three `.tasks` tasks are active at this moment: T-TRK-01, T-FLOW-05, T-CHK-05); `.tasks/TRACKER.md` differs in 3 lines (header sentence, the two tracker rows of section 10). Both files were restored with `git checkout` and are NOT committed (PROTOCOL §5: trackers are edited only on `main`)
  - Tampering on `cp -R` scratch copies: T-BUG-03 claimed by agent-A while T-P4-12 claimed by agent-B → `check-plan` exit 1 (`active but fulfils T-P4-12 (claimed, owner agent-B)`); T-P0-01 depending on T-TRK-EXIT → exit 1 (`dependency cycle: T-P0-01 -> T-TRK-EXIT -> …`); CCR-EL-950 in T-P0-28 and T-BUG-01 → exit 1 (`duplicate ccr CCR-EL-950 (also T-P0-28)`), and the pre-change `tracker.mjs` printed the identical line
  - the five `grep -c '^depends_on:.*<id>'` edge checks → 1 each; `grep -n '^## 15' .plan/PROTOCOL.md` → 230; `packages/tsir/src/index.ts` in §8 → present; `Regenerated artifacts` in §8 → present; §9 names R4
  - `node -e 'import("./scripts/check-plan.mjs")…REGENERATED'` → exit 0, exactly the six D-11 globs; a test asserts each glob and generator is in §8's text, and each `APPEND_ONLY` entry too
  - H-13: `node scripts/check-plan.mjs` prints no human-gate warning; fixture tests: a `human_gate: H-13` task with a Resolved row is eligible and produces no warning, an unresolved H-14 warns and is not eligible
  - `pnpm check` → exit 0 (`run-check: all steps passed`), exactly 3 `KNOWN-FAILURE` lines (the `evaluate-decision.differential` baseline); Test Files 1 failed | 229 passed, Tests 3 failed | 7487 passed; no tracked file dirtied by the run
  - `node .tasks/tracker.mjs` (shim) on the branch → exit 1 `tracker: error: .tasks/TRACKER.md is stale` (the old tool behaved identically on any branch whose status flips were not regenerated); on a freshly written tracker → exit 0 `tracker: 116 tasks, 112 findings, 12 decisions valid`
- Tree: base 3e2e064b (the claim commit on main); the final tree is HEAD^{tree} of the commit carrying this entry
- Baseline-only: yes (3 known `evaluate-decision.differential` failures; no other failure)
- Probes: 80 mutations of `scripts/check-plan.mjs` (every V1–V10 clause, the cross-root dependency and cycle checks, the APPEND_ONLY and REGENERATED exemptions, gate reading, the Active section, both-tracker write, stale detection, `--check-trackers`, the section renderers): 80 killed, 0 survivors, after 15 first-round survivors got their tests (per-field V1 schema cases, filename prefix, epic README h1, ccr shape, plan-only vs crossing cycle classification, not-decided decision, dropped closers, Warnings section). Eight more mutations removed each cross-root edge from its `.plan` task file: 8 killed (test `orders the .plan phase exits after the epics that restore their ADRs`). Equivalence against the pre-change modules on the real repository: `.tasks` errors and warnings identical, `.plan` errors identical apart from the five now-resolvable edges, `.tasks/TRACKER.md` identical apart from the 3 intended text lines, `.plan/TRACKER.md` identical apart from the Active section
- Regenerated artifacts: both TRACKER files are regenerated only by the merger on `main` with `node scripts/check-plan.mjs --write`; expected diff listed above; the other four D-11 artifacts are untouched
- Flakes: none
- Evidence: scratch comparison scripts only (not committed); `pnpm check` log at `.tmp/check.log` in the worktree (untracked)
- Deviations:
  1. **PROTOCOL §15, not §14.** `.plan/PROTOCOL.md` already has `## 14. Machine resources (binding)` (and `.tasks/README.md` cites it), so the new "Federated task roots" section is §15. The acceptance `grep -n '^## 14'` matches the existing section; the test asserts `## 15. Federated task roots`. D-01/D-10 text that says "§14" is historical and was not edited. Accepted.
  2. **`.tasks/tracker.mjs` is not deleted; it is a compatibility shim** (orchestrator instruction: in-flight agents and about 100 task files still run `node .tasks/tracker.mjs`). Consequences: the acceptance lines "`test ! -e .tasks/tracker.mjs`" and "`rg tracker\.mjs` → no match" are knowingly unmet, and the temporary round-trip test case was not committed (the old module no longer exists to compare against; I proved equivalence ad hoc, see Probes, and the shim has its own tests). **Follow-up to file:** delete the shim once no task file, prompt or README cites it.
  3. **`.tasks/TRACKER.md` text changed in 3 lines** (the header sentence now names `scripts/check-plan.mjs`; the two rows for the trackers in section 10 name `node scripts/check-plan.mjs --write` and the `--check-trackers` gate). Byte-identity with the old renderer holds for everything else.
  4. **CLI behaviour changes (all explicit in the task):** `check-plan.mjs --write` now also writes `.tasks/TRACKER.md`; the task count in `check-plan: N tasks valid` is 396 (both roots); a stale tracker prints a `check-plan: warning:` line by default (2 extra warning lines on every task branch) and is an error only with `--check-trackers`. This follows PROTOCOL over D-01 §2 ("exit 1 on a stale tracker"): PROTOCOL §5 forbids editing a tracker on a branch and §6.2 flips `status` on the branch, so an error would fail every branch's `pnpm check`. `main()` and the shim's `main()` also take an optional root for tests.
  5. **Shim contract.** `node .tasks/tracker.mjs` and `--write`/`--check` keep their exit codes and output text for valid, stale, invalid and unknown-argument states; it reports only `.tasks`-owned errors and warnings, as before (a broken `.plan` task does not fail it).
  6. **`.tasks/templates/TASK.md` added to `touches`** (PROTOCOL §6.3): its acceptance checklist line cited `.tasks/tracker.mjs`. No open `.tasks` task lists it (V8 passes).
  7. No CCR: the task changes no `spec/` file; no new check step and no DoD row (step 10 already runs `check-plan.mjs`); no spawning test (everything runs in-process), so `SPAWNING_TESTS` is unchanged.
- Open:
  - **To file:** the follow-up that deletes the shim (see Deviation 2), after the cited task files and prompts stop using it.
  - **Merger duty:** on `main`, run `node scripts/check-plan.mjs --write` and commit **both** `.plan/TRACKER.md` and `.tasks/TRACKER.md` in the merge commit; then `node scripts/check-plan.mjs --check-trackers` must exit 0.
  - **Transition risk:** an agent still following the pre-change §5 claim script (`git commit -- <task-file> .plan/TRACKER.md`) will now also leave `.tasks/TRACKER.md` modified in the primary checkout after `check-plan --write`. Harmless to the commit itself (explicit paths), but the file must be committed by the next claim or merge; tell active agents to commit both trackers.
  - Programme-level: while `.plan/TRACKER.md` lists "Active in .tasks", its Touches column is long (full `touches` lists); intentional, so `.plan` agents can see the overlap.
- Next: reviewers: run `node scripts/check-plan.mjs --check-trackers` on `main` after the merge; `.plan` agents read the "Active in .tasks" section of `.plan/TRACKER.md` before claiming; use `node scripts/check-plan.mjs` in new text.

### 2026-10-05T05:30Z · reviewer-trk01 · review → done
- Verdict: **approved**, with one reviewer commit (10 mutation-pinning tests, `tests/check-plan.test.ts` 87 → 91) and two rulings below.
- Read: federation logic (cross-root id and CCR uniqueness, dependency resolution in both directions, the plan-only cycle precedence, the union cycle, V6 owner pairing, V8 exemptions, V10 fulfiller leniency, gate reading), `.tasks/tracker.mjs` shim, PROTOCOL §2/§5/§8/§9/§15, DISPATCH, README. No defect found in the implementation.
- Acceptance re-run on the rebased tree (194d9a9b + 2 commits):
  - `pnpm vitest run tests/check-plan.test.ts` → exit 0, 91 passed
  - `node scripts/check-plan.mjs` → exit 0, 397 tasks valid (280 `.plan` + 117 `.tasks`), 2 stale-tracker warnings on the branch; `--check-trackers` → exit 1 on the branch (stale by design), exit 0 on a freshly written scratch copy
  - the five edge greps, `^## 15`, `packages/tsir/src/index.ts`, `Regenerated artifacts`, R4 → all present; `REGENERATED` prints exactly the six D-11 globs
  - tamper on scratch copies: owner mismatch T-BUG-03/T-P4-12 → exit 1; cycle through T-TRK-EXIT → exit 1; duplicate CCR across roots → exit 1 (`duplicate ccr CCR-EL-950 (also T-P0-28)`)
  - 10 old-vs-new tamper cases (old = `main` tracker and check-plan, new = branch shim and check-plan): duplicate id, missing dependency, dependency cycle, bad status, V8 overlap, unresolved human gate, stale tracker, malformed front matter, fulfils owner mismatch, unknown argument. The shim printed the same first error line and exit code as the old tracker in all ten; the new `check-plan` exits 1 for each `.tasks` error where the old one exited 0 (it did not see `.tasks`), and `.plan` behaviour is unchanged. Extra cross-root probes (a `.plan` task depending on a `.tasks` task that depends back, a done `.plan` task on a todo `.tasks` task, a plain `.plan` field, an unknown epic directory) all exit 1
  - `.plan/TRACKER.md` old vs new on the same inputs: only the five Depends-on cells and the `## Active in .tasks` section; `.tasks/TRACKER.md`: the three intended text lines plus the status flips of this branch
- Gate: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; vitest above. Full `pnpm check` on the rebased tree (scripts/** changed, so required): exit 0, `run-check: all steps passed`, exactly 3 `KNOWN-FAILURE` lines (`evaluate-decision.differential`), Test Files 1 failed | 229 passed, Tests 3 failed | 7491 passed, 9 min 7 s wall, load average 6 to 10. The first attempt failed step 82-lean-seam only because the reviewer's own scratch copies were under `.tmp/` inside the worktree (the seam scan walks `.tmp`); they were moved out and the run repeated, not a defect of the branch.
- Mutations (reviewer-authored, not the implementer's 80): 46 on `scripts/check-plan.mjs` (cross-root lookup, union, id and CCR duplicates, plan-vs-union cycle, done-depends rules, V6 owner, status, dropped, prerequisite closure, V8 direction and exemptions, V9, V10 skip and leniency, gate reading, eligibility, glob semantics, exemption lists, both-tracker write, write-on-error, stale vs strict, unknown argument, EXIT exemption, T-TRK-EXIT closure, Active section, plan-only fields, superseded, relates, epic checks) plus 6 on the shim: 52 run, 43 killed first time, 9 survived. 2 survivors are equivalent mutants (each of the two redundant `isExempt` guards in V8). The other 7 were genuine test gaps (duplicate CCR inside `.tasks`; V10 fulfiller leniency widened; eligible-now for a task whose dependency is a done `.plan` task; fulfils-target-held hiding from eligible; the shim's `--check` flag, warnings and `.plan`-error isolation) and are pinned by the reviewer commit: re-run, all 7 killed. Final: 52 run, 50 killed, 2 equivalent, 0 other survivors.
- Rulings on the deviations:
  1. **§15 instead of §14: accepted.** §14 exists (Machine resources); the only effect is that the acceptance grep `^## 14` is satisfied by the old section, and the test pins `## 15`.
  2. **Shim instead of deletion: accepted as a recorded amendment, not as compliance.** The literal acceptance line (`test ! -e .tasks/tracker.mjs && ! rg tracker\.mjs …`) is unmet and stays unticked. The intent of "replace, don't layer" (D-01 Open risks: tracker bootstrap drift) is met, because the shim contains no rule and no renderer: it calls `loadPlan`/`validatePlan`/`renderTasksTracker` and has its own tests, so it cannot drift. A mechanical rewrite is feasible but not safe now: `git grep tracker.mjs` finds 127 files, of which about 100 are task files of other epics (acceptance lines like "`node .tasks/tracker.mjs` exits 0"), 2 are reports of finished epics, 4 are decision records D-01/D-10/D-11/D-12 (historical, stay unedited per the task), and the handoff logs of done tasks are append-only history. Rewriting would touch the files of tasks claimed or in review now (T-CHK-05, T-FLOW-05), which PROTOCOL §11.1 forbids and which would conflict with their branches. Required follow-up: file a task (T-TRK-NN) that rewrites the live citations once no in-flight branch holds them, deletes the shim and its tests, and make `T-TRK-EXIT` depend on it so the deletion check is not lost.
  3. **`.tasks/TRACKER.md` three-line text change: accepted.** Verified by diff; only the header sentence and the two section-10 rows.
  4. **Stale tracker = warning by default: accepted** (PROTOCOL §5/§6.2 win). One caveat for the programme: check-step 10 runs `check-plan.mjs` without `--check-trackers`, so the PROTOCOL §8 table's "gate: check-step 10" is only literally true on `main` when a reviewer runs the flag; the old `tracker.mjs` was not in `pnpm check` either, so no gate was weakened. A task to make step 10 pass `--check-trackers` when `git branch --show-current` is `main` would close it.
  5. **`.tasks/templates/TASK.md` in touches: accepted** (no open `.tasks` task lists it).
- Baseline-only: yes
- Merge: ff-only into `main`, trackers regenerated with `node scripts/check-plan.mjs --write` and both committed in the merge commit; `node scripts/check-plan.mjs --check-trackers` → exit 0.

