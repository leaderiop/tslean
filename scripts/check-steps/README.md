# Check-step modules

Add one idempotent `NN-<slug>.mjs` module for each new `pnpm check` gate. A module exports a non-empty `title` string and a `run()` function; `run()` may be asynchronous and must throw, exit non-zero, set a non-zero exit code, or return a non-zero numeric status on failure. Modules must not write tracked files.

The numeric bands define execution order:

- `10`–`19`: static checks; run before the fixed legacy chain
- `40`–`49`: Lean preparation
- `50`–`59`: Lean builds
- `60`–`69`: package typechecks and tests
- `70`–`79`: front-end and TSIR checks
- `80`–`89`: DRT and SMT checks
- `90`–`99`: report checks

Within a lane (see "Steps side by side") the modules run in the order of their two-digit prefix and then filename. Add a new file rather than editing `scripts/run-check.mjs`.

## Run order and timing

`scripts/run-check.mjs` runs, in this order: the static band (10–19) and the spec gates; then the **heavy phase**, which holds the machine-wide full-check slot (see "The heavy-run queue"): the Lake builds, and beside them the legacy chain (contracts, then the `check(...)` fixtures through a bounded pool, then the report scripts) and the steps that touch no build; then **vitest**, which reads the builds (the oracle and DRT tests run `lake build tsl-oracle` themselves), and beside it the steps that read them too.

Every step prints `STEP <name> <ms>` as it ends. At the end of the run, green or red, a `STEP-SUMMARY` table lists all steps slowest first. A step name is the module file name without `.mjs` (`82-lean-seam`), or `check:<fixture>+<proof>`, `contract:<fixture>`, `script:<name>`, `static:<name>`, `lake-build:EffectLean`, `slot-wait`, `vitest`.

## Steps side by side (T-P6-493)

In the full check a step says with `export const lane` what may run beside it (`scripts/lib/step-lanes.mjs`). `--step` runs what it names one after the other.

| `lane` | The step | It runs |
|---|---|---|
| none | may write into `.lake/build`; every new step, until its traces are looked at | alone in its lane, in the order of the names, before the tests |
| `"beside-builds"` | reads and writes nothing of `.lake/build`, and writes nothing that another step reads | beside the builds, two at a time |
| `"beside-tests"` | reads the builds, and writes nothing that a test reads | beside vitest, one at a time |

Look at what a step really opens and writes before it gets a lane (a system-call trace), not only at its code. Such a step runs in a process of its own (`scripts/lib/step-child.mjs`), and its output is printed whole when it ends. A red step ends the check, and with it what runs beside it. `TSL_CHECK_JOBS=1` runs everything one after the other.

A module that only runs one test file names it with `export const judgedBy`. The full check does not run it a second time: the step is green when the tests found that file green, by a record or by a run, and red when they did not, when the file was excluded, or when it is in the list of known failures.

## A step that is not repeated (T-P6-118)

A slow, deterministic step can declare everything its result depends on. In a local full check it is then reused when it was green on the same inputs, in any worktree of the machine:

```
REUSED 51-lake-tslean-tests <hash> 2026-12-24T03:10:00.000Z
```

The `STEP-SUMMARY` counts reused steps apart from the steps that ran. GitHub CI, `TSL_CHECK_PROFILE=local`, `TSL_CHECK_FRESH=1` and the first full check of a commit of `main` in a day (23 hours) run every step. `--step` always runs what it names, and records it.

To opt in, export `inputs` from the module (the fields are described in `scripts/lib/step-record.mjs`):

```js
export const inputs = { files: ["lean/TsLean", "scripts/x.mjs"], optional: ["lakefile.lean"], tools: ["lean"] }
```

- **An input left out hides a failure.** Derive the list from what the step really opens (a system-call trace, for example `strace -f -e trace=file`), not from reading the code. Declare directories rather than files. A step whose inputs cannot be stated completely does not opt in. Add the step's list to the table in `tests/step-record.test.ts` too, so that nobody drops an entry unseen.
- The step's module, the Node binary, the time zone and the variables that can reach a step (`ENVIRONMENT` in the library) are always inputs. Where a step reads another variable, its `inputs` states it in `values`, or throws when it is set. A path that does not exist, a tool that does not answer or an unknown field means that the step runs and nothing is recorded; the run prints why.
- Only a run that returns `0` is recorded, and only when its inputs did not change meanwhile. A red run drops the record of the same inputs.
- `--step` runs what it names whatever is recorded; `--step --kept` takes a record as the full check does. The gate gives it for the steps that make committed files again and compare (`MADE_BY_STEP` in `scripts/lib/generators.mjs`, T-P6-684). Such a step is the only run of its generator: when a file is old it is red, leaves the new one in `.tmp/made/<step>`, and says what in it has moved. `node scripts/take-made.mjs <step>` puts it in its place and records nothing: only a run of the step itself that was equal to the committed file does.
- A reused step builds nothing: a later step must not depend on what it leaves in `.lake/build`. What is left there of another commit, step `80-old-compiled-files` removes before the tests: `ts-lean verify` reads every compiled file, and a test that read an old one leaves no record (T-P6-713). Lake's build products are not inputs, they follow from the sources and the compiler.
- Records are small files in `${XDG_CACHE_HOME:-~/.cache}/tslean/check-steps`, used for seven days. Deleting them is always safe.

## Knobs

All optional. Defaults are chosen for a shared 12-core machine.

