---
id: T-TRK-01
title: "Federate `.tasks` into check-plan and pnpm check; order the .plan phase exits after the epics that restore their ADRs"
phase: TRK
lane: process
status: claimed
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
- [ ] `pnpm vitest run tests/check-plan.test.ts` → all passed, including at least one case per rule V1–V10 and the tracker and stale cases.
- [ ] `node scripts/check-plan.mjs` → exit 0 on the branch. Its task count equals the `.plan` count plus the `.tasks` count (274 + 78 at planning time).
- [ ] `node scripts/check-plan.mjs --write && git diff --stat .plan/TRACKER.md` → only the five edited rows differ from `main` (or the "Active in .tasks" section, if a `.tasks` task is active at merge time).
- [ ] Tampering, each on a scratch copy of the repository (`cp -R`), must make `node scripts/check-plan.mjs` exit 1:
  - T-BUG-03 set `claimed` with an owner different from its fulfilled T-P4-12;
  - a `.plan` task edited to depend on T-TRK-EXIT while T-TRK-EXIT (transitively) depends on it;
  - the same CCR set in a `.plan` and a `.tasks` task.
- [ ] `grep -n 'T-FLOW-EXIT' .plan/phases/P3-ownership/tasks/T-P3-EXIT-p3-exit.md`, and likewise for the other four edges → each present.
- [ ] The federated loader reads H-13 as resolved: `node scripts/check-plan.mjs` prints no "waits on human gate H-13" warning, since T-PIPE-06 carries no gate after D-12, and a fixture task with `human_gate: H-13` is eligible in the rendered "Eligible now" section of a test tracker.
- [ ] `grep -n '^## 14' .plan/PROTOCOL.md` → present, and `grep -n 'packages/tsir/src/index.ts' .plan/PROTOCOL.md` → present in §8.
- [ ] Regenerated artifacts (D-11): `grep -n 'Regenerated artifacts' .plan/PROTOCOL.md` → present in §8, and §9 names reviewer duty R4. `node -e 'import("./scripts/check-plan.mjs").then(m => console.log(m.REGENERATED.map((e) => e.glob).join("\n")))'` prints exactly the six globs of D-11, and a test asserts that each glob and generator appears in PROTOCOL §8's text.
- [ ] Deletion check: `test ! -e .tasks/tracker.mjs && ! rg -n 'tracker\.mjs' .tasks/README.md .plan scripts tests` → exit 0.
- [ ] `pnpm check` exits 0.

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
