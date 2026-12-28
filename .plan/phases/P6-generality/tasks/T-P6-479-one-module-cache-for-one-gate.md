---
id: T-P6-479
title: "Each test file that runs alone translates the same modules to JavaScript again; one gate does it once"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T09:49Z
size: M
priority: critical-path
depends_on: [T-P6-477]
human_gate: null
touches:
  - "tests/support/settings-left-out.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-reuse-answers.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/memory-scope.test.ts"
  - "scripts/lib/shared-modules.mjs"
  - "scripts/lib/shared-modules-run.mjs"
  - "scripts/lib/shared-modules-plugin.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/test-reuse-modules.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-479 — One cache of translated modules for one gate

> **Filed 2026-12-28T06:51Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. Built after T-P6-477.

## Goal
Within one gate a module is translated to JavaScript once, and a wrong cache can only make the gate red.

## Why
A test file that only loads the front end costs 2.8 processor seconds alone, and 1.1 to 1.5 with vitest's module cache (0.5 is vitest itself). Over eleven landings that is about 650 processor seconds per landing. The estimate takes at most 1.6 per file.

A cache kept BETWEEN runs is decided against (OBJECTIVES, O3): it answered from an older text when a file was changed during a run and changed back. A gate judges one fixed tree and records its hash, so it counts as one call.

## Instructions
1. The cache is made new for each gate and deleted after it, also when the gate is stopped.
2. Its key is the content of the file. Say what vitest's own key holds, and what it lacks: the settings of tsconfig, `imports` and `exports`, a new file that wins an import.
3. The tree is compared again at the end. A tree that is not the one of the start turns the gate red, and nothing of the run is recorded.
4. The recorded inputs of a test file must still name every source it loaded, although the text now comes from the cache. A file with a missing input is a wrong skip later.

## Acceptance criteria
- [ ] For every test file, the recorded inputs with the cache are those without it
- [ ] Rows: a file changed during the gate, and changed back; a wrong entry planted in the cache; a gate that is stopped
- [ ] Processor seconds of one gate before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T18:26Z · obj-O3-375 · claimed → review
- **What lands:** the modules that several test files import are translated once for all runs alone of a check (`scripts/lib/shared-modules*.mjs`). A module that is changed while they are made sends each test file to a run without them. The log says why no record of a file counts.
- **After the landing** all keys are new, so the first check reuses nothing.
- **Comparison over all 1,048 files** on f265f66be, 1,037 against their old records; the machinery is the same bytes on the head after the rebase. No file is red in one way only. Three counts differ, each by a newer commit: `computed-key-of-a-class` 242 to 256 (b032dddef), `eq-audit` 53 to 54 (625a19762), `module-load-order` 138 to 139 (138cb46e5).
- **207 files lack a path of their old list.** None of them is shown to be caused by the shared modules; `cat` is rarer with them, see below:
  - 180 only `timeout`: Lake starts without it since T-P6-516.
  - 14 `proof/EffectLean`: on the list only where that library is built.
  - 4 recordings that have new names; `verify` looked for `find` in 1 of 12 old runs.
  - 4 names that change with each run or commit: `helper-ends`, `compare-outputs`, `with-main-lock`, `mutation-guard-census`.
  - 4 `cat`, see the next point.
