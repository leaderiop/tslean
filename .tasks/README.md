# `.tasks/` — the architecture-deepening programme

> **What this is.** This directory plans the resolution of everything the architecture review of 2026-09-30 found: 11 deepening candidates (C01–C11) and 4 confirmed bugs (B1–B4), plus the findings the decision records added. It is a **federated task root of the `.plan/` system** (D-01), not a second plan. It uses the same protocol, the same claim lock, one dependency graph across both roots, and one CCR counter.
>
> **Binding order of authority:** `.plan/PROTOCOL.md` > the decision records in `decisions/` > the task files. When a task and a decision disagree, the decision wins. When a decision is wrong, follow PROTOCOL §10 and propose a superseding `D-NN`; never improvise.

## Map

```text
.tasks/
├── README.md                this file: map, epics, and what differs from .plan/PROTOCOL.md
├── FINDINGS.md              programme R1's finding register (T<n>, B<n>, C<cc>.<n>); every finding is closed by ≥1 task
├── FINDINGS-R2.md           programme R2's finding register (R<cc>.<n>); absent while R2 has no epic directory
├── TRACKER.md               generated view: never edit by hand
├── decisions/D-NN-*.md      binding design records (D-01 … D-12)
├── epics/<EPIC>/README.md   the epic: goal, findings, decisions, task graph, exit gate
├── epics/<EPIC>/tasks/T-<EPIC>-NN-<slug>.md
├── reports/                 <EPIC>-exit.md written by each T-<EPIC>-EXIT; FINAL.md by T-TRK-EXIT (programme R1)
└── templates/               TASK.md, DECISION.md
```

## Epics

The root holds **programmes** (PROTOCOL §15; the `PROGRAMMES` table of `scripts/check-plan.mjs`). Each has its own finding register, epics and exit, every epic belongs to exactly one, and a task's `findings` name ids of its epic's programme:

| Programme | Register | Exit | Epics |
|---|---|---|---|
| R1 | `FINDINGS.md` | `T-TRK-EXIT` | the 13 epics of the table below |
| R2 | `FINDINGS-R2.md` | `T-ARC-EXIT` | ARC, PAN, VERD, FORM, ORCL, CARR; dormant (no register, no exit) until the first of these epic directories is filed |

| Epic | Goal | Findings | Decision |
|---|---|---|---|
| [TRK](epics/TRK/README.md) | Fold `.tasks` into `check-plan.mjs` and `pnpm check`; order `.plan` phase exits after the epics that bring the code into line with their ADRs; close the programme | T1, T2 | D-01 |
| [BUG](epics/BUG/README.md) | The four confirmed bugs, each fixed with a regression test at a public interface the deepening keeps | B1–B4 | D-01 §4 (+ D-04, D-05, D-06, D-07) |
| [FLOW](epics/FLOW/README.md) | One home for flow positions: a field-role table and flow enumeration in `@ts-lean/tsir`, read by exactness, the translator's conversions and SMT | C01.* | D-02 |
| [REF](epics/REF/README.md) | One declaration reference graph for the whole program, keyed by declaration id | C02.* | D-05 |
| [BLT](epics/BLT/README.md) | One row per built-in, keyed by resolved origin, read by lowering, ownership and the translator | C03.* | D-03 |
| [VAL](epics/VAL/README.md) | A round-trip-safe tsl-value/0 codec that alone decides encodability | C04.* | D-04 |
| [NAME](epics/NAME/README.md) | One owner for the Lean spelling of any reference, with no global state | C05.* | D-05 |
| [RUN](epics/RUN/README.md) | One real-TS runner; SMT replay through a port, on the real TS **and** the Lean oracle | C06.* | D-06 |
| [PIPE](epics/PIPE/README.md) | One pipeline module under every CLI command; the Lean toolchain behind a seam with two adapters, in the dependency-free leaf module `packages/cli/src/lean/` (H-13 rejected: no seventh package) | C07.* | D-07, D-12 |
| [CLAIM](epics/CLAIM/README.md) | One claim-level judgement; TESTED and ASSUMED producers; the combined per-property report | C08.* | D-08 |
| [CHK](epics/CHK/README.md) | `tsapi.ts` becomes the checker adapter ADR-EL-003 describes; a detached-mapping mode for the type mapper | C09.* | D-09 |
| [OUT](epics/OUT/README.md) | The translator returns per-declaration outcomes behind one `translate()` interface | C10.* | D-05 |
| [SRC](epics/SRC/README.md) | One value-sources module shared by the ownership analyses | C11.* | D-09 |

## Working a task

