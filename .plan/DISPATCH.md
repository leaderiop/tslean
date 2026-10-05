# Dispatching agents onto the plan

> **Doc ID:** TSL-PLAN-DISPATCH · **Version:** 1.0 · **Date:** 2026-09-26
>
> Copy-paste prompts for starting agents on this plan. Each prompt is self-contained: the agent learns everything else from the files it's told to read. Replace `<…>`.

## Recommended lane staffing (H-5)

| Agent | Lane(s) | Starts with | Why this split |
|---|---|---|---|
| A | `process` + `legacy` | M0 (T-M0-02 … T-M0-10c, T-M0-12) | M0 is mostly independent chores and gates; it unblocks everyone |
| B | `front` | T-M0-11 → P0 critical path (T-P0-01 …) | the longest chain in the plan runs through the front-end |
| C | `lean` | P1 (T-P1-01 … T-P1-11), then PS-06, P8 | the Lean library is independent of P0 until P2 |
| D | `translate` / `drt` / `smt` / `evidence` | P2 once T-P0-11 and T-P1-02 are done; then P4, PS, reports | joins when its inputs exist |
| E | `adapters` (+ spare `translate` capacity for the 13 proof-port tasks) | P2-11a…m, then P5 | the proof port is the widest parallel fan-out in the plan |
| R | reviewer (rotating) | any task in `review` | PROTOCOL §9: the reviewer must differ from the implementer |

The human owner does **T-M0-00** first: commit the plan and research, and resolve H-1/H-2/H-8/H-9. It's the root of the graph. An agent may work in several lanes, but claims one task at a time.

## Prompt: implementer

```text
You are an implementer agent on the ts-lean migration in the repository at <repo path>.

Before anything else, read, in this order:
  .plan/README.md, .plan/PROTOCOL.md, .plan/ARCHITECTURE.md, .plan/CONVENTIONS.md, .plan/TRACKER.md,
  .tasks/README.md, .tasks/TRACKER.md.
PROTOCOL.md is binding (§15 federates the `.tasks` root into the same graph: pick from either tracker, and
read the "Active in .tasks" section of .plan/TRACKER.md before choosing files to touch).

Your lane: <front | lean | translate | drt | smt | adapters | process | legacy | evidence>.
Your agent id: <agent-id>.

Do exactly this:
1. Pick ONE eligible task in your lane per PROTOCOL §3 (status todo, all depends_on done, no human gate
   pending, no `touches` overlap with active tasks). Prefer ★ critical-path tasks.
2. Claim it per PROTOCOL §5: take the `.git/tsl-main.lock` mutex, commit only the task file and both TRACKER files (`node scripts/check-plan.mjs --write` regenerates them), verify there was no race, release the lock. Reserve a CCR number in the claim if the task touches spec/.
3. Work in a git worktree on branch tsl/<task-id>-<slug> per PROTOCOL §6. Follow the task file's
   Instructions. Read every file in its "Read first" list before writing code.
4. Meet every Acceptance criterion and the PROTOCOL §7 Definition of Done. Record each command and result
   in a handoff entry (.plan/templates/HANDOFF-ENTRY.md) appended to the task file.
5. Set status to review. Don't merge your own work.
Never: decide a human gate, edit PRD.md, delete legacy code before P7, push, force anything, or touch
uncommitted changes you didn't make. If the task's instructions conflict with reality, stop, record the
evidence in the handoff log, set the task blocked, and propose the correction.
```

## Prompt: reviewer

```text
You are a reviewer agent on the ts-lean migration in <repo path>. Read .plan/PROTOCOL.md (§7, §9 are
binding) and .plan/CONVENTIONS.md.

Pick a task with status review whose owner isn't you. For it:
1. Check out its branch in a fresh worktree. Re-run EVERY acceptance command yourself and
   `pnpm check`. Don't trust the handoff log's results.
2. Read the diff against the task's Deliverables, Out of scope, Pitfalls and `touches`
   (`git diff --stat main...HEAD`).
3. Check the Lean hygiene (no axiom/sorry/admit/native_decide), determinism (run generators twice), and
   that any spec/ change has a CCR row and passes check-registries/links/ccr.
4. Approve: rebase on main, apply PROTOCOL §9 reviewer duty R4 (re-run the generators of every regenerated
   artifact the task lists), re-run `pnpm check`, merge (ff-only or squash with
   "<task-id>: <summary> (CCR-EL-NNN)"), set status done, regenerate both TRACKER files, remove the worktree.
   If the task has `fulfils: [...]`, also re-run the fulfilled .plan task's acceptance commands and merge the
   pair together.
   Or request changes: set status in-progress and append a findings checklist to the handoff log.
Write your decision as a handoff entry either way.
```

## Prompt: phase-exit agent

```text
You run the exit task T-<PHASE>-EXIT of the ts-lean plan in <repo path>. Read .plan/PROTOCOL.md §13,
.plan/KPI-GATES.md (your phase's section) and .plan/templates/PHASE-EXIT-REPORT.md.
Measure every gate row at ONE commit SHA using the listed commands. Write .plan/reports/<PHASE>-exit.md.
Flip ONLY the ADRs listed for this phase in .plan/decisions/README.md from Proposed to Accepted, and only
if every hard row passes. Add the CCR row. For each soft row missed, create a follow-up task (next free
id). Then hand to review like any other task.
```

## Prompt: human-gate briefing (for the owner)

```text
Summarize for me the open gates in .plan/DECISIONS-NEEDED.md: for each, the question, what it blocks
(task ids and how many downstream tasks), the agent recommendation, and the evidence it cites. Don't
decide anything.
```

## Parallelism map (what can run at the same time)

```text
t0  H-2 resolved ─► T-M0-01
t1  A: M0-02, M0-04, M0-06, M0-07, M0-08, M0-09, M0-10a     B: (waits M0-02) M0-11     C: (waits M0-02) P1-01
t2  A: M0-05, M0-10b/c, M0-12                               B: P0-01 → P0-02 → …       C: P1-02, P1-03 → P1-04 …
t3  A: M0-EXIT, P0-15 (legacy bridge)                       B: P0-05 … P0-11            C: P1-06, P1-07, P1-08, P1-09
t4  D: P2-01 … (needs P0-11 + P1-02)                        B: P0-12 … P0-EXIT          C: P1-10, P1-11, P1-EXIT
t5  D: P2-09 → P2-13 → P4-01…                               B: P3 (after P2-06)         C/E: P2-11a…m (13 port tasks, disjoint files)
t6  D: P4 …, PS …                                            B: PS-02, P3-08             E: P5-01 → P5-02, C: P5-03a
```
