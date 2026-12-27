# What each test file reads: shadow report (T-P6-374)

Nothing is skipped by this work. It measures what each test file reads, makes a key of it, and compares what the key would have skipped with what really happened. [T-P6-375](../phases/P6-generality/tasks/T-P6-375-test-file-results-on.md) decides about using it.

## Result

| Question | Answer |
|---|---|
| Test files with a key | 809 of 832 (260 of 270 minutes of test time) |
| Checks replayed | the last 100 merges on main (103 checks: some merges were checked in parts) and the 14 red runs of the sentinel |
| Wrong skips | no real failure would have been hidden. The tool printed 2 wrong skips; both are timeouts of an overloaded machine (below) |
| Hand-made one-line changes | 200, against each test file with a key: 133,013 skips, 0 wrong |
| Test time skipped over the 100 merges | 33.7 % of all; for the middle merge 48.6 %, a quarter of the merges below 10.0 %, the best 91.7 % |
| Time to make all keys | 4.0 s for 832 files, load 38 |

## Method

A test file runs alone under a tracer in the kernel's interface (seccomp and ptrace, `scripts/lib/test-record-trace.c`). It sees every path that any process of the run looks at: node, the TypeScript compiler, Lean, Lake, git. A hook inside node does not see the last four. The run has empty caches and a temporary folder of its own.

The key is a hash of the content of each file read, of each path that was looked for and not found, of the names in each folder listed, and of what all tests share: tools, installed packages, environment, vitest settings. A build product of Lean counts as the sources it is made from.

No key means that the test file always runs. The measured run has another date than today; a test file that fails there and passes with the real date depends on the date.

| Reason for no key | Files |
|---|---|
| asks git about this repository | 12 |
| reads how busy the machine is | 9 |
| depends on the date | 6 |
| connects to a network, lists processes, or its inputs changed during the run | 4 |
| red when measured: `evaluate-decision.differential` (known red, PROTOCOL §9), `test-record.test.ts` (a tracer cannot run under a tracer) | 2 |

A file can have more than one reason. The files without a key take 10 minutes.

## Share of test time skipped, by package

Over the last 100 merges (`1907a79b5..main`), with the times of the sentinel run 8607ed126.

| Package | Skipped |
|---|---|
| packages/smt | 93.3 % |
| packages/tsir | 85.0 % |
| packages/front | 52.9 % |
| packages/drt | 27.7 % |
| packages/cli | 20.4 % |
| tests | 12.8 % |
| packages/translate | 12.2 % |
| features | 11.8 % |
| all | 33.7 % |

`cli`, `translate` and `features` gain little: nearly every merge changes a source of the translator, and each of their tests loads all of it. The keys cannot improve that; splitting the modules can.

What is left costs most here (mean per merge, one worker): `name-capture` 246 s, `lower-panic-queries` 181 s, `drt/tsrunner` 179 s (no key), `scale-sweep` 163 s, `lower-panic-classes` 150 s, `analyze-lean-replay` 144 s, `heavy-queue` 128 s (no key), `lower-panic-fixtures` 124 s, `drt-derived-field-names` 123 s, `drt-primitive-unions` 122 s.

## The replay, and what it can show

The replay uses the lists measured on the branch, not lists measured at each old commit. Almost all replayed merges were green, and a green run cannot show a wrong skip. **So "0 wrong over 100 merges" is weak evidence alone.** The red runs and the hand-made changes are the real test.

For the red runs, the files that failed were measured again at the last green commit before, so these lists are exact.

| Red run | Files that failed | The key says |
|---|---|---|
| db14dcb31 | `heavy-queue` | run (no key) |
| 62bd1a1b7 | `declaration-lens-guard`, `drt-gate`, `tsrunner` | run |
| 49d5dcb4b | `cli/verify` | run |
| 05ec8e284 | `scale-bound` | run |
| ffeb83b91 | `suite-record` | run (no key) |
| 464e4f6f1 | `vitest-projects` | run |
| 71744b2c2 | `refused-enum-member-names`, `concatenation-of-many-parts` | skip both: 30 s timeouts, green when the check ran them again |
| c58e08d8c | 9 files | run 8, skip `nightly-workflow` |
| af8113fb4 | 9 files | run 8, skip `report-wide` |
| bd2c6d424, 164b6bb4e, 5c89d7143, 4284993a1, 25f579eb6 | none: another step failed | nothing to say |

`nightly-workflow` and `report-wide` are the two that the tool prints as wrong. Both hit the 30 s limit in a check with so many red files that nothing was run again. Run alone at the same commits they pass (28 tests at load 35, 25 tests at load 38). Their result came from the load, not from the change.

The reviewer judged the nine runs with a red test again with the lists of all test files, not only of the red ones: the keys would have skipped 72, 169, 386, 395, 269, 178, 773, 170 and 269 files (in the order of the table), and the same two are printed as wrong. Both passed again alone at their commits, at load 70.

## The hand-made changes

`node scripts/test-record.mjs edits 200` chooses 200 tracked files and changes one line in each: 20 settings, 50 fixtures, 40 Lean files, 90 sources. `prove` then runs each test file with a key in a view of the repository where

- every changed file that is not on its list has its changed line;
- every other tracked file that is not on its list has unusable content;
- each folder that it did not list has one more file.

The result has to be the same, test for test. All 809 test files gave the same result. That is 133,013 pairs of a test file and a change where the key says "skip"; in the other 28,787 of the 161,800 pairs the changed file is on the list.

A change in a file that is on the list needs no run: the key differs, so the test file runs.

Lean builds are not made again in this view. That a build product counts as its sources is covered by the tests of the tool (`tests/test-record.test.ts`), not by this proof.

## Limits

1. **State in a shared worker.** What one test file leaves in the memory of a vitest worker is in no list (`isolate: false`). T-P6-379 works on it. Until then only a run without reuse finds it.
2. **Timeouts.** A test that fails only on a slow machine can be skipped while it would have failed. The key says nothing about speed.
3. **The date.** One other date is tried, not all, and only in Node programs: Lean, git or a shell see the real one. A key also ends after 3 days.
4. **The environment** is part of the key. Two sessions with other variables do not share results; how often that happens is not measured (T-P6-375, instruction 6).
5. The tracer works on Linux x86-64 only. Elsewhere there is no key.
6. A measurement runs a file twice at most and is slower than a normal run; the first one of all files took about 80 minutes, with waits in the queue of heavy runs.
7. The tracer sees the calls that open, ask about, list, start, move and remove a path. It does not see a call that only changes the rights, the times or the length of a file by its path, or watches it (`chmod`, `utimensat`, `truncate`, `inotify_add_watch`, `statfs`). In 18 test files the reviewer traced with these calls added, none was made on a path of the repository.

## Run it

```sh
export TMPDIR=$PWD/.tmp
node scripts/test-record.mjs measure          # the files without a current record
node scripts/test-record.mjs keys             # the keys, and why a file has none
node scripts/test-record.mjs shadow <green> <commit> --log <log of the check>
node scripts/test-record.mjs replay <from>..<to> --log <log>
node scripts/test-record.mjs edits 200 > edits.json && node scripts/test-record.mjs prove --edits edits.json
```