The claim, worktree, review and merge steps are exactly `.plan/PROTOCOL.md` §3–§9 (lock and holder rules: §11 rules 8–9; review order and the single full run: §9; machine limits: §14). Substitute the task path. One command, `node scripts/check-plan.mjs --write`, regenerates **both** `.plan/TRACKER.md` and `.tasks/TRACKER.md`, and every plan commit on `main` (claim, filing, merge, status change, stale-claim reclaim) commits both by explicit path and needs `node scripts/check-plan.mjs --check-trackers` to exit 0 afterwards; a plan commit that skips it makes the next `pnpm check` on `main` fail (check-step 10). Never edit either tracker on a task branch. Every snippet below is run as a script, never pasted into a long-lived interactive shell (see §5 of `.plan/PROTOCOL.md`). The claim:

```sh
# from the PRIMARY checkout, never from a worktree
until mkdir .git/tsl-main.lock 2>/dev/null; do sleep 2; done
# record the holder
echo "<your-id> claim $(date +%s)" > .git/tsl-main.lock/owner
git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "git switch main failed: clean or stash the primary checkout, then redo from the top"; exit 1; }
grep -q '^status: todo$' .tasks/epics/<EPIC>/tasks/<id>-*.md || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "not claimable: the task is not status todo (claimed by someone else, or the id is wrong)"; exit 1; }
# edit ONLY the task file (status: claimed, owner, claimed_at, ccr if spec/ changes)
# if the task has a fulfils list (fulfils: [T-…]), set that .plan task to claimed with the SAME owner in the same commit
# regenerates both trackers
node scripts/check-plan.mjs --write
git commit -m "plan(claim): <id> <title> [<your-id>]" -- <task-file> [<fulfilled .plan task file>] .plan/TRACKER.md .tasks/TRACKER.md
# must exit 0
node scripts/check-plan.mjs --check-trackers
# release only a lock you created, and never remove a lock another agent holds
rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock
git worktree add ../tsl-<id> -b tsl/<id>-<slug> main
```

The merge (the reviewer, after the full run of PROTOCOL §9; the branch already carries `status: done` and the handoff entry, edited in the worktree; for a `fulfils` pair both tasks are `done` and merge together):

```sh
# from the PRIMARY checkout
until mkdir .git/tsl-main.lock 2>/dev/null; do sleep 2; done
echo "<your-id> merge $(date +%s)" > .git/tsl-main.lock/owner
git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "git switch main failed: clean or stash the primary checkout, then redo from the top"; exit 1; }
git merge --ff-only tsl/<id>-<slug> || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "ff-only failed: rebase onto main and redo the §9 step 5 checks"; exit 1; }
# regenerates both trackers
node scripts/check-plan.mjs --write
git commit -m "<id>: regenerate both trackers (done)" -- .plan/TRACKER.md .tasks/TRACKER.md
# must exit 0 on the merge result
node scripts/check-plan.mjs --check-trackers
rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock
```

Filing a gap you discovered (a plan commit on `main`, never on your task branch; PROTOCOL §6 step 5): create the task file from `templates/TASK.md` (next free number in its epic, `status: todo`), add the finding row to the register of the epic's programme (`FINDINGS.md` for R1, as in the snippet; `FINDINGS-R2.md` for R2), list the task in `epics/<EPIC>/README.md`, add it to the `depends_on` of `T-<EPIC>-EXIT`, then, under the same lock:

```sh
# regenerates both trackers
node scripts/check-plan.mjs --write
# a new file must be added by path first (see the sentence after this block)
git add <new task file>
git commit -m "plan(tasks): <what you filed> [<your-id>]" -- <new task file> .tasks/FINDINGS.md .tasks/epics/<EPIC>/README.md .tasks/epics/<EPIC>/tasks/T-<EPIC>-EXIT-*.md .plan/TRACKER.md .tasks/TRACKER.md
# must exit 0
node scripts/check-plan.mjs --check-trackers
```

`git commit -- <path>` rejects an untracked path, which is why the new task file is added by path first.

A stale-claim reclaim is the same shape (PROTOCOL §5): edit the task file (the `stale-claim released by <id>` entry, `status: todo`, `owner: null`, `claimed_at: null`), `--write`, commit the task file and both trackers by path, `--check-trackers` exits 0, then claim as above.

## What differs from `.plan/PROTOCOL.md` (D-01)

