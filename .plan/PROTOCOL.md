# Agent working protocol (binding)

> **Doc ID:** TSL-PLAN-PROTOCOL · **Version:** 1.0 · **Date:** 2026-09-26
>
> Any agent (or human) contributing to the ts-lean plan follows this protocol. It exists so that several agents can work in parallel **without** double work, broken `main`, silent scope changes, or unverifiable "done" claims. When this protocol and a task file disagree, **this protocol wins**. When this protocol and the repo's own process ([`.harness/`](../.harness/README.md), [`spec/process/definitions-of-done.md`](../spec/process/definitions-of-done.md)) disagree, **the repo process wins**, and you report the conflict in your handoff entry.

---

## 1. Roles

| Role | Who | May | May not |
|---|---|---|---|
| **Implementer** | any agent that claims a task | change files listed in the task's `touches` (plus its own task file, `TRACKER.md` and the spec registers the task names) | decide anything in [DECISIONS-NEEDED.md](DECISIONS-NEEDED.md); edit `PRD.md`; delete legacy code before P7; push to a remote |
| **Reviewer** | a *different* agent than the implementer | re-run acceptance, request changes, approve, merge | approve their own work |
| **Human owner** | the repository owner | resolve human gates (H-*), approve PRD/ADR/licensing/rename decisions, push, allocate staffing | — |

## 2. Source of truth and the tracker

