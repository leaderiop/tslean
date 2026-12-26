# What the CLI and DRT tests need, and which read recorded TSIR (T-P6-370)

**Task:** [T-P6-370](../phases/P6-generality/tasks/T-P6-370-cli-drt-recorded-tsir.md) · **Decision:** [D-33](../../.tasks/decisions/D-33-architecture-for-speed.md) · **Date:** 2026-12-27

## Result

- 28 of the 86 test files read the front end's output from a recording: 25 whole, 3 in part. No assertion changed.
- 39 files loaded the front end when they were imported; 5 do now. The CLI loads it when it extracts, no longer with the pipeline, so a test of a report or of a DRT command does not depend on it. `tests/translate-front-free-guard.test.ts` holds the list of the 5 with their reasons.
- **The gain is in what a change of the front end makes run again, not in the seconds of a full run.** The moved files start the checker 53 times less (160 to 107; those left are commands started on a project). Those starts took about 16 s of elapsed time; the two packages use 2,899 processor seconds. The 8 smallest moved files go from 36.4 to 25.0 s; in the large ones Lean and Node take the time, and the difference is within the noise.
- Every program that was moved (26) gives the same modules, outcomes, findings and reliances from the front end and from its recording, and the same Lean and oracle from the translator. Only the absolute path of the `tsconfig` and the hash over it differ; no test reads them.

## How it was measured

Each file ran alone in a control group of its own, one vitest worker, six files at a time, through the heavy-run queue. The seconds are processor seconds of the file with all the processes it starts. "Checker" counts the starts of the TypeScript checker, in the test and in the commands it starts.

- Before: `main` at `fbc62ca94`. After: `bcff8eaa5`, with `GOGC=100`, so that the faster checker of T-P6-389 is not counted here. `-` means not measured again: the file did not change, and of what it runs only the moment when the CLI loads the front end did.
- Twelve files that were not moved ran again as a control. Eleven are within 10 s of their first value. `cli/verify` went from 189 to 88 s without a change to it: the machine was shared with other runs, so a difference between two single values of a large file says nothing.
- In the first run one test of `cli/analyze` reached its limit of 30 s under that load; it passed in the second.

## Every file, slowest first

"Needs" is what the file still uses. "The CLI" means it starts a command or runs its pipeline.