| Variable | Default | Effect |
|---|---|---|
| `TSL_VITEST_SERIAL=1` | off | Every vitest project runs its files one at a time (the behaviour before T-TRK-02). Use it to debug an order-dependent file. |
| `TSL_VITEST_WORKERS` | `4`; an admitted run: its share of the cores (below) | Worker processes of the `unit` project (Lean-free files) and, unless `TSL_VITEST_SPAWN_WORKERS` differs, of the `spawning` project too: one shared pool. Clamped to 4–16. An admitted run lowers a larger value to its share. |
| `TSL_VITEST_SPAWN_WORKERS` | same as `TSL_VITEST_WORKERS` | Worker processes of the `spawning` project (files that start lake, lean, the CLI or tsl-oracle). A different value is allowed, but vitest then runs the two projects one after the other (spawning first), which is slower: measured 425 s with 2 against 285 s shared at load 9. |
| `TSL_CHECK_JOBS` | `min(4, cores/3)` | Width of the in-process pools (the `check(...)` fixtures of `run-check`, the 47 fixtures of step 14). `1` restores the serial loop. |
| `TSL_SLOTS` | `floor(cores/4)`, at least 1 | Capacity of the machine-wide semaphore taken for the heavy phase of a partial run (`--step`, `--vitest-only`). The full check takes the one full slot of the heavy-run queue instead. `0` or a non-integer is rejected. |
| `TSL_SLOT_WAIT_MIN` | `120` | Minutes the heavy phase waits for a slot before failing with exit 6 (the message names the holders). |
| `TSL_PARTIAL_OK` | unset | `1` makes a successful partial run (`--step`, `--vitest-only`, `--ratchet-report`) exit 0 instead of 3. Never needed for `pnpm check`. |
| `TSL_CHECK_FRESH` | unset | `1` runs every check-step and every test file, also one that was green on the same inputs (see "A step that is not repeated"; test files: `scripts/lib/test-reuse.mjs`). Any other value is refused (exit 2). |
| `TSL_CHECK_STEPS_DIR` | `scripts/check-steps` | Read by `--step` only (the full run ignores it): the directory whose modules `--step` discovers. For the run-check tests, which use a scratch directory. |
| `TSL_SLOT_DIR` | `$XDG_STATE_HOME/tsl-check-slots`, else `~/.local/state/tsl-check-slots` | Where the slot directories and the heavy-run queue live: one directory for all worktrees (until T-P6-115 it followed `TMPDIR`, which every agent points at its own worktree). Setting it makes a private queue: for tests only. Each slot holds an `owner.json` (pid, host, start time, process start time, worktree, label). A slot whose owner is provably dead on this host (pid gone, or the pid now belongs to another process) is reaped; an owner on another host or with an unreadable record is never reaped. |
| `TSL_MIN_FREE_GB` | `5` | The heavy phase refuses to start with less free space on the temp volume (and the worktree volume). The message names the `find` command that lists stale `tsl-*` directories; nothing outside the worktree is ever deleted by the script. |
| `TSL_CHECK_PROFILE` | `ci` when `GITHUB_ACTIONS=true`; else, while mutation is deferred (D-21), the `ci` skips with the D-21 reason; else `local` | T-P4-22, owner decision 2026-12-13 ("do not run mutation tests on ci"; `scripts/lib/check-profile.mjs`). `ci` (set by `.github/workflows/check.yml`) skips check-step 68, excludes the six Stryker-launching test files from every vitest project, and makes step 65 refuse `TSL_MUTATION=pr\|nightly`; each skip prints one line ending in "skipped on CI (owner decision 2026-12-13)" and the step summary counts them apart. `local` skips nothing. Any other value is refused (exit 2). **While `MUTATION_DEFERRED` is true in that module** (D-21 item 6, T-TRK-46), unset or empty outside CI skips, excludes and refuses the same as `ci`, and each line names D-21. An excluded test file then needs `TSL_CHECK_PROFILE=local`, also in a direct `npx vitest run <file>`. |

The vitest phase's echo cuts every line at 10,000 characters and names how many were cut (`scripts/lib/line-cap.mjs`, T-P4-22: a 2 MB line stalled the GitHub log for an hour); the JSON report and the unhandled-error scan read the whole output.

`TMPDIR` of every child is `<worktree>/.reports/tmp/check-<pid>` (git-ignored) and the directory is removed when the run ends, green or red, so vitest's `tsl-scenario-*`, `tsl-verify-*` and axiom-audit scratch directories go with it. Directories of dead earlier runs in `.reports/tmp/` are swept at the start.

A plain run of vitest has one too (T-P6-707, `ownFolder` in `scripts/lib/temporary-room.mjs`): `tr<pid>-…/t` in its `TMPDIR`, else in `/tmp`. It removes the folder at its end, green or red. When a run is killed the next one removes it: from its `TMPDIR` and from `/tmp`, and only when it is certain that nobody uses it. The folder is of the same user, has the whole name (`tr`, `tm` or `tsl-measure-`, a process number, six letters) and `t` in it; the number lives nowhere, containers included; the folder was made since the machine started; no process of the user names it or works in it, and none that cannot be asked began after it. In any doubt it stays, also when the number was given again. No test clears the real `/tmp` or the `.tmp` of the tree. A run that is in the folder of a check or of another run makes none. What a program or a test writes to `/tmp` by that name is in no such folder and stays when it is killed. Below 15 % free file entries or space (15 GiB on a large disk) the gate names what holds the most, and goes on; below 5 % nothing starts.

## The heavy-run queue (T-P6-115)

`node scripts/heavy.mjs --kind full|suite [--train] [--part first|stress] -- <command>` waits for room on the machine, runs the command and passes its exit code on. PROTOCOL §14 says which commands must use it. `--status` prints what runs and what waits.