- **The task file's YAML front matter is the source of truth** for status, owner and dependencies.
- [`TRACKER.md`](TRACKER.md) is a **generated view** of the `.plan` tasks; [`../.tasks/TRACKER.md`](../.tasks/TRACKER.md) is the generated view of the `.tasks` root (§15). One command, `node scripts/check-plan.mjs --write`, regenerates **both** (only when there are no errors). `node scripts/check-plan.mjs` reports a stale tracker as a warning; `node scripts/check-plan.mjs --check-trackers` makes it an error, and plan commits and reviewers run that form on `main`. On a task branch the trackers are stale by design (the branch flips the task's status and §5 forbids editing a tracker there), which is why the default is a warning. **The gate** is check-step 10 of `pnpm check`: it passes `--check-trackers` when the current branch (`git rev-parse --abbrev-ref HEAD`) is exactly `main`, and runs the advisory form on every other branch, including a detached HEAD. `TSL_CHECK_TRACKERS=1` forces the strict form and `TSL_CHECK_TRACKERS=0` the advisory one, on any branch; any other value leaves the branch rule in force. A task branch is therefore advisory, and a stale tracker fails only on `main` (or under `=1`).
- Task IDs are **permanent**. Never renumber, never reuse. New tasks take the next free number in their phase (e.g. `T-P0-23`). Dropped tasks keep their file, with `status: dropped` and a reason in the handoff log.

### Front-matter schema

```yaml
---
id: T-P0-04                 # T-<phase>-<NN>[<letter>][-F<k>], unique, equals the filename prefix (-F<k> = frontier slice of T-<phase>-<NN>)
title: "Declaration-origin resolver and library model registry"
phase: P0                   # M0 | P0 | P1 | P2 | P3 | P4 | PS | P5 | P6 | P7 | P8 | P9 | P10 | P11 | P12 | P13 | P14 | P15
lane: front                 # process | front | lean | translate | drt | smt | adapters | evidence | legacy
status: todo                # see §4
owner: null                 # agent/session id while claimed … review
claimed_at: null            # ISO date-time when claimed
size: M                     # S ≤ ½ day · M 1–2 days · L 3–5 days (split anything bigger)
priority: critical-path     # critical-path | normal
depends_on: [T-P0-03]       # all must be `done` before claiming
human_gate: null            # H-n if a human decision is required first
touches:                    # every path the task is expected to create/modify (globs allowed outside the §5.1 directories)
  - packages/front/src/origin.ts
hub_exclusive: []           # §8.1 hubs this task holds exclusively (renames, moves, signature changes); absent or [] = shared
kpis: [TSL-M3]              # KPIs this task moves (see KPI-GATES.md / .research/09-kpis.md)
adrs: [ADR-EL-005]          # ADRs this task implements
evidence: [EV-18]           # evidence-log entries that justify it
ccr: null                   # CCR-EL-NNN reserved in the claim commit if the task will change spec/ (§8)
---
```

## 3. Picking a task (eligibility)

A task is **eligible** when **all** of these hold:

1. `status: todo`;
2. every id in `depends_on` has `status: done`;
3. `human_gate` is `null` or the gate is marked **Resolved** in [DECISIONS-NEEDED.md](DECISIONS-NEEDED.md);
4. none of its `touches` paths overlaps a `touches` path of any task currently `claimed` / `in-progress` / `review`, judged on the task files **as they are on `main`**. Those are the only authoritative `touches` (§5.1, §6 step 3). The exceptions are: (a) the **append-only files** of §8, merged by rebasing; (b) the **regenerated artifacts** of §8; (c) a **shared hub** of §8.1 while its holder count stays within the cap. A `todo` task whose `touches` still holds a glob in a §5.1 directory is judged on the files its claim will name: the orchestrator may start its claim, and the claim fails if the narrowed list overlaps outside (a)-(c). (Amended 2026-12-15, [D-19](../.tasks/decisions/D-19-touch-granularity-and-hubs.md).)

Among eligible tasks, prefer: (a) `priority: critical-path`, then (b) the lowest phase, then (c) the lane you already worked in (context reuse).

## 4. Status machine

```text
            claim                start work               acceptance met
  todo ───────────────► claimed ───────────► in-progress ───────────────► review
   ▲  ▲                    │                   │    ▲                      │   │
   │  │  release/stale     │                   │    │ changes requested    │   │ approved
   │  └────────────────────┘                   │    └──────────────────────┘   ▼
   │                                           │                              done
   │     unblocked            blocked (reason) │
   └──────────────────── blocked ◄─────────────┘
                                                    needs-human: waiting on H-n
                                                    dropped: never done (reason logged)
```

| Status | Meaning | Required fields |
|---|---|---|
| `todo` | Not started | — |
| `claimed` | Reserved by an owner, work not yet begun | `owner`, `claimed_at` |
| `in-progress` | Being implemented on a branch | `owner` |
| `blocked` | Can't proceed; the reason and the unblocking condition are in the handoff log | `owner` (keeps it) |
| `needs-human` | Waiting on a human gate (`human_gate: H-n`) | `human_gate` |
| `review` | Implementer believes all acceptance criteria are met; waiting for a reviewer | `owner` |
| `done` | Reviewed, merged into `main`, acceptance re-verified by the reviewer | — |
| `dropped` | Won't be done; the reason is logged; dependents are re-planned | — |

## 5. Claiming (the lock)

Git on `main` is the lock. In the **primary checkout** (not a worktree):

```sh
# atomic mutex for ANY mutation of main
until mkdir .git/tsl-main.lock 2>/dev/null; do sleep 2; done
# record the holder (§11 rule 8)
echo "<agent> claim $(date +%s)" > .git/tsl-main.lock/owner
git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "git switch main failed: clean or stash the primary checkout, then redo from the top"; exit 1; }
grep -q '^status: todo$' <task-file> || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "not claimable"; exit 1; }
# edit ONLY the task file: status: claimed, owner, claimed_at, and ccr (the next free CCR-EL-NNN) if it will touch spec/
# regenerates BOTH trackers (.plan/TRACKER.md and .tasks/TRACKER.md)
node scripts/check-plan.mjs --write
git commit -m "plan(claim): <task-id> <title> [<your-id>]" -- <task-file> .plan/TRACKER.md .tasks/TRACKER.md
git show HEAD~1:<task-file> | grep -q '^status: todo$' || echo "RACE: revert your claim and re-pick"
# must exit 0 before you release the lock (both trackers fresh)
node scripts/check-plan.mjs --check-trackers
# release only a lock you created
rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock
```

Every shell snippet in this protocol and in `.tasks/README.md` is run as a script (`bash -c '...'`, `zsh -c '...'`, or a saved file), never pasted into a long-lived interactive shell: `exit 1` in a guard would close that shell, and an interactive zsh without `interactive_comments` treats a `#` comment as arguments (a parse error on a guard line, a backticked comment executed).

- Commit **explicit paths only** (`git commit -- <paths>`). Never `git add .plan/`, which would stage another agent's half-made edits (review B2).
- The lock `.git/tsl-main.lock` also protects **every** other mutation of `main`: merges, status flips, TRACKER regeneration. Hold it for seconds, not minutes.
- `.plan/TRACKER.md` and `.tasks/TRACKER.md` are edited **only on `main`** (claim, filing, merge, status and stale-claim commits), never on task branches.
- **Every plan commit on `main` regenerates both trackers.** A claim, a filing (§6 step 5), a merge (§9), a status change and a stale-claim reclaim each run `node scripts/check-plan.mjs --write` and commit **both** `.plan/TRACKER.md` and `.tasks/TRACKER.md` by explicit path (`git commit -m "..." -- <the files you edited> .plan/TRACKER.md .tasks/TRACKER.md`); `node scripts/check-plan.mjs --check-trackers` must exit 0 afterwards. A plan commit that skips it leaves `main` stale, and the next `pnpm check` on `main` fails in check-step 10 (§2).
- **Stale claims:** re-claimable only if the task branch `tsl/<id>-*` has had **no commit** for `max(48 h, 2 × size)` (S = ½ d, M = 2 d, L = 5 d), checked with `git log -1 --format=%ct tsl/<id>-*`, or if no branch exists 48 h after `claimed_at`. Append a handoff entry `stale-claim released by <id>` on `main` first, as a plan commit under the lock with the snippet above: edit the task file (the entry, and `status: todo`, `owner: null`, `claimed_at: null`; a reclaimed `.tasks` task is edited the same way), run `node scripts/check-plan.mjs --write`, commit the task file plus `.plan/TRACKER.md` and `.tasks/TRACKER.md` by path (`plan(release): <task-id> stale-claim released by <id>`), and check `node scripts/check-plan.mjs --check-trackers` exits 0; then claim it with the snippet above.
- Claim **one task at a time** per agent, unless a task says it must be paired with another.

### 5.1 Touches granularity (owner-delegated panel decision, 2026-12-15, [D-19](../.tasks/decisions/D-19-touch-granularity-and-hubs.md))

- Under `packages/*/src/`, `lean/TsLean/`, `proof/` and `scripts/`, `touches` names **files**. A glob there is allowed only for a directory the task creates. A new file is listed by its intended path. Outside those directories, globs remain allowed for task-prefixed tests and fixtures (`packages/<pkg>/test/<slug>*.test.ts`, `packages/<pkg>/test/fixtures/<slug>*/**`) and for the §8 append-only and regenerated classes.
- New tests go into task-prefixed files. An edit to a shared test file (`types.test.ts`, `lower-expr.test.ts`, `local-builder-rebinding.test.ts`, …) is listed by name and counts as overlap.
- The filer derives the list from: (i) the files named in *Read first*, *Deliverables* and *Instructions*; (ii) the `packages/*/src` files changed by the nearest `done` precedent (`git diff --name-only` over its merged commits); (iii) the fan-out of a form change. A new TSIR kind or form adds `packages/tsir/src/schema.ts`, `version.ts` and `value.ts`, plus every consumer found by `grep -rln '<kind>' packages/*/src`.
- **Claim-time narrowing.** The claim commit replaces every remaining glob in those directories with its file list and says `touches narrowed` in its message. It also lists in `hub_exclusive:` any §8.1 hub the task will hold exclusively. §3 rule 4 is judged on the narrowed list. Narrowing needs no other approval.
- `node scripts/check-plan.mjs` V11 enforces this: such a glob is a warning on a `todo` task and an error on a `claimed`, `in-progress` or `review` task.
- **One-time migration (D-19).** The orchestrator, under the §5 lock, in a single `plan(amend)` commit before any claim under these rules:
  - for every task currently `claimed` / `in-progress` / `review`, sets its `touches` on `main` to the union of its `main` list, its branch task file's list, and `git diff --name-only main...tsl/<id>-*`. The two TRACKERs are excluded, and so is a `vitest.config.ts` change that only touches `SPAWNING_TESTS`;
  - at the same time, replaces an active task's §5.1 glob with concrete files only when the branch diff and the task's Instructions show the narrowed list covers the remaining work. T-P0-76: `packages/translate/src/{expr,scope,stmt,unknown-match}.ts`;
  - the reviewer prompt of each narrowed task names its narrowed list.

## 6. Doing the work

1. Create an isolated worktree and branch named after the task:

   ```sh
   git worktree add ../tsl-T-P0-04 -b tsl/T-P0-04-origin-registry main
   cd ../tsl-T-P0-04
   # each worktree needs its own node_modules
   pnpm install --offline --frozen-lockfile
   # and its own .lake build (first build is slow)
   ~/.elan/bin/lake build
   ```

   **Never run `pnpm check` in the primary checkout.** It rewrites tracked files (e.g. `.reports/data/extraction-dashboard.json`), which dirties `main` and blocks claims. Run it in your worktree.

2. Set `status: in-progress` in the task file on your branch. It's merged later.
3. Follow the task's **Instructions**. Stay inside `touches` as they are **on `main`**. **Before the first edit** of a path P that is not in them, work from the primary checkout:
   (a) take the §5 lock and check P against the `touches` (on `main`) of every task currently `claimed` / `in-progress` / `review`, with the exemptions of §3 rule 4;
   (b) if P is free, or is a §8.1 hub within its cap: add P to the task file on `main`, run `node scripts/check-plan.mjs --write`, commit `plan(amend): <id> touches +P (<reason>) [<your-id>]` with the task file and both trackers by path, check that `node scripts/check-plan.mjs --check-trackers` exits 0, release the lock, and only then edit P on the branch;
   (c) if an active task X holds P (and P is not a hub within its cap): do not edit P. Choose one: finish without it; or, in the same kind of plan commit, add X to `depends_on`, set `status: blocked` (unblocking condition: X `done`) and resume by rebasing onto `main` after X merges; or file a follow-up task that depends on both (§6 step 5).
   A `touches` edit made only on the task branch is void. On a rebase conflict in the `touches` block, `main`'s block wins. If a run of amendments adds more than 3 `src` files or a second package, log it as `estimate miss` in the handoff. If more than 30 % of a wave's tasks amend into a file another task holds, the orchestrator files wider in the next wave. (Amended 2026-12-15, D-19: `main` is the only authority for `touches`.)
4. Commit early and often, with messages `T-P0-04: <imperative summary>`.
5. If you discover missing work, **don't silently expand scope**. File it, add it to your `depends_on` if it blocks you, and log it. Filing is a plan commit on `main`, taken under the §5 lock from the primary checkout (never on your task branch, where a tracker must not change), and, like every plan commit on `main` (§5, §8), it regenerates and commits both trackers:

   ```sh
   # 1. create the new task file from the template (next free id in its phase or epic, status: todo)
   # 2. .tasks root only: add the finding row to .tasks/FINDINGS.md, list the task in the epic README under .tasks/epics,
   #    and add it to the depends_on of the epic EXIT task
   # regenerates BOTH trackers (.plan/TRACKER.md and .tasks/TRACKER.md)
   node scripts/check-plan.mjs --write
   # a new file must be added by path first (see the sentence after this block)
   git add <new task file>
   git commit -m "plan(tasks): <what you filed> [<your-id>]" -- <new task file> <every other file you edited in steps 1 and 2> .plan/TRACKER.md .tasks/TRACKER.md
   # must exit 0 before you release the lock
   node scripts/check-plan.mjs --check-trackers
   ```

   `git commit -- <path>` rejects an untracked path, which is why the new task file is added by path first.

## 7. Definition of Done for a task

A task may move to `review` only when **all** of the following are true, **and** the handoff entry records the command and the result for each:

- [ ] every **Acceptance criteria** checkbox in the task file is ticked, and each has a command/result line in the handoff entry. **Ticks cite a run:** a box is ticked only for a command actually run, and the handoff cites that command with its exit code. A box whose command was not run stays unticked and is listed under *Deviations* (the reviewer's "`pnpm check` exits 0" line below is the standing case);
- [ ] the cheap gate set is green on the branch and the handoff cites each command and result: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` (it validates both roots), the `--check` form of every generator whose output the task can change (the **generator map** below this list), and the vitest files the diff affects. The implementer **does not run** the full `pnpm check`: the reviewer's single run (§9 step 5) is the task's full gate. A task's acceptance line "`pnpm check` exits 0" is the reviewer's; the implementer leaves it unticked and writes `deferred to §9 step 5` in the handoff. Three exceptions: (a) the diff touches `scripts/**`, `package.json`, `pnpm-lock.yaml`, `lakefile.toml`, `lean-toolchain` or `packages/tsir/src/schema.ts`; (b) the diff touches `vitest.config.*` beyond adding or removing `SPAWNING_TESTS` entries (a membership-only change runs `npx vitest run tests/vitest-projects.test.ts <the classified files>` instead); (c) the task DELETES or REWIRES code (a removed module or table, a call site moved to a new owner, an import graph change): whatever the cheap gates say, the implementer runs the full check and the complete vitest suite of every package the diff touches or whose code it imported from, on the final tree (T-CHK-21 merged on a cheap gate and broke two translate tests, T-CHK-27). Under (c) the implementer runs the full check once, and a second time only to confirm the fix of a failure the first run found. Under (a) or (b) alone the implementer runs no full check (amended 2026-12-24: the reviewer ran the same check again before every such merge, so each of these tasks took the one full slot of the machine twice); the task still merges alone, after the reviewer's own full run on the final tree. The full check starts through the heavy-run queue (§14, `--kind full`) (amended 2026-12-01: in wave 16 every implementer full run caught only failures in a touched package or a touched check-step, which the pre-review gate below covers);
- [ ] the **pre-review gate** is green and the handoff cites each command and result: the whole vitest suite of every package the diff touches (`npx vitest run packages/<pkg>` for each `packages/<pkg>/` in `git diff --name-only main...HEAD`, each started through the heavy-run queue of §14: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/<pkg>`), not only the affected files; and every check-step whose input the diff can change (refusal codes or extraction outcomes: `71-census-freshness`; TSIR: `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`; translator output: `74-corpus-lean`, `75-lake-corpus`; Lean proofs or library: `76-lake-proofs`), run one module at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN-name>` (one command per module; several names in one command are allowed, but each is still judged on its own line of the output);
- [ ] **implementer mutations:** for each guard, branch, refusal or fallback the implementation adds or changes, the implementer applies the mutation that removes or inverts it and shows a test fails; the handoff lists each as `mutation → killing test`. A survivor gets a test before review, or a justification that it is equivalent on every reachable input. The reviewer's §9 step 3 probes stay independent and do not reuse this list;
- [ ] the **reviewer's full run** (§9) is green on the final rebased tree. "Green" today means: the only failing tests are the 3 known `evaluate-decision.differential` tests, and every `scripts/check-steps/*.mjs` module from 49 up passes when run individually (the full gate aborts before reaching them while the baseline failure exists). The handoff states `baseline-only: yes|no`;
- [ ] `node scripts/check-plan.mjs` exits 0 (once T-M0-12 has landed);
- [ ] if any file under `spec/` changed: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0, and a **CCR-EL row** was added (§8);
- [ ] new user-visible behaviour has a test that fails if it regresses (repo DoD: "done when a test would fail if the behaviour regressed");
- [ ] no files changed outside the task's `touches` **on `main`**: `node scripts/check-plan.mjs --touches-diff <id>` exits 0. The two TRACKER files never count (§5); the `SPAWNING_TESTS` hunk counts as inside (§8);
- [ ] for each §8.1 hub the task holds shared, the handoff records `hub <file>: clean | conflict with T-…`, from `git merge-tree --write-tree --name-only <co-holder branch> HEAD` run after rebasing onto `main`;
- [ ] no `axiom`, `sorry`, `admit`, `native_decide` in Lean library, generated or proof code: `node scripts/check-lean-axioms.mjs <Lib>` exits 0 (from T-P1-01 on; it ignores comments, unlike a plain grep);
- [ ] deterministic outputs: re-running the task's generator twice produces byte-identical files;
- [ ] the handoff entry is appended (template: [templates/HANDOFF-ENTRY.md](templates/HANDOFF-ENTRY.md)).

**Generator map** (the cheap gate's `--check` commands, run from the repository root). These are all the `scripts/gen-*.mjs` that have a `--check`; whoever gives another generator a `--check` adds it here in the same change. Listing a generator here does not put its output in the closed §8 class of regenerated artifacts.

| Command | Reads | Also run by |
|---|---|---|
| `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` | the corpus sources (`fixtures/apps/**`, `fixtures/tsconfig.json`), `packages/front/src`, `packages/tsir/src`, `packages/cli/src/corpus.ts`, `packages/cli/src/pipeline/{extract,layout}.ts` | check-step 72 |
| `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` | the goldens (`fixtures/golden/tsir/**`), `packages/tsir/src`, `packages/translate/src`, `packages/cli/src/corpus.ts`, `packages/cli/src/pipeline/layout.ts` | check-steps 74, 77 |
| `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` | the loop fixture (`packages/translate/test/fixtures/loops/**`), `packages/front/src`, `packages/tsir/src`, `packages/translate/src`, `packages/cli/src/corpus.ts`, `packages/cli/src/pipeline/{extract,layout}.ts`, the running Node | check-step 53 |
| `node --experimental-strip-types scripts/gen-lean-grids.mjs --check` | `scripts/grids/**`, `packages/drt/src/zones.ts`, `packages/translate/test/fixtures/date-local-time/zones.json`, the running Node | check-step 49 |
| `node --experimental-strip-types scripts/gen-lean-tokens.mjs --check` | the Lean toolchain (`lean-toolchain`), `lakefile.toml`, `lean/TsLean.lean`, `lean/TsLean/**`, `lean/TsLeanCorpus/{External,Shapes}.lean`, `packages/cli/src/lean/**`, `scripts/lib/lean-run.mjs` (it runs `lake build`) | no check-step; `packages/translate/test/lean-reserved-names.test.ts` |

What you changed → which to run: `packages/front/src`, `packages/tsir/src` or the shared `packages/cli/src` files above → goldens, corpus, loop examples; `packages/translate/src` → corpus, loop examples; a corpus source or golden → goldens, corpus; the Lean library, `packages/cli/src/lean/**` or the toolchain → tokens; `scripts/grids/**`, the DRT zones or their snapshot → grids; a generator, or a file it writes → that generator. Then follow the outputs: regenerated goldens → corpus; a changed `External.lean` or `Shapes.lean` → tokens. In doubt, run all five.

**Comparing outputs (T-P6-390).** `node scripts/compare-outputs.mjs` lists the programs whose TSIR, Lean text or outcome a change alters, against the commit the branch started from; that "before" side is computed once for all agents, so nobody writes a comparison script of their own, and the handoff cites the last line it prints.

**Load flakes.** A failure outside the known baseline is re-run alone (§11 rule 10). A full check does this itself (T-P6-124, [`scripts/lib/load-flakes.mjs`](../scripts/lib/load-flakes.mjs)): after vitest it re-runs each failing file alone, whole, once, and prints a `LOAD-FLAKES` block with the file, the tests, both 1-minute loads and both results.
- **It exits 0** and ends with `run-check: passed with load flakes: …` when every failure is a load flake: the load was above 24 while it failed, and the file passed alone with at least the same tests. The handoff quotes the block; nobody re-runs anything by hand.
- **It exits 1** in every other case. The block gives the reason: a file marked `STAYS RED` is a finding, also when it passed alone (at a load of at most 24 the load is no explanation), and `nothing was re-run` means more than 6 failing files, a vitest crash, an error outside any test file, or GitHub CI. Nobody turns that verdict into a load flake by a run of their own: fix the cause, or repeat the whole check.
- A file the block marks `file a task for it` (3 load flakes in 14 days on the machine) gets a task (§6 step 5), because a rare real bug looks the same.

Outside a full check (a package suite, a targeted run) the re-run is made by hand: the handoff records the test's file and name and the `uptime` 1-minute load average at both the failing run and the passing rerun. A failure that repeats alone at low load is not a flake: it is a finding.

## 8. Registers, numbering and append-only files

| Register | Rule |
|---|---|
| **CCR-EL-NNN** | **Reserve** the next free number **in the claim commit** (front-matter `ccr:`): the max of `grep -o "CCR-EL-[0-9]*" spec/README.md` and every `ccr:` already reserved in task files, plus 1. `check-plan.mjs` rejects duplicates, malformed ids and a number whose register entry (`CCR-EL-NNN — <task-id> …`) names a different task. **Reservations are order-free:** a reserved number need not exceed the register high-water, because independent tasks reserve concurrently and merge in any order; `check-ccr` checks citation coverage, not register sequence, so a register that lists numbers out of order is valid (prepend your entry as below, whatever its number). **Placement:** prepend an entry `<rev> (<date>): CCR-EL-NNN — <forensic narrative>` to the **Change History** cell of `spec/README.md`'s Document Control and bump its Revision (that's where CCRs live since CCR-EL-043). `check-ccr` also requires a **citation outside `spec/README.md`** in spec/, .harness/ or PRD.md: cite the CCR in the Change History of at least one other spec doc you touch. A task that changes no normative spec doc needs **no** CCR. On a rebase conflict in that cell, keep both entries in merge order and re-bump the revision. |
| **ADR-EL-NNN** (`spec/decisions/`) | Numbers are pre-assigned in [decisions/README.md](decisions/README.md) and authored in T-M0-10a/b/c. Status moves **Proposed → Accepted** only in the phase-exit task named in that catalogue. |
| **Diagnostic codes `TSL-E###`** | Allocated in blocks per lane ([CONVENTIONS §5](CONVENTIONS.md#5-diagnostics-refusal-codes)). Add a row to `spec/components/008-tsl-diagnostics.md` in the same change. |
| **Evidence `EV-NN`** | New evidence goes to `.reports/tsl/` plus a row in the phase exit report. `.research/` is **read-only** for implementers. **Mutation attestations** ([D-15](../.tasks/decisions/D-15-mutation-ledger.md), T-P2-96) have their own EV store, the orphan branch `mutation-ledger`: one commit per attestation, under `attestations/<package>/<commit>/<input hash>/` (a manifest, the gzipped full report and the gzipped evidence), written only by `scripts/mutation-ledger.mjs` `publish` (the T-P2-101 runner) with git plumbing, never by hand and never on `main`, so §5 and §11 rule 9 do not govern it. Check-step 66 reads and re-verifies it from `main`. Its local cache `.reports/tsl/mutation/` is gitignored, regenerable and never the authority; files under `.reports/tmp/` are never evidence. Per [D-16](../.tasks/decisions/D-16-mutation-gate-scope.md), front attestations are scoped to front-core; front-rest scores are advisory; survey and census records on the ledger are marked non-attestation, except the census record step 67 reads. |
| **Fixtures** | Every new fixture gets a provenance row in `fixtures/README.md` (harness template T-16). |

**Append-only files** (exempt from the §3.4 overlap rule; on a rebase conflict keep **both** additions and renumber **your** entry): the `spec/README.md` Change History cell · `spec/*/index.yaml` registries · `spec/components/008-tsl-diagnostics.md` code table (codes pre-allocated per block) · `spec/traceability.md` rows · `fixtures/README.md` provenance rows · the import blocks of `lean/TsLean.lean`, `lean/TsLean/Tests.lean`, `lean/TsLean/Examples.lean`, `proof/TsLeanProofs.lean` · `[[lean_lib]]`/`[[lean_exe]]` stanzas in `lakefile.toml` (append a new stanza; never edit another's) · `packages/tsir/src/builtins/es/<area>.ts` (one file per area: the ES built-in catalogue's extension point) plus the one import line per area in `packages/tsir/src/builtins/es/index.ts` (append-only, like the Lean import blocks) · `packages/front/src/registry/<area>.ts` (library adapters only, Effect, ADR-EL-016; one file per area, auto-loaded) · `packages/cli/src/commands/<name>.ts` (auto-loaded) · `scripts/check-steps/NN-<slug>.mjs` (one module per gate, auto-discovered) · `scripts/grids/<area>.mjs` · `THIRD_PARTY_NOTICES.md` entries · new DoD merge-gate rows in `spec/process/definitions-of-done.md` (numbered from **14** upward, CC-P7) · the export block of `packages/tsir/src/index.ts` (one `export` line per module, like the Lean import blocks) · `.plan/GLOSSARY.md` (appended by the epic exits) · `packages/translate/test/fixtures/unsound-programs/expected-failures.json` (one key per open task: a task removes its own key, or its own rows of it, in the change that makes them right, or adds a key for a false result it files; it never edits the key of another task, and the test of the unsound programs fails on a row that is right or missing). · `packages/translate/test/recorded/**` (one recording per program, named by its content, so two tasks never write different text to one name) and `tests/translate-front-free.json` (each task removes the files it moved; D-33) 

**Regenerated artifacts** (D-11; exempt from the §3.4 overlap rule and from the `.tasks` V8/V9/V10 ordering rules, in both roots; never an ordering edge). A file is one only if it is a deterministic function of committed inputs, an in-repo generator that runs offline produces it, and a `pnpm check` gate fails when it is stale. The class is **closed** (D-11; new entries need a superseding decision, as D-14 is for the generality census):

| Glob | Generator (from the repository root) | Staleness gate |
|---|---|---|
| `fixtures/golden/tsir/**` | `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` | check-step 72 |
| `lean/TsLeanCorpus/**` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs` | check-steps 74, 77 |
| `lean/TsLeanCorpus.lean` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs` | check-steps 74, 77 |
| `packages/cli/test/golden/corpus.report.digest.json` | `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` | `packages/cli/test/verify.test.ts` |
| `.plan/TRACKER.md` | `node scripts/check-plan.mjs --write` | check-step 10 (`--check-trackers` on `main`; `TSL_CHECK_TRACKERS=1\|0` forces the strict or advisory form, §2) |
| `.tasks/TRACKER.md` | `node scripts/check-plan.mjs --write` | check-step 10 (`--check-trackers` on `main`; `TSL_CHECK_TRACKERS=1\|0` forces the strict or advisory form, §2) |
| `.reports/tsl/census/generality/**` | `node scripts/tsl-census.mjs --corpus generality` | check-step 88 (`--check`) |

**The `SPAWNING_TESTS` list** (owner decision 2026-12-01) is shared like an append-only file, but only that array: a task whose only change to the vitest config adds or removes `SPAWNING_TESTS` entries does **not** list the config in `touches`, the §7 diff-inside-touches check counts that hunk as inside, and on a rebase conflict both entries are kept. Any other change to `vitest.config.*` is a normal touch and still falls under §7 exception (b).

Both TRACKER files are regenerated artifacts of every plan commit on `main`: a claim, a filing (§6 step 5), a merge, a status change and a stale-claim reclaim each run `node scripts/check-plan.mjs --write`, commit **both** `.plan/TRACKER.md` and `.tasks/TRACKER.md` by explicit path, and need `node scripts/check-plan.mjs --check-trackers` to exit 0 afterwards (§5). Skipping it makes the next `pnpm check` on `main` fail in check-step 10.

- **R1.** A task lists a regenerated artifact in `touches` when its Deliverables expect it to change. A task that promises byte-identity does not list it; its `--check` acceptance proves it. If a byte-identical task finds the artifact changes, add the path (a §6.3 scope amendment, no edge) and justify it in the handoff.
- **R2.** A task that lists one carries an acceptance criterion naming the generator and the gate.
- **R3.** A task that changes any input of the corpus verify report (TSIR goldens, Lean corpus, proofs, assumption register, report format or step details) lists the digest, runs the digest generator after the TSIR and Lean generators, and compares the **claims part** (`jq '{verdict, steps, summary, register, theorems}'`) on `main` against the branch. Every claims change is listed in the handoff with its reason; a theorem leaving `PROVEN`, a verdict or step status change, or a register id removal blocks the merge unless the acceptance names it.
- **R4.** The reviewer duty is in §9.
- **R5.** Never hand-edit a regenerated artifact: a diff its generator does not reproduce fails its gate.

**Not in the class: the DRT mutation report** ([D-22](../.tasks/decisions/D-22-drt-mutation-report-class.md), agent panel, 2026-12-22). `.reports/tsl/drt/mutation.json` (generator `node scripts/drt-mutation.mjs --jobs 3`, hours per run; freshness gate check-step 86) is an ordinary **exclusive** file under §3 rule 4. Rules M1 to M5 of D-22 bind a task that changes the corpus text:
- **M1.** `node scripts/drt-mutation.mjs --check-fresh` decides: exit 1, read before the report is regenerated and on a branch whose base exits 0, means the task changed the corpus text or the mutant list (the message says which); exit 2 (missing or malformed) is never fresh. The digest does not cover the corpus `Oracle.lean` files, the DRT harness, the `EQUIVALENT` register or `lean/TsLean/**`, and the gate sees a change of those only when it changes the mutant ids.
- **M2.** The task lists the report in its `touches` on `main`, at filing or by a §6 step 3 amendment as soon as `--check-fresh` exits 1 and before the generator is started. If an active task holds the report, §6 step 3(c) applies: `depends_on` that task and block. Open tasks known to need it are ordered by `depends_on`.
- **M3.** The implementer commits one complete run per final corpus text, made on the final branch rebased onto `main`, generator exit 0. The run is repeated if a later edit changes the corpus text, the mutant list or the `EQUIVALENT` register. `--jobs 3` by default, up to `--jobs 6` when the §14 load guard allows. The handoff cites the summary line, the exit code and the commit, and explains every survivor and status change.
- **M4.** The reviewer applies the §9 DRT mutation sampling on the rebased tree. After a rebase the run stands while `--check-fresh` exits 0; otherwise the task goes back as *changes requested* for a new run. Any git conflict on the report means a new run, never a hand merge. A merge train never runs the generator: a conflict on the report, or a red step 86, takes the branch off the train.
- **M5.** Only the generator writes the report, with the default profile, seed and cases and no `--only`; it is never hand-edited. Every sample or partial run passes `--out` with a scratch path: the default is the committed report, and the script refuses it (exit 2) for `--only`, `--seed` and a non-default `--profile` or `--cases`. Check-step 86 checks on the committed file (T-TRK-45): `selection` `[]`, `profile` `pr`, the default `seed`, `casesPerFunction` 200, `errors` 0, `survived` 0, no wrong or stale equivalence claim, `totals` equal to those of its `mutants`, and the mutant ids equal to `--list`. A hand edit that keeps all of them consistent passes it: the reviewer's sample (M4) and the exit runs are what catch one.

### 8.1 Shared hubs (owner-delegated panel decision, 2026-12-15, [D-19](../.tasks/decisions/D-19-touch-granularity-and-hubs.md))

A **shared hub** is a source file that many independent features extend. The list is **closed** and is changed only by a plan commit. A file joins only if it appears in the `touches` of 3 or more open tasks and has 10 or more commits in the last 30 days (`git log --since=30.days --oneline -- <file> | wc -l`):
`packages/tsir/src/builtins/forms.ts` · `packages/translate/src/facade.ts`.

`packages/front/src/types.ts` left the list on 2026-12-17 (T-TRK-43): T-P0-80 split it into `packages/front/src/types/*.ts`; tasks list the module they edit. `packages/translate/src/expr.ts` left it with T-P6-360, which split it into `packages/translate/src/expr/*.ts`, and `packages/front/src/lower/expr.ts` with T-P6-361, which split it into `packages/front/src/lower/expr/*.ts`; the same holds. A `done` or `dropped` task's `hub_exclusive` is history and is not re-checked against the list.

1. **Cap.** At most **2** active tasks may hold a hub shared. A task that lists the hub in `hub_exclusive` excludes every other holder. The cap may rise to 3, by plan commit, after 10 hub-shared merges if rule 6 has not tripped.
2. **Local edits only.** A shared holder adds new functions, new cases, new branches and new table rows. It does not rename, move or reformat an existing exported or dispatching symbol of the hub, and does not change its signature. A task that must do so holds the hub exclusively. The reviewer bounces an undeclared structural edit.
3. **Same-function pairs are ordered, not shared.** When two open tasks are known to change the same function of a hub, the plan gives them a `depends_on` edge.
4. **Who resolves.** The task that lands second resolves a hub conflict on its own branch; the train never does. The reviewer of the rebased branch reads every resolved hunk (`git range-diff`), re-runs the pre-merge gate (§9 step 5), and re-applies its §9 step-3 mutations to each function a resolved hunk changed. The handoff records `hub conflict resolved: <file>, <functions>, mutations <k>/<n> killed`.
5. **Train.** A §9.1 stack carries at most one shared holder of a given hub, unless the holders were rebased onto each other and passed the pre-merge gate together.
6. **Kill switch.** That hub's cap drops to 1 by plan commit, and the owner is told, if either happens: more than 1 in 4 hub-shared merges needs a hub-conflict bounce; or a train red bisects to the interaction of two hub co-holders that are each green alone.
7. **Tracker rules.** Hub overlap within the cap is exempt from the `.tasks` V8 and V10 edges (§15); V9 still warns. `scripts/check-plan.mjs` enforces the cap and `hub_exclusive` in "Eligible now" (§3 rule 4); every claim commit message that takes a hub still records `hub <file> shared <k>/2` (or `exclusive`).

## 9. Review and merge

1. The implementer sets `status: review` and pushes nothing. The branch stays local; the reviewer uses the same machine or clone.
2. A **different** agent reviews, in this order, so a bounce never wastes a full check:
   1. reads the diff against *Deliverables*, *Out of scope* and *Pitfalls*, and checks §7; `git diff --name-only main...<branch> -- .plan/TRACKER.md .tasks/TRACKER.md` must print nothing, and a tracker edit on the branch is a bounce (restore with `git checkout main -- .plan/TRACKER.md .tasks/TRACKER.md`, commit, and let the merge snippet regenerate them on `main`); and a path outside the task's `touches` on `main` is a bounce, even if the branch's own task file lists it (§6 step 3);
   2. re-runs **every** acceptance command from a clean checkout of the branch (never trusts the implementer's log), and treats a tick with no cited exit code as unticked (§7);
   3. runs independent probes: mutation of the implementation and of its new tests (record mutations run and survivors), throwaway probes at the task's public interface, and for generators a comparison against a clean `main` worktree (the outputs of all programs: `node scripts/compare-outputs.mjs`, §7, with `--fresh` when a stored result is in doubt);
   4. runs the cheap gate set from §7 as a gate. A failure here is a bounce;
   5. only when the outcome will be *approve*: rebases onto `main`, applies **reviewer duty R4** (below), and runs the **pre-merge gate** on that tree: the §7 pre-review gate (the whole vitest suite of every package the diff touches, and the check-steps whose input it changes) plus the cheap gate set. Whole suites and the full gate start through the heavy-run queue (§14). When it is green, the reviewer writes the reviewer handoff with the verdict `approved (train)` and the line `train: ready`, leaves `status: review`, and does **not** merge: the merge train (§9.1) runs the full gate and merges. **Solo exceptions**, where the reviewer runs the full gate **once** itself, ticks the task's "`pnpm check` exits 0" line from that run and merges alone (step 3): a diff matching §7 exception (a) or (b); every phase or epic exit task; and a `critical-path` task whose dependents are waiting, at the reviewer's choice (`train: solo` in the handoff). After a change request, the next review repeats steps 1 to 4 for the new diff, runs the finding-specific tests and mutations, and the pre-merge gate (or the full gate, solo) on the final tree.
   **Reviewer duty R4 (regenerated artifacts, §8).** After rebasing onto `main`, re-run the generator of every regenerated artifact the task lists, in the order TSIR goldens → Lean corpus → digest. Commit any change as `<id>: regenerate <artifact> after rebase`. Compare the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) against the rebased `main` and require a handoff justification for every change. Then run `pnpm check`. A diff that includes changes the handoff does not explain is resolved by regenerating from the rebased inputs, never by hand-editing the artifact.
   **Fulfilled `.plan` tasks.** If the task has `fulfils: [...]`, also re-run the fulfilled `.plan` task's acceptance commands, and merge the pair together (one `--ff-only` merge, both statuses `done`, both trackers regenerated with `node scripts/check-plan.mjs --write` and committed (`.plan/TRACKER.md` and `.tasks/TRACKER.md`, by path) in the merge snippet below).
   **Recorded suites (T-P6-116, 2026-12-24).** A green `node scripts/heavy.mjs --kind suite -- npx vitest run packages/<pkg>` leaves a record. The same command on the same code, packages, tools and environment prints `REUSED` with that record and exits 0; a commit that changes only documents (`.md`, `.json`) of `.plan/` or `.tasks/` keeps it. Where step 2 or step 5 asks for a whole package suite, the reviewer runs this command, and a `REUSED` line it printed **in the reviewer's own run** satisfies it; the handoff cites that line. A line copied from another handoff, or a record written by anything but the script, is no evidence. The reviewer still runs the task's tests, its own mutants and its own probes, and uses `--fresh` when it doubts a record. The full check before a merge has no record and is never reused.
   **Recorded test files (T-P6-375, from its merge on).** Below a whole suite, each test file has a record of its own. A suite started through the queue, and the vitest phase of a full check, do not run a test file that was green with exactly the inputs it has now, whoever ran it and in whatever worktree. The output says for each file `reused from <commit>`, `alone` (it ran, in a process of its own that also measures what it reads) or `runs in vitest`. A `reused` line in the reviewer's own run counts as a run of that file. `node scripts/test-record.mjs run <file or folder…>` does the same for test files by name: use it in place of `npx vitest run <file>` when the question is whether they are green; it answers at once for a file nobody changed. Nothing is reused with `--fresh`, with `TSL_CHECK_FRESH=1`, on GitHub CI and under `TSL_CHECK_PROFILE=local`; the first two also set `TSL_TEST_FRESH=1`, so that no test shares its work with another one (T-P6-393).
   **DRT mutation sampling (owner decision, 2026-12-01).** When an acceptance command is the full `node scripts/drt-mutation.mjs` run (about 345 mutants, an hour or more under load), the reviewer does not re-run it in full in step 2; the implementer's full run, with its summary line cited in the handoff, stands for it. The reviewer runs a **sample** with the acceptance command's `--profile`/`--seed`: (a) every mutant whose id or Lean site (`node scripts/drt-mutation.mjs --list`) names a source module or corpus file the diff changes, plus (b) 50 more chosen deterministically: the remaining ids sorted by `sha256(<task id> + <mutant id>)`, first 50. Each is passed as `--only <id>` (one run, several `--only`). The sample passes when every applicable sampled mutant is killed or registered equivalent and agrees with the implementer's outcome for that id; a survivor, an error or a disagreement is a bounce, and the next review re-runs the full command. The handoff records `drt-mutation: reviewer sampled <n> (policy 2026-12-01), killed <k>, ...`. **Exceptions** (the reviewer re-runs the full command): the diff changes `scripts/drt-mutation.mjs` (mutants or the equivalence register), the DRT harness (`packages/drt/**`, `packages/cli/src/commands/drt.ts`) or an existing file under `lean/TsLean/**`; and every phase or epic exit task.
3. Outcome, written as a handoff entry by the reviewer:
   - **Approved:** merge with `git merge --ff-only` immediately after the full run in step 5 (or squash if the history is noisy; message `T-P0-04: <summary> (CCR-EL-NNN)`), set `status: done` (task file and handoff entry, edited in the task's worktree before the merge), then merge from the primary checkout under the §5 lock and regenerate both trackers (below; the tracker commit is made on `main` after the merge, never on the branch, so a reviewer does not add "trackers" to the last branch commit), then remove the worktree with its `.lake` and `.tmp` (§14). Three preconditions hold for every merge, solo or train: (1) a post-rebase failure stops the merge: investigate and rerun BEFORE merging, not after; a script that merges exits before the merge on any non-zero post-rebase command; (2) a required full check recorded as `full-check: skipped (disk)` blocks the merge until it has run (§14); (3) a full check that ended with "passed with load flakes" (exit 0) has its `LOAD-FLAKES` block quoted in the handoff; a check that exited 1 is not passed off as load flakes, whatever passed alone afterwards (§7, *Load flakes*). If `main` moved between that run and the merge, the reviewer re-runs only what the new commits can affect (the generators' `--check`, typecheck, and the vitest files in the packages those commits touched) and states that in the handoff, or re-runs the full gate if the new commits touch the same package as the task.
     The merge and its tracker commit are one plan operation, under the §5 lock, from the primary checkout (hold it for seconds, never during a check):

     ```sh
     until mkdir .git/tsl-main.lock 2>/dev/null; do sleep 2; done
     echo "<agent> merge $(date +%s)" > .git/tsl-main.lock/owner
     git switch main || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "git switch main failed: clean or stash the primary checkout, then redo from the top"; exit 1; }
     git merge --ff-only tsl/<task-id>-<slug> || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "ff-only failed: rebase onto main and redo the §9 step 5 checks"; exit 1; }
     # regenerates BOTH trackers
     node scripts/check-plan.mjs --write
     git commit -m "<task-id>: regenerate both trackers (done)" -- .plan/TRACKER.md .tasks/TRACKER.md
     # must exit 0 on the merge result (check-step 10 on main fails otherwise)
     node scripts/check-plan.mjs --check-trackers
     rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock
     ```

     The branch already carries `status: done` and the handoff entry; for a `fulfils` pair, merge both. After `git merge --squash` use `git add .plan/TRACKER.md .tasks/TRACKER.md` and a plain `git commit -m "<task-id>: <summary> (CCR-EL-NNN)"` in place of the commit line: `-- <paths>` would commit only the two trackers and leave the squashed changes staged. Run the snippet as a script, never pasted (see §5).

     If the `--ff-only` merge fails, `main` moving after the full run is the usual cause; the guard releases the lock this agent created before `--write` can regenerate trackers for an unchanged `main`, and the reviewer follows the "If `main` moved" rule above.

   - **Changes requested:** set `status: in-progress`, list the findings as a checklist in the handoff log.
4. `main` must stay green. If a merge breaks `pnpm check`, the merger reverts immediately and reopens the task. Under §9.2 the sentinel finds the break and rule 5 there applies.
5. **Interim rule (where no §9.2 sentinel runs):** one session runs a full check on `main` HEAD after every third merge, by hand, and reports or reverts a culprit per step 4. This is the guard for a defect that needs two merges to show. If the session checks `main` HEAD from a **detached** worktree (for example `../tsl-sentinel`, where `git rev-parse --abbrev-ref HEAD` prints `HEAD`), check-step 10 runs the advisory form, so a stale tracker would pass: export `TSL_CHECK_TRACKERS=1` (`TSL_CHECK_TRACKERS=1 pnpm check`; `=1` forces the strict form, `=0` the advisory one, §2). The strict form belongs on the merge result, after `--write`, not on a task branch before it: trackers are stale on a branch by design (§5), so a reviewer's `TSL_CHECK_TRACKERS=1` run on the rebased branch fails until the merge commit exists.

### 9.1 The merge train (owner decision, 2026-12-01)

The orchestrator runs at most one **train agent** at a time; it counts against the §14 cap and is never the reviewer of a task it carries.

1. **Board.** Take the branches whose handoff ends with `train: ready`, oldest first, at most **4**. Under the §5 lock (seconds), write the train (ids and branch heads) to `.git/tsl-train`; no reviewer merges a boarded branch alone.
2. **Stack.** In a detached worktree at `main`, rebase each branch in order onto the previous one. A rebase stop whose conflicted paths are **all** §8 append-only files is resolved by the train. It keeps both entries in stack order, renumbers the boarding task's entry and revision, runs `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` (all exit 0), commits the resolution on that task's branch as `<id>: train <train id> resolves append-only conflict (<files>)`, and names it in the task's handoff. A stop whose conflicted paths are §8 append-only files and §8 **regenerated** artifacts only is also resolved by the train: it resolves the append-only part as above, takes either side of each regenerated file and then reruns that file's generator on the rebased tree (R4/R5; never a hand merge), commits the result on that task's branch as `<id>: train <train id> regenerates <files> after rebase`, and names it in the task's handoff; the full gate on the stack top checks the regeneration (amended 2026-12-16 by the orchestrator, from trains wf86-train-1 and wf85-train-1). A stop with any other conflicted path takes the branch off the train, and the branch goes back to its reviewer as *changes requested: rebase conflict with T-…* (amended 2026-12-15, D-19). Apply **R4** once on the top of the stack (TSIR goldens → Lean corpus → digest); the regeneration commit goes on the last task's branch and is named in its handoff.
3. **One full gate.** Run `pnpm check` once on the top of the stack, detached, at the head of the heavy-run queue (§14): `node scripts/heavy.mjs --kind full --train -- env TSL_CHECK_PROFILE=ci pnpm check`.
4. **Green.** Under the §5 lock, merge the branches into `main` in stack order, one `git merge --ff-only` per task. Each task gets `status: done` and a reviewer handoff line `full gate: train <train id>, <pnpm check result>`, which ticks its "`pnpm check` exits 0" acceptance line. Regenerate both trackers once at the end (§5) and commit them, then remove the worktrees and `.git/tsl-train`.
5. **Red.** Bisect with targeted reruns of the failing check-step or vitest file (not full gates) on stack prefixes. The first task whose prefix turns red goes back to its implementer (*changes requested*, the failure attached); the green prefix below it boards the next train. A failure that reproduces on `main` alone is not the train's: handle it by §11 rule 10 and continue. The gate has already re-run the load flakes itself: exit 0 with "passed with load flakes" is step 4 (green), and the `LOAD-FLAKES` block goes into each task's handoff (§7).
6. **Main moved** during the gate: apply step 3's rule to the whole stack (re-run what the new commits can affect, or the full gate if they touch a package the train touches).

If more than 1 train in 5 goes red, the cap drops to 2 and the owner revisits this rule.

**Transition.** The train applies only to reviews whose orchestration prompt names the merge train (§9.1). A reviewer whose prompt does not, i.e. in a wave started before this rule, runs step 5 **solo** (full gate once, tick, merge), as before.

### 9.2 Merge first, check after (owner instruction, 2026-12-24, [D-29](../.tasks/decisions/D-29-merge-first-check-after.md))

This section applies to every wave whose prompt names it, and it then replaces the full check before the merge (§9 step 2.5, the solo exceptions) and the merge train (§9.1). A wave started before it keeps the rules of its own prompt.

1. **Implementer.** Runs the tests of the task, the test files the diff directly affects, the cheap gates and the implementer mutations of §7. No whole package suite and no full check; exception (c) of §7 still asks for the suites, not for the full check.
2. **Reviewer.** Does §9 steps 1 to 4. When the only findings are missing test rows or wrong comments, the reviewer adds them itself, shows that each new row kills its mutant, and lists them in the handoff, instead of sending the task back. A defect in the code still goes back.
3. **Pre-merge gate, once.** On the tree rebased onto `main`: the whole vitest suite of every package the diff touches, the check-steps whose input it changes, the cheap gates, and always the static steps: `node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 65-mutation 66-mutation-attestation 67-mutation-policy 70-front-hygiene 74-corpus-lean 77-regeneration 79-source-maps 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 86-drt-mutation-fresh` (13 s in all, no Stryker run; exit 3 is its pass; added after the red sentinel of bd2c6d424, where 82-lean-seam had not run, and widened to every quick step after that of 4284993a1, where 65-mutation had not), and the guards that read the source of every package, also from outside the touched one: `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` (added after the red sentinel of 62bd1a1b7). Two more rules read files of every package and the state of the tasks: `npx vitest run tests/test-tree-purity.test.ts tests/unsound-programs-open-tasks.test.ts`, run after the status of the task is set to `done` (6 s; added after the red sentinel of 38d7bd4b3, where T-P6-296 had closed while the list of open false results still named it). A diff that touches `packages/front`, `packages/tsir`, the TypeScript version (`pnpm-lock.yaml`) or `packages/translate/test/recorded/**` also runs `node scripts/record-tsir.mjs --check` (about 60 s) on the tree that is merged, again after every rebase that brings one of these in; stale recordings are made again with `node scripts/record-tsir.mjs --all`, and the handoff says what changed in them (T-P6-385; added after the red sentinel of 718587e1f, where T-P6-218 and T-P6-367 merged one minute apart). A diff that touches `lean/**`, `fixtures/apps/**` or the `src` of a package also runs the digest of the corpus report, about 50 s, whatever package the diff is in: `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"`; the report counts every declaration of the Lean libraries, so a new lemma moves it (added after the red sentinel of 49d5dcb4b; regenerate the digest with its §8 generator and say what moved). A diff that touches the `src` of `packages/front`, `packages/tsir` or `packages/translate` also runs the tests of `packages/cli` that pin what the two make of a source: `npx vitest run packages/cli/test/scale-bound.test.ts packages/cli/test/pipeline.test.ts` (added after the red sentinel of 05ec8e284: a form T-P6-234 had made translatable was still pinned as refused there). Green: the reviewer ticks the task's "`pnpm check` exits 0" line as `deferred to the sentinel (§9.2)`, sets `status: done` and merges at once with the §9 snippet. If `main` moved in the meantime, only the vitest files and generators the new commits can affect are run again.
   **The front suite in two parts (T-P6-376).** The sweep, panic and scale tests (`STRESS_TESTS` in `scripts/lib/stress-lane.mjs`) take half of the time of the suite of `packages/front`. When the gate runs that suite, the reviewer first asks, on the rebased tree and before starting it, how much of it the merge waits for: `node scripts/heavy.mjs --parts` (against `main`).
   - **Exit 3, the whole suite.** The reviewer runs it whole, as one run without `--part`: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front`. Never as two parts: beside a full check they run one after the other, and the stress part lets later runs pass while the merge waits for it. That is the answer when the change touches something the stress tests aim at: a stress test, a helper or a fixture of theirs; what decides how the tests run (`vitest.config.ts` beyond a row of a list of test files, the lockfile, a `package.json` or `tsconfig` of the packages); `packages/front/src/{tsapi,nesting}.ts`, `packages/front/src/ownership/**` or `packages/tsir/src/flows.ts`; or, anywhere in `packages/front/src`, a line that reads the checker, contains or catches its fault, or refuses. A task whose own text names panics, containment, recursion depth, growth or the time of the front end runs it whole whatever the command says, and so does a reviewer in doubt.
   - **Exit 0, the first part.** The reviewer starts both parts detached, the same command with `--part first` and with `--part stress`, merges when the first part is green and does not wait for the stress part, which lets the other runs of the queue pass for 15 min. The handoff says `stress part: running at the merge` and cites the line of `--parts`. The reviewer still waits for its result before it returns and before it removes the worktree, and reports it. **A red stress part is a red `main`**: the culprit is this merge, and rule 5 applies from that moment (the file alone first; then a fix within an hour, or the revert).

   Neither part answers for the other or for the whole suite: a gate that ran one part of the front suite and never the other is not complete. `--parts` says nothing about another package. The suites of the other packages stay whole, and `--part` refuses them (the stress tests of `packages/translate` and `packages/cli` take a minute or two together); the full check of the sentinel runs every test, stress tests included, as before.
4. **Sentinel.** The orchestrator keeps one background process that runs `TSL_CHECK_TRACKERS=1 TSL_CHECK_PROFILE=ci pnpm check` through the heavy-run queue, in its own detached worktree, on the newest `main` whenever `main` has moved. No task waits for it. A green commit is pushed to `origin/main`; nothing else is. From the merge of T-P6-375 on, its vitest phase uses the records of single test files (§9), but the first check in a day (23 h after the last one) reuses nothing, sets `TSL_TEST_FRESH=1` and compares (by hand: `TSL_CHECK_FRESH=1` before the same command): every file whose record would have been used must be green with the same number of tests. When one is not, the check is red, the reuse is off for the whole machine, and every later run says `THE REUSE IS OFF, tell the owner`. The orchestrator tells the owner, finds the input that the record missed and files the fix; only then `node scripts/test-record.mjs on` turns the reuse on again, without the old records.
5. **Red sentinel.** The orchestrator finds the culprit among the merges since the last green commit by running the failing file or step alone, and starts a fix at once. If there is no fix within an hour, the merge is reverted by a new commit and the task reopened. Other tasks keep merging on their own gate. A failure a reviewer sees in the pre-merge gate and that also fails on `main` alone is the sentinel's, not the task's.
6. **Exits.** Every phase or epic exit task still runs the full check on the final tree before its merge.

## 10. Blocked, human gates, and escalation

- **Blocked by another task:** set `blocked`, name the blocker id and the unblocking condition.
- **Blocked by a decision:** set `needs-human` with `human_gate: H-n`, write your recommendation under that gate in DECISIONS-NEEDED.md, then pick another task.
- **The plan is wrong** (an instruction is impossible, or contradicts reality or evidence): don't improvise a different architecture. Record the finding with its evidence in the handoff log, propose the correction as a new task (or an ADR change), and mark your task `blocked`.

## 11. Safety rules (non-negotiable)

1. Don't modify files that belong to another in-flight task (§3.4), and don't touch uncommitted changes you didn't make (e.g. legacy work in progress by another session).
2. Don't edit `PRD.md`, choose a license, rename the product, or pick the generality corpus. These are human gates.
3. Legacy pipeline (`src/`, `tools/tsgoparse/`, `proof/Proof/`, `fixtures/golden/*.elir.json|.lean|.map.json`, `lean/EffectLean/`): change it **only** in tasks whose `lane: legacy` or whose `touches` lists those paths explicitly. Delete it only in P7.
4. Never weaken a gate to get green. If a gate is wrong, open a task to fix the gate, with evidence.
5. No network-dependent tests; no timestamps or randomness in committed outputs (seeded randomness only, with the seed recorded).
6. Never `git push`, `git reset --hard`, `git clean -fd`, `git branch -D` or force-push without explicit human instruction.
7. Keep secrets out of the repo, logs and handoff entries.
8. Never remove, edit or `rmdir` `.git/tsl-main.lock` by hand (release only a lock you created, with the snippet in §5), and never take it from inside a worktree (inside a worktree `.git` is a file; take it from the primary checkout). Hold it for the claim commit and for the final merge only, never while a check is running. Write the holder into it right after `mkdir`: `echo "<agent> <operation> $(date +%s)" > .git/tsl-main.lock/owner`. A lock older than 10 minutes whose holder has no live process is reported to the human owner, not removed.
9. Never edit a file in the primary checkout except in a plan commit under the §5 lock (claim, filing, merge tracker regeneration, stale-claim release). Task-file, handoff and status edits for your own task happen in its worktree.
10. Never approve with an unexplained failing test. A failure outside the known baseline is re-run alone once. A full check does that itself: quote its `LOAD-FLAKES` block, and take its exit code as the verdict (0 when every failure was a load flake, else 1). In any other run do it by hand; if it passes alone, say so in the handoff with the machine load average at both runs (§7, *Load flakes*).

## 12. Handoff log format

Append at the bottom of the task file ([template](templates/HANDOFF-ENTRY.md)):

```markdown
### 2026-10-02T14:10Z · agent-7 · in-progress → review
- Did: origin resolver + 9 tests; registry keys `pkg:effect/Effect#gen`.
- Acceptance:
  - `pnpm vitest run packages/front/test/origin.test.ts` → exit 0, 9 passed
  - `node scripts/check-plan.mjs` → exit 0
- Evidence: .reports/tsl/origin-probe.json
- Open: none. / Next: T-P0-05 can use `resolveOrigin()`.
```

## 13. Phase exits

Each phase ends with an **exit task** (`T-<phase>-EXIT`, the last id in the phase). It measures the phase's KPI gates ([KPI-GATES.md](KPI-GATES.md)), writes `reports/<phase>-exit.md` from the [template](templates/PHASE-EXIT-REPORT.md), flips the ADRs listed for that phase from **Proposed** to **Accepted**, and adds the CCR row. A **hard** row can be waived only by the human owner, with the reason recorded in the exit report and in DECISIONS-NEEDED's resolution log. A phase is **closed** only when its exit task is `done`. Work in the next phase may start earlier, as long as each task's own `depends_on` are done.

## 14. Machine resources (binding)

- At most **16** agents work tasks at the same time (implementing or reviewing), counted across every running wave. The orchestrator starts no seventeenth. Load guard: an agent does not claim a task while less than a quarter of the processor is idle (the first line of `node scripts/heavy.mjs --status`); it waits 20 s and looks again. It does not wait for the 1-minute load average, which stays above 24 while a third of the processor is free (measured 2026-12-24; T-P6-136, D-29). A full check and a whole suite start through the heavy-run queue below, which applies the same measure itself. The cap was raised from 8 to 16 on 2026-12-03 by the owner ("make the work faster", "you can scale as you can, don't wait for the slots"); the load guard is unchanged and is the binding limit. **While a front-core spool job is backing off for load** (the runner's `status` or `jobs.log` shows the job waiting at a 1-minute load above 24), the orchestrator starts no new agent beyond **12** concurrent (agents already running finish), and it keeps **one agent-quiet nightly window** in which it starts no agents, so the runner's job can run; 16 stays the ceiling (owner-delegated agent panel, 2026-12-16, [D-20](../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 2). It was raised from 5 to 8 on 2026-12-01 by the owner, for the 32-core, 62 GB machine and after the §7 amendment removed the implementer's full check. Original basis for 5: a simulation of the remaining task graph shows more than 4 in flight does not shorten the programme (35.3 agent-days at 4 or more, 37.3 at 3, 55.0 at 2), while 9 agents produced the load of about 40 that caused the timeouts, the disk-full incident and the lock waits.
- **Heavy-run queue (T-P6-115, 2026-12-23).** Every full check and every whole package suite starts through the one queue of the machine; targeted tests, `--step` runs and the cheap gates stay outside it:

  ```sh
  node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check
  node scripts/heavy.mjs --kind suite -- npx vitest run packages/<pkg>
  # what runs and what waits
  node scripts/heavy.mjs --status
  ```

  It admits one full check at a time and three suites, or one suite beside a live full check (two from 02:32 to 07:45 on 2026-12-25, T-P6-167). The merge train adds `--train` and goes first. It has its own guard, applied at the moment of the start (T-P6-136, 2026-12-24): a run starts when at least a quarter of the processor was idle over the last 20 s (the time of niced processes counts as idle), and not in the 40 s after another start. The load average does not count there (only where `/proc/stat` cannot be read: at most 24, and 60 s), so an agent does not wait for the load before it calls the queue. Beside that, the memory must be there (T-P6-157, 2026-12-24): a full check starts at 24 GiB available, a suite at 16 GiB, each over the last 20 s; and the machine must not be waiting for its swap (T-P6-282, 2026-12-26): no run starts while more than 10 % of the last minute was lost to waits for memory (`full avg60` of `/proc/pressure/memory`). A run starts anyway once memory alone, its amount or its pressure, has held it back for 15 min. `--status` prints the readings and why the head of the queue waits. The wait as a whole has no time limit: start it detached. It passes the command's exit code on and gives it its share of the cores (`TSL_VITEST_WORKERS`). A killed `heavy.mjs` takes its command with it and frees its slot. A branch that does not have the script yet calls the copy of the primary checkout from its own worktree. A package suite that is already recorded green on the same code is not started again (`REUSED`, §9; `--fresh` starts it); only a clean worktree gets a record, so commit before a suite. Never set `TSL_SLOT_DIR` for a real run (that is a private queue), never remove a slot by hand, and never start a queued command inside another (exit 6). Limits and knobs: [`scripts/check-steps/README.md`](../scripts/check-steps/README.md).
- **Mutation runs deferred ([D-21](../.tasks/decisions/D-21-defer-mutation-runs.md), owner, 2026-12-17).** Until every task that does not wait on a mutation run is done, the dedicated runner is stopped: no attestation, spool survey, equivalence job or guard census runs, and the orchestrator does not dispatch the tasks D-21 parks. The rules below stay the rules for when the runner runs again; the 12-agent cap and the agent-quiet nightly window, tied to a backing-off front-core job, do not apply while it is stopped. **No Stryker at all until then (owner, 2026-12-22):** every local full check runs as `TSL_CHECK_PROFILE=ci pnpm check`, which skips check-step 68 and the test files that start Stryker, a mutant run or an enumeration (`CI_EXCLUDED_TESTS` in `scripts/lib/check-profile.mjs`); no agent runs that step or the Stryker-starting files on their own. Wherever this protocol or a task says `pnpm check`, this command satisfies it, and the handoff cites it. Hand-applied §7/§9 mutants and DRT harness mutation, which are not Stryker, continue; a diff that touches `scripts/drt-mutation.mjs` also runs `tests/drt-mutation-post-state.test.ts`, which the profile excludes.
- **Mutation runs (machine-wide).** At most **2** Stryker runs execute on the machine at the same time, across every worktree and wave (lowered from 3 on 2026-12-14 by the owner-delegated orchestrator: three runs at Stryker concurrency 8 hold the 1-minute load at about 44 on their own, so the load guard below starved every non-mutation gate for hours, T-P6-05 waiting 3 h for one census step; two runs leave room under 24). A run already started under the old cap finishes; no new one starts while 2 are live. From the D-16 plan commit (2026-12-14, [D-16](../.tasks/decisions/D-16-mutation-gate-scope.md)), **only the dedicated runner (`scripts/mutation-runner.mjs`) starts Stryker-class processes** (`stryker run`, mutation-enumerate dry runs, `mutation-(ledger|enumerate).mjs --worker`). No agent starts one, and no task acceptance criterion requires one. Area surveys, guard-census runs and early-warning runs are jobs on the runner's spool (T-P2-156). Of the 2 slots, 1 is for an attestation and 1 for a spool job; a spool job may also use the attestation slot while no attestation is queued or running ([D-20](../.tasks/decisions/D-20-front-core-cost-calibration.md) decision 2, live since T-P2-159's merge 475eaadcc), and the cap of 2 and the load-24 guard are unchanged. An agent run already live when this commit lands may finish; its result is progress evidence only, and none starts after. The interim allowance of one orchestrator-started agent run (front-core only) ended when T-P2-156 landed (2026-12-15, `a9d67d83b`): every area survey is now a spool job. Exception (not a task Stryker run): the fixture runs that committed test files start (`tests/mutation-*.test.ts` launching `mutation-(ledger|enumerate).mjs --worker` on their tiny fixture packages, seconds long) may run inside `pnpm check` and inside a §7/§9 targeted run of those files; they still wait for the 1-minute load guard (≤ 24), and are never used as area or package evidence. When counting live Stryker-class processes, exclude the counting shell itself (`pgrep -fc` matches its own command line, so it reads one too high). Agents kill survivors from runner reports and verify each kill by hand-applying the mutant and running the targeted vitest file (§7 format `mutation -> killing test`). Nothing mutation-related runs on CI (owner, 2026-12-13); CI only reads the ledger (steps 66/67). History: the load guard alone does not bound Stryker runs: it is checked only at claim and full-check time, and on 2026-12-03 eight runs claimed at load 11 (4 workers each, every test spawning `tsc --api`) drove the load to about 70 and risked load-induced Timeouts, which D-15 counts as undetected; on 2026-12-14 three Stryker-class processes were live against the cap of 2 because agents counted only `exec stryker run` and missed the runner's workers.
- **The dedicated mutation runner (T-P2-101, D-15).** `scripts/mutation-runner.mjs` (systemd `--user` units in `scripts/mutation-runner/`; install, start, stop, status and logs in its header) attests `main` package by package into the `mutation-ledger` branch from a detached worktree it owns outside the primary checkout. While a run holds its lock (`<state>/runner.lock`, `node scripts/mutation-runner.mjs status` shows it) it counts as **one of the 16 agent slots**, and its Stryker workers count against the cap of 2 above. They run as `node …/mutation-ledger.mjs --worker` and `node …/mutation-enumerate.mjs --worker`, which `pgrep -fc 'exec stryker run'` does not match: an agent counting runs adds `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`. The runner itself waits before each Stryker stage until the 1-minute load is at most 24 and fewer than 2 runs are on the machine. A run's Stryker concurrency follows the load at its start (`concurrencyFor`): up to **4** workers at a 1-minute load ≤ 12, fewer above, and up to **6** at load ≤ 6 (D-20 decision 2). From the same merge a survey is admitted on D-20's calibrated cost model instead of `SURVEY_COST_FACTOR = 2`, and a run whose measured worker-h reach its stop line stops and publishes `aborted-over-budget`. It runs at `nice` 19 and the idle I/O class, never takes `.git/tsl-main.lock`, and writes only to `mutation-ledger` (attestations and filing requests, which the orchestrator turns into §5-locked plan commits). Per D-16 its default package order is tsir, translate, front-core (a scoped attestation over `.plan/mutation-scope.json#front-core`), then the front refusal-guard census (T-P2-155). front-rest is measured only in idle windows and is advisory. It serves a job spool (T-P2-156) for narrowed surveys and census runs, which publish non-attestation reports to `mutation-ledger`. Phase exits that are ready at the same time are coalesced at one attested commit (H-16 frozen input). Until T-P2-154 lands, the runner code still follows D-15's package list; the D-16 order takes effect with that merge.
- Run only one heavy command at a time in a worktree. During development run the affected tests; run the full gate only where §7 and §9 require it.
- `export TMPDIR=$PWD/.tmp` in worktree shells, and remove the worktree after landing.
- Before a long run check `df -h /System/Volumes/Data`; stop and report below 5 GiB free.
- **Skipped full check.** The heavy phase of `pnpm check` refuses to start (exit 5) below `TSL_MIN_FREE_GB` (default 5 GiB) free on the temp volume or the worktree volume. When a required full check was skipped for disk, the handoff says so explicitly (`full-check: skipped (disk)`), and the reviewer or train must not merge on it: free space and run it first (§9).
- **Worktree hygiene.** After a task lands, the agent that merged it (reviewer or train) removes the worktree **and** its `.lake` and `.tmp`; if it could not, the implementer does. At each phase the orchestrator lists the stale sibling `tsl-*` worktrees (`git worktree list`) and reports their size (`du -sh`).
- **Checking `main` from a detached worktree.** Run the full check or check-step 10 with `TSL_CHECK_TRACKERS=1` exported (`TSL_CHECK_TRACKERS=1 pnpm check`; the strict form alone is `node scripts/check-plan.mjs --check-trackers`). A detached HEAD makes check-step 10 choose the advisory form (§2), so without it a stale tracker passes; `=1` forces the strict form and `=0` the advisory one. Run it on the merge result (after `--write`), not on a task branch: the trackers are stale on a branch by design (§5).
- A new worktree may clone a warm `.lake` with `cp -Rc <primary>/.lake ./.lake` (APFS clone, about 0.25 s) instead of a cold Lake build (about 69 s wall, 300 CPU-seconds). Do not enable Lake's artifact cache.

## 15. Federated task roots (binding)

`.tasks/` is a second task root of this plan (decision D-01 §1; the numbering is §15 because §14 is taken). `scripts/check-plan.mjs` loads `.plan/phases/*` and `.tasks/epics/*` into **one** graph, `pnpm check` gates both through check-step 10, and the two generated views are [`TRACKER.md`](TRACKER.md) and [`../.tasks/TRACKER.md`](../.tasks/TRACKER.md). Everything in §1 to §13 applies to `.tasks` tasks unchanged, with `.tasks` paths substituted; this section lists only the differences.

- **Programmes (T-P6-121).** The `.tasks` root holds programmes; the `PROGRAMMES` table of `scripts/check-plan.mjs` lists them, and every epic belongs to exactly one:

  | Programme | Finding register | Finding ids | Exit | Epics |
  |---|---|---|---|---|
  | R1 | `.tasks/FINDINGS.md` | `T<n>`, `B<n>`, `C<cc>.<n>` | `T-TRK-EXIT` | TRK, BUG, FLOW, REF, BLT, VAL, NAME, RUN, PIPE, CLAIM, CHK, OUT, SRC |
  | R2 | `.tasks/FINDINGS-R2.md` | `R<cc>.<n>` | `T-ARC-EXIT` | ARC, PAN, VERD, FORM, ORCL, CARR |

  A finding id is unique across the registers. Finding coverage (V5) is judged per programme: every finding of a register is closed by at least one task that is not dropped, a task closes only findings of its own epic's programme, and a programme's exit depends (transitively) on every task that closes one of its findings and is asked nothing about another programme's. A programme with no epic directory is dormant: its register and exit are not required; with one epic directory, both are. Where §6 step 5 names `.tasks/FINDINGS.md`, use the register of the epic's programme.
- **Ids and fields.** `.tasks` ids are `T-<EPIC>-NN` (two digits, optional letter) and `T-<EPIC>-EXIT`; `phase` holds the epic code. The schema is the `.plan` schema plus four fields, **required** in `.tasks` tasks and **forbidden** in `.plan` tasks: `decision` (at least one decided D-NN), `findings` (at least one id of the finding register of its epic's programme, except in EXIT tasks), `fulfils` (`.plan` tasks whose acceptance the task delivers), `relates` (informational).
- **`priority`.** In `.tasks`, `critical-path` means soundness-bearing: a miss is a silent wrong translation, a false claim level, or a spurious or missed DRT divergence. `normal` means structural. Eligible `critical-path` tasks are preferred, as in §3.
- **One graph.** `depends_on` resolves across roots in both directions, ids and CCRs are unique across roots, a cycle through either root is an error, and a `done` task never depends on a non-`done` one.
- **V8, static serialisation.** Two open `.tasks` tasks whose `touches` overlap (append-only and regenerated files excepted, §8) must be ordered by `depends_on`. The order is decided in the plan, not by whoever claims first. An overlap on a §8.1 shared hub that the pair may hold shared (neither lists it in `hub_exclusive`) needs no edge (§8.1 rule 7).
- **V10, in-flight waits.** An open `.tasks` task that touches a file of a claimed, in-progress or in-review `.plan` task must list that task in `depends_on`. `.tasks` work never edits those files and never takes over those tasks, except under the §5 stale-claim rule. A §8.1 shared hub that the pair may hold shared needs no wait (§8.1 rule 7). V9 (an active overlap) is a warning, as for `.plan` pairs.
- **`fulfils`: paired claims and merges.** A `.tasks` task that fulfils a `.plan` task claims it in the same commit with the **same owner**, and the reviewer merges the pair together after re-running the `.plan` task's acceptance (§9). If another agent claims the target first, a plan commit converts the edge to `depends_on`.
- **Epic exits.** `T-<EPIC>-EXIT` depends on every task of its epic, measures the decision's Verification section, runs the deletion check, verifies that tests were replaced, appends new domain terms to `.plan/GLOSSARY.md` and writes `.tasks/reports/<EPIC>-exit.md`. Each programme's exit (`T-TRK-EXIT` for R1, `T-ARC-EXIT` for R2) closes it: the exit depends on every task that closes a finding of the programme's register, and proves every one of those findings closed and every `fulfils` target of the programme's tasks done.
- **Phase-exit edges.** An ADR is accepted only when the code obeys it, so the `.plan` phase exits wait on the epics that restore their ADRs: T-P2-EXIT on T-BUG-04, T-P3-EXIT on T-FLOW-EXIT, T-P4-EXIT on T-VAL-EXIT, T-PS-EXIT on T-RUN-EXIT, T-CLAIM-EXIT, T-BUG-01 and T-BUG-02, and T-P5-03c on T-RUN-01 (D-01 §3).
- **Decisions bind like ADRs, for implementers.** An implementer who finds a `D-NN` wrong follows §10 (record the evidence, set the task `blocked`, propose a superseding `D-NN`) and never improvises. When a decision and a task disagree, the decision wins; when a decision and this protocol disagree, this protocol wins.
- **Human gates.** A gate is open or resolved as in [DECISIONS-NEEDED.md](DECISIONS-NEEDED.md); the loader reads a gate as resolved when its row says **Resolved**.
- **Commands.** `node scripts/check-plan.mjs` validates both roots; `--write` regenerates both trackers; `--check-trackers` turns a stale tracker into an error (§2). The former stand-alone `.tasks` tracker script is deleted (T-TRK-10); V12 rejects a citation of it in live text. The closed list of historical text that may keep one, with the reasons, is `SHIM_CITATION_EXEMPT` in `scripts/check-plan.mjs`.

## 16. Work by objective (owner instruction, 2026-12-26, [D-34](../.tasks/decisions/D-34-work-by-objective.md))

Applies to a wave whose prompt names §16. Tasks claimed before it end under the rules they started with.

1. **Owner.** One agent owns an objective of [OBJECTIVES.md](OBJECTIVES.md) at a time. It takes the cases in the order it finds best; the gates and `depends_on` still hold.
2. **Slice.** One general rule and all the cases it closes. The owner claims those cases in one plan commit (§5), all with the same `owner`; their `touches` may overlap each other. The branch is `tsl/<objective>-<slug>`, the worktree `../tsl-<objective>-<slug>`. §3 rule 4 and D-19 still hold against every other owner.
3. **Record.** The slice has one handoff entry, in the file of its first case; the other cases get one line that names it. Every acceptance criterion of every case is ticked with its result.
4. **Review.** One independent review and one gate (§9.2) for the slice. It merges whole. A case that is not ready goes back to `todo` with a line that says why, and does not hold the others.
5. **Findings.** The same cause is fixed in the slice. Another cause is one line in *Found on the way* of the objective that owns it, by a plan commit. A false result gets a critical-path task and the edge of T-P6-316 as before, an accepted program that Lean rejects gets the edge of T-P6-332.
6. **End.** An objective is reached when its cases are `done` or `dropped`, its *Found on the way* list is empty, and its *Done when* is shown by a test or a measure. T-P6-EXIT needs all of them.