| File | Checks | Needs | Before (s) | After (s) | Checker | Decision |
|---|---|---|---:|---:|---:|---|
| `cli/analyze-lean-replay` | the Lean side of a replay: agree, diverge, skip reasons, interrupts | front end, translator, Node, Lean, the CLI | 357.2 | 236.2 | 90 → 86 | moved in part |
| `cli/analyze` | the analyze report: verdicts, replay status, invariants, bench | front end, translator, Node, the CLI | 194.0 | 155.4 | 39 → 19 | moved in part |
| `cli/verify` | the corpus report and its golden digest, `translate --check`, the report's validation | front end, translator, Lean, the CLI | 189.4 | 87.9 | 7 → 7 | stays: the corpus from TypeScript to report |
| `cli/drt-primitive-unions` | comparison with Node: unions of primitives | translator, Node, Lean | 166.3 | 173.8 | 1 → 0 | moved |
| `cli/verify-project` | `verify --project`: a generated workspace, its audit, its report | front end, translator, Lean, the CLI | 149.4 | 151.7 | 10 → 10 | stays: the whole pipeline |
| `drt/tsrunner` | the runner of real TypeScript: results, faults, isolation | Node | 141.9 | - | 0 | stays: never used the front end |
| `drt/zone-window` | the zone of a run after 2041 | translator, Node | 130.7 | 133.3 | 1 → 0 | moved |
| `cli/compiled-fixpoint` | what compiled Lean answers where the model has no value | front end, translator, Node, Lean, the CLI | 122.0 | 113.8 | 3 → 2 | moved in part |
| `drt/tsrunner.property` | the runner answers for every input | Node | 120.0 | - | 0 | stays: never used the front end |
| `cli/drt-derived-field-names` | comparison with Node: field names Lean derives | translator, Node, Lean | 116.5 | 127.8 | 1 → 0 | moved |
| `cli/axiom-audit` | the axiom gate rejects each known bypass | Lean | 113.3 | - | 0 | stays: never used the front end |
| `cli/report-wide` | a report 300,000 wide is judged, no crash | nothing | 107.0 | - | 0 | stays: never used the front end |
| `cli/cross-module-ref` | `verify --project`: references across modules | front end, translator, Node, Lean, the CLI | 102.5 | 94.4 | 4 → 4 | stays: the whole pipeline |
| `cli/analyze-type-valid` | `analyze` refuses what does not type-check | front end, translator, the CLI | 67.4 | - | 4 | stays: its subject is the refusal by the front end |
| `cli/scale-bound` | the loader's bound on nesting | front end, translator, the CLI | 65.3 | - | 66 | stays: its subject is the loader |
| `cli/drt-zones` | `drt --zone` and `--zones`: arguments, matrix, verdicts | translator, Node | 56.0 | 63.5 | 2 → 0 | moved |
| `cli/drt-gate` | the gate against the real oracle, with seeded faults | translator, Node, Lean | 51.3 | - | 0 | stays: reads the committed goldens |
| `cli/report` | `report` and the claims gate, on documents made by `analyze` | front end, translator, the CLI | 37.8 | - | 6 | stays: two of its documents are what `analyze` writes |
| `drt/starved-worker` | a worker that gets no processor time is no divergence | Node | 29.4 | - | 0 | stays: never used the front end |
| `cli/smt-differential` | SMT verdicts agree with execution | Node | 27.8 | 26.9 | 2 → 0 | moved |
| `cli/drt-post-state` | result and post-state are compared | translator, Node, Lean | 27.4 | - | 0 | stays: its program is TSIR written by hand |
| `drt/date-zones` | a `Date` program once per zone | translator, Node | 25.5 | 24.8 | 1 → 0 | moved |
| `cli/extract-crash-freedom` | `extract` ends normally on the generality corpus | front end, the CLI | 23.4 | - | 7 | stays: its subject is `extract` |
| `drt/run` | Node-side observations against a fake oracle | Node | 22.3 | 22.4 | 0 → 0 | stays: never used the front end |
| `cli/verify-interrupt` | `verify`: time limits and signals | front end, translator, the CLI | 21.2 | 21.3 | 10 → 10 | stays: signals reach the running pipeline |
| `cli/drt-class-heritage` | comparison with Node: class heritage | translator, Node, Lean | 21.1 | 26.4 | 1 → 0 | moved |
| `cli/drt` | arguments of `drt`, the corpus as DRT sees it | translator, Node | 18.7 | - | 0 | stays: reads the committed goldens |
| `cli/drt-literal-tag-unions` | comparison with Node: literal-tagged unions | translator, Node, Lean | 17.5 | 17.4 | 1 → 0 | moved |
| `cli/drt-class-type-positions` | comparison with Node: class-typed values | translator, Node, Lean | 17.0 | 21.5 | 1 → 0 | moved |
| `cli/pipeline` | the steps, the skip rule, workspaces, both targets, structure of the source | front end, translator, the CLI | 16.8 | 17.5 | 15 → 15 | stays: its subject is the pipeline |
| `cli/drt-variant-shape-collision` | comparison with Node: members shared by two unions | translator, Node, Lean | 16.7 | 16.9 | 1 → 0 | moved |
| `cli/extract` | `extract`: exit codes, manifest, stale files | front end, the CLI | 16.0 | - | 9 | stays: its subject is `extract` |
| `cli/oracle-build` | building the program's oracle, recorded and real | translator, Lean | 15.3 | 13.1 | 1 → 0 | moved |
| `cli/drt-record-member-union` | the gate over a union with a record member | translator, Node, Lean | 15.1 | 14.7 | 1 → 0 | moved |
| `cli/effect-gate-corpus` | the gate over the corpus' Effect functions | translator, Node, Lean | 15.0 | 16.3 | 0 → 0 | stays: reads the committed goldens |
| `cli/effect-oracle-port-data` | the gate over a port with data fields | translator, Node, Lean | 14.7 | 12.5 | 1 → 0 | moved |
| `cli/drt-class-member-kinds` | comparison with Node: class member kinds | translator, Node, Lean | 13.1 | 12.4 | 1 → 0 | moved |
| `cli/drt-record-wider-value-plain` | comparison with Node: a wider value at a record type | translator, Node, Lean | 13.0 | 13.6 | 1 → 0 | moved |
| `cli/drt-generic-type-declarations` | comparison with Node: generic records | translator, Node, Lean | 13.0 | 14.4 | 1 → 0 | moved |
| `drt/clock-reads` | cases that read the clock are excluded | translator, Node | 12.8 | 12.0 | 1 → 0 | moved |
| `drt/effect-gate` | an Effect case: sampling, capture, class | Node | 12.1 | - | 0 | stays: never used the front end |
| `cli/lean-toolchain` | finding `lake`, reading its output | Lean | 10.0 | 10.0 | 0 → 0 | stays: never used the front end |
| `drt/effect` | the corpus' service ports with generated stubs | Node | 7.4 | - | 0 | stays: never used the front end |
| `cli/verify-matcher-deps` | a shared matcher is no dependency | Lean | 7.4 | - | 0 | stays: never used the front end |
| `cli/lean-scenarios` | recorded Lean calls replayed under the pipeline | front end, translator, the CLI | 7.3 | 8.1 | 5 → 5 | stays: runs `verify` on small projects |
| `drt/probe` | the differential probe | Node | 7.0 | - | 0 | stays: never used the front end |
| `cli/project-outside-root` | a project outside the root is refused | front end, the CLI | 6.8 | - | 14 | stays: its subject is the refusal |
| `cli/replay-target` | outcomes mapped to replay results | Node | 6.7 | - | 0 | stays: never used the front end |
| `cli/schema-domain-report` | judging a schema domain | translator | 6.6 | 5.7 | 0 → 0 | stays: reads the committed goldens; loaded the front end only through the door |
| `cli/reliance-id-collision` | reliances of functions of one name in two modules | front end, translator | 5.9 | - | 2 | stays: T-P6-293 holds the file: T-P6-397 |
| `drt/schema` | the domain a function reads from an Effect schema | front end | 5.4 | - | 2 | stays: its subject is `schemaInputDomains` of the front end |
| `cli/function-input-register` | the register: a function received as input | translator | 5.4 | 3.5 | 1 → 0 | moved |
| `cli/main` | the entry point | front end, the CLI | 5.3 | - | 1 | stays: starts each command |
| `cli/counted-assumption-owner` | the register: the owner of a counted assumption | translator | 5.2 | 3.5 | 2 → 0 | moved |
| `cli/string-or-date-union` | the report of a string-or-`Date` union | translator | 5.1 | 3.6 | 1 → 0 | moved |
| `drt/arbitrary` | generated values | nothing | 5.1 | - | 0 | stays: never used the front end |
| `cli/extract-internal-error` | an internal error of `extract` is no refusal | front end, the CLI | 4.8 | - | 2 | stays: its subject is `extract` |
| `cli/clock-reads` | the DRT command's view of a clock read | translator | 4.8 | 3.1 | 1 → 0 | moved |
| `cli/drt-local-time` | the DRT command's view of a local time read | translator | 4.7 | 3.3 | 1 → 0 | moved |
| `drt/error-throws` | a Node `Error` against the Lean record | Node | 4.7 | - | 0 | stays: never used the front end |
| `cli/cast-assumption-report` | a cast is `ASSUMED`, never proven | translator | 4.5 | 3.3 | 1 → 0 | moved |
| `cli/claims` | the claim levels | nothing | 4.4 | 4.6 | 0 → 0 | stays: never used the front end |
| `drt/unknown-carrier` | values at `unknown` | Node | 4.4 | - | 0 | stays: never used the front end |
| `cli/analyze-bigint` | `analyze` on a bigint post-state does not crash | front end, translator, Node, the CLI | 4.4 | - | 2 | stays: its subject is the process that crashed |
| `cli/effect-oracle-drt` | an answered Effect entry stays out of the gate | translator | 4.3 | - | 0 | stays: reads the committed goldens |
| `drt/record-plain-map-values` | a `Record` reaches Node as a plain object | Node | 3.5 | 2.4 | 1 → 0 | moved |
| `drt/record-map-values` | what a `Record` parameter is given | Node | 3.4 | 2.3 | 1 → 0 | moved |
| `drt/mutation` | the list of DRT mutants and its judge | translator | 3.2 | - | 0 | stays: never used the front end |
| `cli/golden-reader` | reading the goldens | nothing | 2.9 | - | 0 | stays: never used the front end |
| `drt/effect-data-capture` | Effect data read as its record | Node | 2.6 | - | 0 | stays: never used the front end |
| `drt/schema-gate` | cases drawn from a schema | nothing | 2.6 | - | 0 | stays: never used the front end |
| `drt/compare` | the equivalences of the comparison | nothing | 2.4 | - | 0 | stays: never used the front end |
| `drt/rest-params` | rest lists are spread | Node | 2.3 | - | 0 | stays: never used the front end |
| `drt/instance-walk` | the runner enters an instance | Node | 2.2 | - | 0 | stays: never used the front end |
| `drt/record-member-union` | generator and comparison of a record member | nothing | 2.2 | - | 0 | stays: never used the front end |
| `drt/record-class-instances` | an instance is its record | Node | 2.2 | - | 0 | stays: never used the front end |
| `drt/record-wider-value-plain` | only an instance is held to its keys | Node | 2.1 | - | 0 | stays: never used the front end |
| `drt/smoke` | the package loads | nothing | 2.1 | - | 0 | stays: never used the front end |
| `drt/plain-object-record-parts` | records inside a plain object | Node | 2.1 | - | 0 | stays: never used the front end |
| `drt/string-or-array-unions` | values of a string-or-array union | nothing | 2.1 | - | 0 | stays: never used the front end |
| `drt/effect-oracle-port-data` | a port's data fields | Node | 2.1 | - | 0 | stays: never used the front end |
| `drt/typeof-union-arbitrary` | values of a primitive union | nothing | 2.1 | - | 0 | stays: never used the front end |
| `drt/literal-tag-union-arbitrary` | values of a boolean-tagged union | nothing | 2.0 | - | 0 | stays: never used the front end |
| `drt/null-and-undefined-option` | values of a two-nil option | nothing | 2.0 | - | 0 | stays: never used the front end |
| `cli/lean-audit` | the lakefile reader and the audit's text | nothing | 1.6 | - | 0 | stays: never used the front end |
| `cli/smoke` | the package loads | nothing | 1.3 | 1.3 | 0 → 0 | stays: never used the front end |

## The three files moved in part

- `cli/compiled-fixpoint`: the program of its oracle is recorded; its `verify --project` tests run the pipeline.
- `cli/analyze`: the ten runs that check the report call `runAnalyze` with the recording. The tests that start `ts-lean analyze` keep the whole command.
- `cli/analyze-lean-replay`: the two runs without a toolchain use the recording. The two runs on the corpus compare it with the committed goldens or watch where `lake` starts, and the rest start the command.

## Where the time of these packages is

The front end was running for 227 s (elapsed) in the first measurement, against 2,899 processor seconds in all, and what is left of it is in tests of the commands and of the loader. The rest is Lean (elaboration and the oracle) and Node. To make a full run of these packages much shorter, those are the parts to work on.