- **Limits** (`RUN_LIMITS` in `scripts/lib/check-slots.mjs`): four runs, at most one of them a full check, which starts when at most one suite is live (T-P6-433). What holds a suite back is the guard; four is what the guard can let start on a machine that does nothing else, a quarter of the processor each.
  - **Why no smaller count.** On 2026-12-27 at 22:23:50 one suite ran beside a full check, 58 % of the processor was idle and six suites waited. In a reading every 30 s from 22:12 to 22:28 the head of the queue was held by the count alone 23 times, and in 20 of them a quarter or more of the processor was idle, with 43 GiB of memory or more available.
  - **Four stays** (2026-12-28, by the rule below). The first six full checks with it (a6dd9e483, c9be51a34, 48232781a, bb0971030, 84b18337e, f67b55d04) were all green. Of the files they ran, 460 results could be compared with a time from before; the median ratio is 1.02 (by check: 1.30, 0.64, 1.32, 0.57, 0.88, 0.68), and 0.93 for the files that had taken 5 s or more.
  - **Going back.** The owner of T-P6-433 reads the first six full checks of the sentinel that start with it, when the sixth has ended, and writes the result here; a restart of the sentinel after a red one goes on counting. `together` goes to 3 for either of these:
    - Two of the six are red without a defect in the code: `exit` in `history` is not 0, and the failing step passes alone on the same commit.
    - The full check got slower. The runs have no equal lists of files (26 to 75 of about 900 ran in the six before), so each file is compared with itself: its time in one of the six against its time in the last sentinel log before the merge that ran it. The median of all these ratios is above 1.5.
  - **Two beside a full check was tried before** on 2026-12-25 (T-P6-167) and taken back by its own rule: 2 of the first 5 sentinel runs were red without a defect in the code, the failing step passing alone on the same commit (164b6bb4e: a census worker over its 120 s; 5c89d7143: a line of the TypeScript server's shutdown in a compared diagnostic). Both causes are repaired since, and the guard for the memory pressure (below) came only after that trial.
- **Order**: `--train` first (every run that a merge about to happen waits for, a suite of its gate too; refused with exit code 2 to a run that neither a gate nor the watcher of `main` has started, T-P6-447), but behind a full check that has waited 15 minutes (`FULL_YIELD_MS`, T-P6-433: a stream of gates kept the check of the sentinel out), then arrival, then the stress parts (`--part stress`, T-P6-376) that have waited for less than 15 min (`STRESS_YIELD_MS`); after that a stress part has its place by arrival. It may yield because no merge waits for it: `--part` is for a front suite for which `heavy.mjs --parts` gave exit 0; at exit 3 the suite runs whole, in its place by arrival (PROTOCOL §9.2 rule 3). `--part` takes `packages/front` alone. While a `heavy.mjs` from before that rule waits too, all go by arrival, so that every waiter sees one order. A run that does not fit holds back the runs behind it, so suites cannot starve a full check. One exception: while a full check is live, a suite may pass a second waiting full check. Nothing passes a waiting train.
- **Guard** (T-P6-136): a run starts when at least a quarter of the processor was idle over the last 20 s (`MIN_START_IDLE`, `IDLE_WINDOW_MS`), and not in the 40 s after the previous start (`IDLE_SETTLE_MS`). Every waiting run reads `/proc/stat` itself, also while others are ahead of it, so its window is full when its turn comes. Nor does a run that finds an empty queue measure again what was measured a moment ago (T-P6-656): every run of the queue keeps its readings of the processor, the free memory and the memory pressure in `cpu-readings.json` of the slot directory, one about every 4 s. A run counts those that cover the last 20 to 30 s, for the processor only when they are not from before the last start. Of the memory the worst of the last 20 s counts, the kept readings with its own. Time spent waiting for a disk counts as idle. Where `/proc/stat` cannot be read, the guard is a 1-minute load of at most 24 and a pause of 60 s.
  - **A landing does not look at the processor** (T-P6-703, 2026-12-30): a run with `--train` waits for the memory alone, not for a quarter of the processor and not for 40 s after another start. The weights share the processor, and on a machine where agents work it is never idle: in the gate of that day its suites waited 51 to 355 s each, at 0 % idle. A full check that has waited 15 minutes goes before the landings, so it does not look at the processor either; it would hold them back until the machine is idle.
  - **Work of low weight counts too** (T-P6-482, 2026-12-28): what a scope with a `CPUWeight` of at most 20 used, when it is beside the scope of the run (`app.slice` of the user, where `systemd-run --user --scope` puts both; the kernel compares the weights of siblings only). A run has the weight 100. The guard does not count all of that use, but what the weights take from it under full load: five busy scopes of 20 keep half of the processor. Everything else is busy as before: scopes of a higher weight, other users, a run that has no scope, niced work (T-P6-447, below). For a run that stands back only idle time counts. Memory is not freed by a low weight, so that guard is the same. Measured on 2026-12-28 at 10:04: two suites of a landing waited for a quarter of the processor while scopes of our agents with weights of 5 to 30 used about 17 of 32 cores.
  - **Runs that stand back** (T-P6-447, 2026-12-28). A suite without `--train`, a single step outside a gate, every check of a `gate.mjs --only` that somebody starts by hand (T-P6-703: no landing waits for it; below `gate-together.mjs` one does) and every plain `vitest run` outside the queue has a scope with `CPUWeight=5` (`STAND_BACK_WEIGHT`; the others have 100), so a landing and a full check start on what it uses, as the line above says. **All of them are in one slice, `app-tsllow.slice`, which has that weight as a whole** (T-P6-709, 2026-12-30): with a scope of its own beside a suite, each counted by itself. Measured with a made-up gate, 8 or 16 busy threads of weight 100 on 8 cores, against ten low runs of two busy threads each: they had 2.6 to 3.0 of the cores with a scope each and 0.4 to 0.8 in the slice. The dash is wanted: it puts the slice into `app.slice`, beside the scopes of the other runs, where the line above counts it. The first run of each of the two sorts starts without looking at the processor, because other users can fill it for as long as they like; memory counts for all.
    - **It holds no place** (`mayStart`). A landing and a full check count only runs of their own sort, live or waiting, and their start does not wait the 40 s after one that stands back. Such a run takes a place that the others leave free, after every run before it in the queue; one of them may always be live, and after 30 minutes (`LOW_YIELD_MS`) it starts beside landings that follow one another for hours. Its slot is `slot-low-suite-<i>`, or `slot-low-<i>` for a single step. On 2026-12-28 a suite with weight 5 held the fourth place for an hour while a landing waited with 41 % of the processor idle.
    - **A suite gives way while it runs** (T-P6-662, 2026-12-29). When a run of a landing, or a generator that its place runs before the gate (`scripts/lib/generators.mjs`), has waited longer than 60 s, `heavy.mjs` ends the command of a suite without `--train` (SIGTERM, SIGKILL after 10 s), gives the place back, and starts it again when it is next. The run that was ended has no result, whatever its exit code; the test files that were green by then keep their records. A suite below a gate and a generator never give way, nor does one that has been in the queue for 30 minutes (`mustGiveWay`), which else would be ended again and again. While a run of a landing is live or waits, one such suite is live at most. Beside a generator, live or waiting, none starts; one that is live already goes on until the generator has waited for 60 s. A generator itself waits for no suite of a task and no landing, only for another generator.
    - **All generators of a change in one place** (T-P6-670, 2026-12-30): `node scripts/run-generators.mjs [<base>]` runs those that the changes since <base> (`main`) ask for, in the order of `MAKERS`, and asks the queue once. What one wrote can ask for the next. The first red one ends it with its exit code. When none is asked for, it takes no place. Those that take minutes are check-steps and run in the gate; `--long` runs them before it (T-P6-684, above). The queue takes it for a generator, as above. `gate-together.mjs` still runs each of its own with `--train`: between two of them it commits and compares what the first wrote, behind each branch.
    - **What still counts** is its memory: a landing's suite needs 4.2 GiB more for each live one, since that memory is in use. And a `heavy.mjs` from before this rule queues by its own.
    - **Why not `nice`.** The processor is shared between scopes first, and `nice` counts only inside one. Two busy processes on one core for 8 s: in one scope nice 19 got 1.71 s beside 7.81; in two scopes 3.98 beside 3.97; with weight 5 0.96 beside 7.49. So niced work is not free any more, as it was counted from 2026-12-25 on, and that of another user never was.
    - **What it is for.** From 01:10 to 02:16, while a landing waited, 3 % of the processor was idle, 30 % went to our own runs outside the queue and 5 % to the landings.
    - **What it costs.** The same eight test files at the same time with weight 5, 20 and 99, two workers each, on a machine with 2 % idle: 257, 221 and 185 s. No test met its time limit; the largest stretch of a slow single test was 2.7 (7.3 to 19.7 s).
    - **By hand**, for something that is not vitest: `node scripts/low.mjs [--memory <GiB>] -- <command>` (T-P6-706). Not `systemd-run` with a weight alone: that has no limit on its memory.
    - **A gate that is ended** takes the stress part with it that it started, and a run whose worktree moved while it waited says so.
    - **Without systemd** nothing stands back, and only idle time is free.
  - **Why not the load average.** Measured for 20 min on 2026-12-24 (32 cores, one reading per second): the 1-minute load was above 24 in 97 % of the readings, and in half of those a quarter or more of the processor was idle. A quarter is 8 cores; a suite used 5 to 7 at its peak.
  - **Why 20 s.** Over 5 s the answer changed 66 times in that recording, over 20 s 32 times, over 30 s 24 times. The mean error against the share of the next 60 s was 0.132, 0.116 and 0.113: a longer window only makes the wait longer.
  - **Why 40 s.** Three queued `packages/front` suites reached their full use of the processor 7 to 12 s after their start. With a window of 20 s and up to 3 s between two readings, that shows after 35 s.
  - **Knobs**: `TSL_HEAVY_MIN_IDLE` (a share, `0.25`), `TSL_HEAVY_IDLE_WINDOW_MS`, `TSL_HEAVY_SETTLE_MS`, `TSL_HEAVY_POLL_MS`, `TSL_HEAVY_LEFT_MS`, `TSL_HEAVY_NAME_HOLDERS_MS`, `TSL_HEAVY_MEMORY_WAIT_MS`, `TSL_HEAVY_MEMINFO`, `TSL_HEAVY_PRESSURE`, `TSL_HEAVY_STAT` (files to read instead of `/proc/meminfo`, `/proc/pressure/memory` and `/proc/stat`), `TSL_HEAVY_SLICE` (the folder whose groups of low weight are read), and `TSL_HEAVY_MAX_LOAD`, which replaces the whole guard, memory included, by a limit on the 1-minute load. They are for the tests and are read only with a private `TSL_SLOT_DIR`.
  - `--status` prints the idle share of the next 2 s beside the bound and the 1-minute load, then the available memory and the memory pressure beside their bounds, and at the end of a waiting run's line why it waits: always for the head of the queue, unless a copy of `heavy.mjs` from before T-P6-157 holds the ticket.
- **A run that is killed** (T-P6-723). When `heavy.mjs` is killed outright, its watchdog ends the process group of the command (SIGTERM, SIGKILL after 10 s) and then its scope, in which also a child with a group of its own is. On 2026-12-30 the watchdog was killed too, three stopped processes stayed, and one of them in the group of the command held the slot for 38 minutes.
  - The slot now records the exact name of the scope. A run that waits ends that scope, 20 s after it first saw it (`LEFT_MS`), if no process has the number of that `heavy.mjs` any more and the name of the scope holds the same number (`scopeLeftBy`).
  - In every other case it ends nothing: no scope recorded, no systemd, or another process has the number now. After a minute of waiting each run says once which runs hold the slots and what their processes do, and for a run that was killed also how to free its slot.
  - What nobody waits for stays: only a run that waits looks.
- **Memory** (T-P6-157): beside the processor condition, a full check starts when at least 24 GiB were available over the last 20 s, and a suite when 16 GiB and 4.2 GiB more for each live suite were (`START_MEMORY`, `MEMORY_PER_LIVE_SUITE`; the lowest `MemAvailable` of `/proc/meminfo` in the window counts). Where that file cannot be read, the processor alone decides. A live suite with eight test files at a time counts with what it may still take instead of the 4.2: 13 GiB (`WIDE_MEMORY`; `cli` took 12.6 at most in a landing) less what its processes hold now, for a full check too (T-P6-703). Without the pause of 40 s the next suite would else start into memory that this one is about to take.
  - **Measured peaks.** On 2026-12-24 from 23:05, for 40 min, every 5 s: the process trees of the live slots, resident memory with shared pages split between their users, plus swap. `packages/front` 4.2 GiB, `packages/translate` 4.2 GiB (two runs), one run of `packages/tsir packages/front packages/translate` 6.4 GiB, a green full check with 8 workers 15.4 GiB. A spike between two readings is missed, and the vitest phase of T-P6-115 peaked at 20.2 GiB (table below), so that value counts for the full check.
  - **Why 24 and 16.** A new run needs its own peak, and the run beside it is usually far below its own: the full check held 4.8 GiB in the median and reached its peak in the last third. A full check: 20.2, and 4.2 for the live suite. A suite: 4.2, and 11 for the live full check; each live suite may still have its peak of 4.2 before it (T-P6-433). The windows of that recording had 16 GiB in 87 % and 24 GiB in 61 % of the time; the longest time below was 2 min and 6 min.
  - **Why the lowest reading of a window.** The available memory fell from 36 to 14 GiB within 38 s and was back at 30 GiB 84 s later, while the slots together held less than 13 GiB: other processes took it.
  - **Why swap in use and `some avg10` are no measure of the amount.** `some avg10` of `/proc/pressure/memory` was 10 or more in 32 of 445 readings, and 24 of those had 24 GiB or more available; it was below 10 in 55 of the 61 readings with less than 20 GiB. It counts every stall, also of a process at the limit of its own cgroup, which more free memory does not end. Pages swapped out hours ago stay in swap, so swap in use says nothing about now.
  - **Memory that never comes back.** Once memory alone has held a run back for 15 min (`MEMORY_WAIT_MS`), it starts without it, and its start line ends in "below 24.0 GiB after a wait of 15 min". Time behind another run, behind a busy processor, in the pause after a start or with enough memory does not count. It does not reset the sum either: a processor that is busy now and then would make the wait endless. All but one of 92 recorded package suites ended within 15 min, so a suite that was live when the wait began has given its memory back by then; what is still missing belongs to somebody outside the queue. The other conditions still hold after that. The runs behind it wait too: the order does not change. The amount and the pressure (below) share these 15 min.
  - **Judging a red run later.** The line `heavy: slot-full-0 after …` at the top of its log has all readings of its start. While it runs, they are also in the owner record of its slot (`measure`). A `pnpm check` without `heavy.mjs` has no guard and no readings.
- **Memory pressure** (T-P6-282): no run starts while more than 10 % of the last minute was lost to waits for memory (`MAX_START_PRESSURE`): `full avg60` of `/proc/pressure/memory`, the share of the time in which a processor had work and all of it waited for memory. The bound is the same for both kinds. Where the file cannot be read, nothing changes.
  - **Why the amount is not enough.** `MemAvailable` counts memory that can be freed, not how long that takes. Measured on 2026-12-26 from 05:59, every 5 s for 105 min: 466 of 1,238 readings were above 10 %, and 207 of those had 24 GiB or more available, 388 had 16 GiB or more.
  - **Why 10 %.** The vitest phase of three full checks of the sentinel; the slowdown is the median over the test files of 2 s or more, each against its fastest time in five green checks between 2026-12-25 14:01 and 2026-12-26 01:50.

    | Check | Mean pressure | Slowdown | Vitest | Result |
    |---|---|---|---|---|
    | 8b17e7091 | 5.5 % | 1.3 | 1,521 s | green, 2 load flakes |
    | 75f69f2ea | 9.5 % | 1.9 | 2,408 s | green, 3 load flakes |
    | af8113fb4 | not recorded | 2.1, a tenth of the files above 4.1 | 3,129 s | red, 18 tests in 9 files beside the known ones |

    The next check, 25f579eb6, was red too (a starved DRT worker, T-P6-281); `full avg300` was 20.5 % during it. Of 68 test files of 20 s or more in the two recorded runs, the 11 below 3 % took 0.8 times that fastest time in the median, the 19 at 3 to 5 % 1.1 times, the 20 at 5 to 10 % 1.6 times, the 18 at 10 to 15 % 2.1 times. The load of the processor rises with the pressure, so not all of that is the memory.
  - **Why `full avg60`.** `some` counts every stall of a single process. `avg10` crossed the bound 78 times in the recording and `avg60` 36 times; `avg300` still held runs back for up to 15 min after a peak. The kernel keeps the average, so a machine with room loses no time: the first reading of a run already covers the minute.
  - **What it costs.** Replayed over the recording, on a machine that lost 9.8 % of its time: a run that could start at any reading waits in 38 % of the cases, 43 s in the mean and 8 min at most, so the limit of 15 min was never reached. Before this guard the sentinel's checks waited 22 s in the median and 259 s in the mean on 2026-12-25 (32 runs), and 36 s and 122 s on 2026-12-26 until 06:00 (10 runs).
  - **What it cannot do.** It reads the start only, and the pressure of the last minute says little about the next 20 (correlation 0.2 at 10 min, none at 20). It keeps a run out of a storm that is there; one that begins later still slows it down. The pressure at the start of af8113fb4 and 25f579eb6 is not known, so neither is whether this guard would have held them back.
  - **Pressure that rises during a full check.** It was above 10 % in 39 % of the readings with a live full check. A suite, which may otherwise start beside it, then waits like any other run, for at most the 15 min: it would take memory from the tests that already wait for it. The full check itself goes on; nothing is paused or stopped.
- **A limit on the memory of a run** (T-P6-444, `scripts/lib/memory-scope.mjs`): a suite may take 16 GiB and a full check 40, without swap (`MEMORY_LIMITS`). `heavy.mjs` starts the command in a scope of systemd, and the kernel ends that scope alone. The run is red with exit code 137, has no record, and its last line names the limit, the peak and the test files that were live.
  - **Why.** On 2026-12-27 at 23:20:27 the kernel ended one process of a run that held 56.8 of the 93 GiB. Until then every run beside it stood still.
  - **Why 16 and 40.** What whole runs held on 2026-12-28, by the counter of their own slot, shared and anonymous memory and swap, with the files of a `/tmp` in memory:

    | Run | GiB held | Share of the limit |
    | --- | --- | --- |
    | full check of `main`, green (be0e1fce1; its `TMPDIR` is on the disk) | 18.4 | 46 % |
    | `packages/front`, whole | 6.4 | 40 % |
    | `packages/translate`, whole, in a gate | 4.8 | 30 % |
    | `packages/translate`, whole, `TMPDIR` unset, 5,022 tests (its last line: 4.6 counted, 3.5 held) | 3.5 | 22 % |
    | `ts-lean verify` with the digest | 4.7 | 29 % |
    | `record-tsir.mjs --check` | 3.4 | 21 % |

    None of these runs reached half of its limit. The older peaks above, 6.4 GiB for a suite and 20.2 for a full check with 8 workers, fit too. A full check with 12 workers held 31.7 GiB (table below): who raises the number of workers raises the limit first. The kernel also counts the files it keeps for the run, and drops those first.
  - **`pnpm check` without `heavy.mjs`**, single steps too, enters a scope of 40 GiB when it takes its slot. There the kernel ends the largest process only, so `run-check.mjs` lives on, says so and ends with 137.
  - **Who shares the processor with whom.** Processor time is shared between the scopes first, and `nice` counts only inside one. Measured on one core with two busy processes: in the same scope nice 19 leaves 1.7 s of 9.5 to the nice one, in two scopes it gets half. So a run of the queue gets as much as all work outside the queue together, and `nice` before `heavy.mjs` does not make it step aside. T-P6-447 decides which run steps aside.
  - **What was live at such a death leaves no record**, also when it is green: a test file or a step can overlook that its child is gone, and the next check would take that green for its own (`harmSince`). What ended before or began after keeps its record. Files that run together in one vitest never have a record that a check reuses, and the daily run is not counted as the one of the day.
  - **At its end** each run says how much memory it took: all that the kernel counted, and the part that was held, which is what the processes have and the files of a `/tmp` in memory. The kernel cannot drop that part. The peaks above leave the files of `/tmp` out.
  - **Tests of it.** `tests/heavy-queue.test.ts` finds no systemd when it runs alone, and takes the watch; the rows with a real scope are in `tests/memory-scope.test.ts`, `tests/test-reuse.test.ts` and `tests/suite-record.test.ts`, which find the user's systemd by themselves (`tests/support/user-systemd.ts`).
  - **`systemd-oomd`** may end a scope because all of the machine waits for memory. A run that dies far below its limit says that.
  - **Without systemd** (a runner of CI, a container) `heavy.mjs` adds the processes up twice a second and ends them all. A child whose parent has ended is not counted then, and lives on. A bare `pnpm check` has no limit there, and says so.
  - **Per test file**: a file that ran alone has its peak in its record (`memory`, in MiB, read twice a second), and a file above 1 GiB that took twice as much as the last time is named (`test-reuse: MEMORY`). Files that run together in one vitest have no number of their own.
  - **Large test files never meet** (T-P6-587, `scripts/lib/file-memory.mjs`). Two whole cli suites were counted at 13.4 and 15.5 GiB of their 16: its four largest files take 17.9 together, and nothing kept them apart. Now a file that runs alone starts only when the peaks of the files beside it and its own, each from the last record, leave a quarter of the limit free. The number of files at a time stays, a small file passes a large one that does not fit, and one that was passed 20 times goes next. In a full check the peaks came to 24 of the 30 GiB, so there the rule holds nothing back today.
    A vitest cannot be steered. When as many of its largest files as it has workers come to more than 85 % of the limit, it gets fewer workers, at least 4. Without records of the peaks (`TSL_CHECK_PROFILE=local`) or without a limit (GitHub) the given number holds alone.
  - **Outside the queue** (T-P6-706). On 2026-12-30 an exploring script in a scope with a weight alone took 68 GiB and 17 of swap in 3 minutes, beside a landing, until the kernel ended it for the whole machine. Of about 6,600 scopes started by hand in the two days before, four had taken more than 16 GiB.
    - **A plain `vitest run`** moves into a scope with a limit unless it has one, below a gate too: twice the memory that its largest test files took in their records, as many as it has workers, and between 8 and 16 GiB; 16 when a file has no record or when it takes all files.
    - **A script that loads our packages** (`import "./lib/memory-limit.mjs"`) `scripts/test-record.mjs` too (T-P6-709), and whatever `scripts/low.mjs` starts: 16 GiB, with `--memory` another limit up to 40.
    - **Whoever reaches it** is told in one line with the limit and the peak, also when the kernel ended the main process, and the exit code is not 0.
    - **What still has none**: `lake build`, a census, `lean-scenarios.mjs` or another program by hand without `low.mjs` or the queue (those two are steps, whose inputs would grow by this), the processes of `gate.mjs`, `gate-together.mjs` and `hand-mutants.mjs` themselves (the runs of tests that they start have one), and everything of another user. A test that starts `heavy.mjs` or `run-check.mjs` itself puts that child into a scope of its own, beside the one of the suite.
- **Death**: the slot of a dead owner is freed by the next run that looks. The command runs in its own process group, whose number is in the owner record. When `heavy.mjs` is killed, a watchdog ends that group (TERM, then KILL after 10 s), and the slot counts as taken until the group is gone.
- **`pnpm check` without `heavy.mjs`** takes the same full slot by itself, at its heavy phase, for at most `TSL_SLOT_WAIT_MIN` minutes and without the guard. Under `heavy.mjs --kind full` it uses the slot already held. In a `suite` slot it refuses to run (exit 6), and so does any queued run started inside another.
- **Workers**: an admitted full check runs vitest with 8 workers and a suite with 4, less on a machine with fewer cores (`testWorkers`: half of the cores, a fifth of the cores, never below 4). In a landing the suites of front, translate, drt and cli have 8 (`--wide`, a quarter of the cores, T-P6-703): with the peaks of the records, the longest file first, that is 10.6, 8.8 and 6.7 GiB of the 16 for the first three. For cli it would be 26.9, and its large files wait for each other (T-P6-587, above): 12 at most, and 2,045 s computed, for 2,308 with 4 files. The script tests of a landing (`run-check.mjs --tests-only`, not in the queue) have 8 as well, by hand 4 (`testFilesAtATime`, T-P6-719): in the gate of 7a25e493d their files held a place for 6,912 s, which is 1,728 s with four places and 865 s with eight, computed; they had counted 7.8 of their 40 GiB. The whole vitest phase was measured on 2026-12-23 (32 cores, 62 GB, other users active; one run each, started at a load of at most 24):

  | Workers | Wall | Load at start, mean, max | Peak memory of the run | Unexpected failures |
  |---|---|---|---|---|
  | 4 | 1886 s | 22.6, 21.7, 34.9 | 18.8 GiB | 0 |
  | 8 | 1700 s | 23.8, 25.8, 38.3 | 20.2 GiB | 0 |
  | 12 | 1557 s | 23.0, 28.4, 46.8 | 31.7 GiB | 0 |
  | 16 | 1367 s | 11.4, 22.4, 49.0 | 51.7 GiB | 2 |

  The machine was not quiet, so the choice is the conservative one: 12 workers save 8 % more for half the memory of the machine, and 16 fail. One file, `packages/front/test/lower-panic.test.ts`, takes about 800 s in every run, which bounds what more workers can gain.

## Processes that outlive their test file (T-P6-452)

A test file that leaves a process alive is red, whatever its tests said, and has no record. The run gives what is left 5 s (`LEFT_GRACE_MS` in `scripts/lib/leftovers.mjs`), ends it, and prints `LEFT ALIVE` with the test file, the process number, the age and the command line of each. Only processes that the run started are ended. A process of this user that stands in the middle of its start for these 5 s shows nobody whose it is: the run prints `NOT KNOWN whether something was left alive` with its number, does not end it, and is red.

- **Alone under the tracer** (the records of T-P6-374): the tracer knows every process it follows. Until 2026-12-28 it waited for all of them without end, and one held the gate of a landing for 11 minutes.
- **In every other run of vitest**: a variable (`TSL_RUN_MARK`) that children inherit, with the name of the test file in it. A process that a test starts with an environment made by hand has no mark and is not found.
- **Not covered.** A run that is killed outright looks for nothing. A process that a test hands to systemd as a service is no child of the run, so neither way sees it; no test does that today. The look by the variable overlooks a process whose first thread has ended while others live; the tracer sees it.
- **Why 5 s.** In 274 files that ran alone and green on a machine with 1 to 3 % idle on 2026-12-28, at `CPUWeight=5`, nothing was left; 258 had no process left at the end of the tests, and in the slowest the last one was gone after 23 ms.
- **A limit for one file alone** (`limitOf` in `scripts/lib/test-record.mjs`): ten times its longest recorded time, 30 minutes at least. In 8,915 records of 961 files the longest run was 682 s, and a file took up to 56 times what it had taken the time before (3 s, then 189 s), when the recorded answers of Lean were not there. So the limit is for what hangs, not for what is slow.

## Known failures (`tests/known-failures.json`)

`pnpm check` runs vitest with the JSON reporter and judges the result against `tests/known-failures.json`, a list of `{ id, reason, owner, retiredBy }` where `id` is `<repo-relative file> > <describe titles> > <test title>`. The ratchet is strict in both directions, so the list can only shrink:

- a failing test that is not listed fails the check (it is printed with its error);
- a listed test that now passes (or is skipped) fails the check: remove it from the list;
- a listed test that did not run (renamed, deleted) fails the check;
- a file-level failure, unhandled errors, or a vitest crash fail the check;
- a hook or collection error (`beforeAll`/`afterAll` that throws, in a suite or at file level) fails the check even when every test is listed or green: the JSON reporter does not record such errors when a test of the same file also fails, so `scripts/lib/vitest-error-reporter.mjs` writes them to a side file (`TSL_VITEST_ERRORS_FILE`) that the ratchet reads; a missing side file fails closed;
- a listed test that still fails prints `KNOWN-FAILURE <id>` on every run and does not fail it.

To add an entry, a human owner must accept the debt: give a real `reason`, an `owner`, and the task or decision that retires it. An entry never hides a different test of the same name (the file is part of the id). To judge a saved report only: `node scripts/run-check.mjs --ratchet-report <vitest.json>`.

## Load flakes (T-P6-124)

When the vitest phase has failures outside the list above, `run-check` re-runs each failing file alone, whole, once, in the slot it already holds (`scripts/lib/load-flakes.mjs`). A file is a **load flake** only if all of this holds:

- the 1-minute load was above 24 (`MAX_START_LOAD`) while each of its tests failed. The load is sampled every 5 s; the highest value during the failed test counts. For a failed hook, whose time is not known, the lowest value during the whole file counts;
- alone, it passes and vitest ends normally (its entries in `tests/known-failures.json` still fail);
- alone, at least the same tests are collected and run;
- no file of the worktree changed since the vitest phase began (`.md` files of `.plan/` and `.tasks/` apart). So do not edit a worktree while its check runs.

If every failure is a load flake, the run exits **0** and its last line is `run-check: passed with load flakes: …`, never "all steps passed". Otherwise it exits **1**. Either way it prints one block for the handoff:

```
LOAD-FLAKES: 1 file(s) failed and were re-run alone, once; 1 load flake(s) (1-minute loads, guard 24)
  packages/cli/test/scale-bound.test.ts: LOAD FLAKE
    failed at load 55.4: packages/cli/test/scale-bound.test.ts > <describe> > <test>
    alone at load 22.0: passed, 10 test(s)
```

Nothing is re-run on GitHub CI, after a vitest crash, for an error outside any test file, when the known-failures list does not match, or when more than 6 files failed (`MAX_RERUN_FILES`; the most seen under load in one check is 5, at a load up to 127). `TSL_CHECK_PROFILE` does not matter. `--vitest-only` re-runs too; give its vitest options as `--name=value`.

**A real, rare bug can look like a load flake**, for example one that needs another file to run beside it. The flakes of all checks are therefore kept in `load-flakes.jsonl` in the slot directory, and the block asks for a task when a file has 3 in 14 days.

## Vitest projects

`vitest.config.ts` defines four projects: `gherkin` (`features/**/*.steps.test.ts`, serial files), `spawning` (the explicit `SPAWNING_TESTS` list), `stress` (the `STRESS_TESTS` of `scripts/lib/stress-lane.mjs`: the sweep, panic and scale files, which run like the unit files and which `heavy.mjs --part` leaves out of the front suite or runs alone) and `unit` (everything else, parallel files; it is named so that it sorts after `spawning`, which must start first). A new Lean-free test file needs no edit; a new test file that starts a child process (directly or through a relative import such as `packages/translate/test/support/lean-probe.ts`) must be added to `SPAWNING_TESTS`, and `tests/vitest-projects.test.ts` fails until it is. Rule (d) of the classification test follows RELATIVE imports only (`./x`, `../x`): a test that reaches a spawner through a package alias or a workspace package name is not detected, so add such a file to `SPAWNING_TESTS` by hand. Do not use `vitest related` to choose files for `pnpm check`: it cannot see tests that run `packages/*/src` through a spawned CLI.

Three partial modes exist for working on the gate itself and for the pre-review gate of PROTOCOL §7; none replaces `pnpm check`, and none ever looks green:

- `node scripts/run-check.mjs --ratchet-report <vitest.json> [--errors <file>]` judges a saved report (`--errors` adds the error reporter's side file; without it hook errors are not checked and the output says so);
- `node scripts/run-check.mjs --vitest-only [file...]` runs only the vitest phase under the ratchet (optionally narrowed to some files). `pnpm check --vitest-only` forwards to it;
- `node scripts/run-check.mjs --step <name>...` runs only the named check-step modules, in the order given, through the same path as `pnpm check` (each judged as a `> check-step` line and a `STEP` line; the per-run `TMPDIR`; a module numbered below 10 or above 19 after the heavy-phase slot and disk guard). No legacy chain, no `lake build EffectLean`, no vitest. A name is a module file name with or without `.mjs` (`72-tsir-goldens`, `72-tsir-goldens.mjs`) or, when exactly one module has it, its slug without the number (`tsir-goldens`). A bare number is refused, because two modules share 71 and two share 80. An unknown or ambiguous name, or `--step` with no name, exits **2** before any step runs and lists the modules. The first failing step ends the run with its own exit code, with or without `TSL_PARTIAL_OK`.

All three print a `PARTIAL RUN` banner and, when the partial run succeeds, exit **3**, not 0. A failing partial run exits 1 (or the usual failure code). Scripts that deliberately use a partial run as an acceptance command (for example a task's "the ratchet still holds" line) set `TSL_PARTIAL_OK=1`, which turns exit 3 into 0; the banner is still printed. `pnpm check` itself has no such mode: exit 0 means the whole gate passed, if need be with load flakes (see above).

Slot guards: the heavy phase exports `TSL_CHECK_SLOT_HELD=<pid>`; a `pnpm check` started inside it (any child process) refuses at once with exit 6 instead of waiting for a second slot, which with `TSL_SLOTS=1` would never come. A wait for a slot ends after `TSL_SLOT_WAIT_MIN` minutes (default 120) with exit 6, naming the holders.