| Topic | `.tasks` rule |
|---|---|
| Ids | `T-<EPIC>-NN` (two digits, optional letter), plus `T-<EPIC>-EXIT`. `phase` holds the epic code. |
| Extra fields | `decision` (≥1 decided D-NN), `findings` (≥1 finding id except in EXIT tasks), `fulfils` (.plan tasks delivered by this task), `relates` (informational). |
| `priority` | `critical-path` = soundness-bearing: a miss is a silent wrong translation, a false claim level, or a spurious or missed DRT divergence. `normal` = structural. |
| Shared files | Two open `.tasks` tasks that touch the same file (other than an append-only or regenerated one) **must** be ordered by `depends_on` (V8). The order is decided in the plan, not by whoever claims first. |
| Regenerated artifacts (D-11) | Files a generator writes and a `pnpm check` gate checks for staleness: `fixtures/golden/tsir/**`, `lean/TsLeanCorpus/**` + `lean/TsLeanCorpus.lean`, `packages/cli/test/golden/corpus.report.digest.json`, and both TRACKER files. A task lists one in `touches` when it changes it and names the generator in its acceptance. They never force an ordering edge (like append-only files). After rebasing, the reviewer re-runs the generators (TSIR goldens → Lean corpus → digest) and requires a handoff justification for every change in the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`). Never hand-edit them; the class is closed. The DRT mutation report `.reports/tsl/drt/mutation.json` is **not** in it (D-22): it is exclusive, so two open tasks that list it are ordered by `depends_on`, and a task that makes results stale (`node scripts/drt-mutation.mjs --check-fresh --scope program` exits 1) lists it before it starts the generator and commits the report of `node scripts/drt-mutation.mjs --jobs 3` on its final branch, which repeats only the stale results (D-35); every sample or partial run passes `--out` with a scratch path (PROTOCOL §8, rules M1 to M5; check-step 86). See `TRACKER.md` §10 for each artifact's generator and the open tasks that list it. |
| In-flight `.plan` claims | A `.tasks` task that touches a file of a claimed, in-progress or in-review `.plan` task must depend on it (V10). `.tasks` never edits those files and never re-claims those tasks, except under the PROTOCOL §5 stale-claim rule. |
| `fulfils` | Paired claim and paired merge. The reviewer also re-runs the `.plan` task's acceptance commands. If a `.plan` agent claims the target first, a plan commit converts the edge to `depends_on`. |
| Tests | Replace, don't layer. Each task lists new interface tests, deleted waste tests, and the regression guards that stay untouched. |
| Epic exits | `T-<EPIC>-EXIT` measures the decision's Verification section, runs the deletion check (`rg`), verifies that tests were replaced, appends new domain terms to `.plan/GLOSSARY.md`, and writes `reports/<EPIC>-exit.md`. |
| Programme exit | Each programme's exit closes it: it depends on every task that closes a finding of the programme's register, and proves every one of them closed. `T-TRK-EXIT` (R1) re-runs the architecture review over the touched areas, proves every R1 finding is closed and every `fulfils` target is done, and writes `reports/FINAL.md`. `T-ARC-EXIT` closes R2. |

## Tracking

`.tasks` is a federated root of the `.plan` check (PROTOCOL §15): one loader, one graph, one validator, two rendered trackers. `pnpm check` runs it (check-step 10).

- `node scripts/check-plan.mjs` validates both roots: schema, ids, dependencies across the roots, cycles, decisions, finding coverage per programme (V5), `fulfils`, shared-file ordering (V8), active overlaps (V9), in-flight waits (V10), file-granular `touches` (V11), citations of the deleted tracker script (V12). It exits 1 on any error. A stale tracker (either file) is a warning, because a task branch flips its own status and PROTOCOL §5 forbids editing a tracker there. In `pnpm check`, check-step 10 uses the strict form only when the current branch is `main`, so a task branch is advisory; `TSL_CHECK_TRACKERS=1` forces the strict form (a detached worktree of `main`, such as a sentinel's, needs it) and `TSL_CHECK_TRACKERS=0` the advisory one.
- `node scripts/check-plan.mjs --check-trackers` is the same check with a stale tracker as an error. Plan commits and reviewers run it on `main`, on the merge result after `--write` (a task branch's trackers are stale by design, so the strict form exits non-zero there until the merge).
- `node scripts/check-plan.mjs --write` regenerates [`TRACKER.md`](TRACKER.md) (totals and % done per epic with its programme, **eligible now**, external waits on `.plan`, the fulfils ledger, findings coverage grouped by programme, waves, the critical path, per-epic tables, warnings, regenerated artifacts) and `.plan/TRACKER.md` (which gains an "Active in .tasks" section while a `.tasks` task is claimed, in progress or in review). Nothing is written while there are errors.
- The former stand-alone tracker script of this directory is deleted (T-TRK-10). V12 rejects a citation of it in live text; `SHIM_CITATION_EXEMPT` in `scripts/check-plan.mjs` lists the historical text that may keep one.