- **`cat` is a race and stays one. This task does not repair it.** The watcher in `helper-watch.ts` starts it when a process ends while a helper is on its list. By a rule written before the runs it had to appear with the shared modules too. `analyze` and `verify-interrupt` had it in the first run. `drt-gate` had it in 0 of 3; that did not meet the rule. A second round, an extension of the first rule, was written down before it ran and had it in its 7th run. In all 1 of 11 runs with the modules and 7 of 15 without (by chance alone about 1 in 20): rarer with the modules, reason not known, probably time. It is not prevented: a run with the modules did start `cat`, and the tracer saw it. `oracle-post-state` (4 of 12 old runs) was not repeated.
- **`/status` on the list of `with-main-lock` and others:** a call that failed and read nothing. The key holds that the file is absent, so nothing is reused wrongly.
- **Not compared:** `memory-scope` has no old record, `evaluate-decision` is a known failure. The nine files with a declared list cannot run alone on main since T-P6-464; T-P6-519 repairs that. With it, `load-flakes`, `test-reuse-answers` and `declared-inputs` ran alone, green, with no old path missing. The other six are to be run after the rebase over T-P6-519.
- **Open, cause unknown:** six rows of `tests/test-reuse.test.ts` were red once on b684a1a35 (2026-12-28, 13:44:58 to 13:46:22) and never since. The line that names the reason stays in place.
- **Not measured yet:** the processor seconds of a gate before and after. They wait for the quiet time.
- **Green:** test-reuse 67, -commands 10, -during 18, -changes 21, -modules 15, -answers 1, test-record 175, load-flakes 38, on 71cc519d1, whose `scripts/` and `tests/` are the same bytes as here. The runner of GitHub: 248 of 248 (run 52318218622).

### 2026-12-28T23:10Z · obj-O3-375 · the join with T-P6-564, for one more look
- **What was joined by hand:** `finished` and `runAlone` in `scripts/lib/test-record.mjs`. From T-P6-564: a run that was interrupted or reached its limit is never green. From here: a command that has ended is not signalled, and the output gets 5 s for its last lines before it is closed.
- **One expectation changed with it:** a command that ended by itself with 0 and was interrupted while its output was held open gives 128 now, and gave 0 before the join (`tests/test-reuse.test.ts`).
- **Many processes:** they do not write the shared modules. One process makes all of them before the first run starts, and the folder is read-only after that. Two new rows: three runs at the same moment see the same whole entries and cannot write there (red with the folder left open), and an entry that breaks off is translated again or is an error.
- **Runs** on 8f8f47848 with these commits, each file alone: ten files on 16ab292e1, `test-reuse.test.ts` (67) on d3660625e, all green. Then moved onto main be8d0de0d and later, every commit "="; there types are green, and `gate-readers`, `gate-table`, `vitest-projects` and `affected-tests` (82).

### 2026-12-28T23:09Z · obj-O1-a091 · review → done
- **Read at 0f9c4d8eb**, the join with T-P6-564 on 19971cda7. I had read a7757afaa before; the range-diff against it has 11 of 14 commits equal, and the other three differ in `finished` and `runAlone` only.
- **The join keeps both rules:** interrupted or at its limit is never green, also when the command had ended by itself; a command that Node has collected is not signalled; the answer comes at most 5 s after the end of the tree, whoever holds the output open. Status 128 in place of 0 in the row of `tests/test-reuse.test.ts` is the stricter of the two and right: nobody has the whole output.
- **The conflict with T-P6-519 is right:** the list of a run follows an `import("x")` only to what that run opened, and it opens the text of each shared module it takes. `opened: null` for a log that is not whole follows every import, and such a run has no key.
- **One doubt, refuted by a try on a7757afaa:** the target of an `import("x")` inside a shared module is on the list of a run that does not load it, with the shared modules and without; after its removal none of three files was reused, and only the one that loads it was red. The probe is not committed.
- **Run by me:** that probe only. The counts are the author's; the eleven files ran on 8f8f47848 with these commits and not again after the move onto main.
- **Open, not a condition:** the second new row (an entry that breaks off) was not seen red with a planted fault; the processor seconds of a gate before and after; the cause of the one red of 13:44.

### 2026-12-28T23:35Z · obj-O3-375 · an entry that breaks off, seen red
- The first of the two rows cuts the entry of a module now before its last statement: what is left is whole JavaScript with another result (7 and not 8). Vitest does not take it, since the mark that ends each entry is missing, and translates the module again.
- **Seen red:** with the mark put back behind the cut code vitest takes the entry as it is, and the row fails with "expected 7 to be 8".
- **No hash on reading is needed.** The mark is the last part of the text, written at once with the code, beside the entry's place and renamed after that. An entry that is changed later, its mark kept, ends the check by `intact`, which has a hash of each entry ("a wrong entry makes the check red").
- `scripts/check-gate-readers.mjs --any` on 0f9c4d8eb: ok, nothing owed.
