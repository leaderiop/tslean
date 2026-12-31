---
id: T-P6-775
title: "An error of Lean that has a name keeps its place and its severity when Lean's output is read"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T08:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/diagnostics.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/scenario.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "scripts/lib/lean-run.mjs"
  - "tests/pipe-11-lean-run.test.ts"
  - "scripts/lean-of-recordings.mjs"
  - "tests/lean-of-recordings.test.ts"
  - "packages/translate/test/support/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-775 — An error with a name is read as the error it is

> **Filed 2026-12-31 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. It goes to the agent of T-P6-735, after that task.

## Goal
`parseLeanDiagnostics` reads every message that the pinned Lean and its Lake print as one diagnostic, with its own place and severity.

## Why
Lean 4.34.0 writes the name of an error behind its severity: `A.lean:4:21: error(lean.invalidField): Invalid field …`. `LEAN_HEADER` does not know that form. Such an error is glued to the message before it, a warning too, or it becomes a plain line when nothing is before it.

**Can it make a verdict better than it is? Read on 8e4a807dd: no verdict of the product.** Only a direct run of `lean` (`elaborate`) prints the name: Lake drops it (below), and the modules of a program are built by Lake. In `packages/cli/src`, `introspect.ts` and `audit.ts` ask for exit 0 and a whole report, `pipeline/verify.ts` for exit 0, and `module-builds.ts` calls modules built only after a run with exit 0. No one takes "no error in the list" for a success.
**One tool of the tests can say too much.** `scripts/lean-of-recordings.mjs` allows 10 programs of `large-types.test.ts` the errors that `REFUSED` names. A named error printed after an allowed one is glued to its message, and the pattern still fits, so that rejection is not shown. Any other program with such an error stays red by its exit.

## The shapes, from a run of Lean 4.34.0 and from its source
`lean <file>` (`Lean/Message.lean`, `SerialMessage.toString` and `mkErrorStringWithPos`):
- `A.lean:3:8: warning: declaration uses …`
- `A.lean:6:18: error: Type mismatch`, with lines below it that begin with spaces or not
- `A.lean:4:21: error(lean.invalidField): …`, `A.lean:13:0: warning(lean.invalidField): …`
- an info message, and what a program prints: the text alone, without a header. Such a line can itself look like a header (`A.lean:1:1: error: made up`, `error: from a program`)
- a message without a place takes the place of its command (`logErrorAt .missing`)
- `-4:25` after the column when the end is asked for (`includeEndPos`): in the source, not seen in a run
- a caption, when there is one, on its own line before the text, behind the header: in the source, not seen in a run
- a missing file: `no such file or directory (error code: 2)` and `  file: C.lean`, exit 1. A missing import: `B.lean:1:0: error: unknown module prefix 'Nope'`, then an empty line and more text

`lake build` (`Lake/Util/Log.lean`, `LogEntry.ofSerialMessage`, which gives no name and no severity to `mkErrorStringWithPos`):
- `error: P.lean:4:21: Invalid field …`, `warning: P.lean:13:0: named warning`, `info: P.lean:10:0: Nat : Type`
- without a place: `error: build failed`, `info: toolchain not updated; already up-to-date`, `trace: …`, `✖ [2/3] Building P (3.0s)`, `Some required targets logged failures:`, `- P`
- a second line of a message can begin with `error: `: today it is taken for a line of its own

## Scope
1. The question above again, at the head of the day, for each reader of `diagnostics` and `lines` in `packages/`, `scripts/` and the test helpers. If the answer is not "no" for the product: stop, and tell the coordinator at once.
2. Both headers read a name in brackets, for errors and warnings. The name is kept as part of the message, or as a field; a decision, with its readers.
3. `lean-of-recordings.mjs` loses its own reading of named errors, and an allowed program with another error beside the allowed one is red.
4. A text of a program that looks like a header is not settled by the text. Say what stays open, or read `--json`, which has `severity`, `pos` and `kind`.

## Acceptance criteria
- [x] The answer to the question, by reader, in the handoff
- [x] A row for each shape above, from recorded output of the pinned Lean and Lake; those with a name are red before
- [x] A named error after a warning, after another error, and with nothing before it: one diagnostic with its own place each
- [x] A named error beside an allowed one makes `lean-of-recordings` red
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T08:35Z · obj-O7-rev-421 · in-progress → review
- **Landing: only together with T-P6-767** (a7fb9eca0ca867727), in its wide run, by the coordinator's order of 2026-12-31. `diagnostics.ts` is in the key of every kept answer of Lean, so each probe of the translator's tests asks Lean once more after this lands. Nobody lands it earlier.
- Did: `parseLeanDiagnostics` reads `error(lean.x):` and `warning(lean.x):`, and the end of a place (`-4:25`). The name is a field of its own, `LeanDiagnostic.name`; the message stays what Lake says of the same error. Its readers: a recorded scenario keeps it, and the three places that write a run as text (`audit.ts`, `scripts/lib/lean-run.mjs`, `lean-probe.ts`) print it behind the severity as Lean does. `lean-of-recordings.mjs` has no reading of its own any more.
- **Can an unread name make a verdict better than it is? No verdict of the product, asked again on e51567bf7.** With real Lean 4.34.0 through the port, five modules, three with a named error: `lake build` prints no name, and errors, failed modules and the state per module were right; `elaborate` and `inspect` misread the name but ended with exit 1, `inspect` without a report. By reader:

| Reader | What it takes for good |
|---|---|
| `pipeline/verify.ts`, `oracle-build.ts`, `drt-corpus.ts` | exit 0 of a build |
| `module-builds.ts` | a build with exit 0 of the modules that are left |
| `locate.ts` (`gaveUpIn`, `lakeFailures`) | nothing; they read failed builds, where Lake prints no name |
| `audit.ts`, `introspect.ts`, `verdict.ts` | exit 0 and a whole report |
| `tslean-imports.mjs`, `gen-lean-tokens.mjs`, `test262-subset.mjs`, `extraction-dashboard.ts` | exit 0 |
| `old-compiled.mjs` | reads `lake build --no-build`; an error there throws |
| `lean-probe.ts`, `rejected.ts` | give exit and text to the test; `rejected.ts` reads names itself |
| `lean-probe-cache.ts` (`isVerdict`) | erred to the safe side: an answer with only a named error was not kept, now it is |
| `lean-of-recordings.mjs` | **the gap**: a named error behind an allowed one was not shown |

- **Does `diagnostics.ts` have to be in the key of the kept answers? Yes, so the key is unchanged.** A kept answer is not Lean's raw output. It is the text written from the parsed run (`renderRun`), and `isVerdict` decides on the parsed run whether it is kept at all. With the reader out of the key, an answer written by the old reader would go on counting after a change of it. To keep the raw output instead, the port would have to give it out and `isVerdict` would have to be asked at each reading; that is another design, not made here.
- Acceptance: the seven test files of the change: 7 rows red before, 314 of 314 green after, among them the program with a named error beside an allowed one, in real Lean. The outputs in the rows are from runs of the pinned Lean and Lake, except the end of a place, which is from Lean's source.
- On 1482ddd2e: `node scripts/lean-of-recordings.mjs --only large-types` 0 (20 programs, the 10 allowed ones refused, 0 failures); seven more test files of the readers 0 (317 rows); types 0; gate parts static-steps, source-readers, guards, source-rows, documents, test-lists 0. Not run: the whole of `lean-of-recordings`, the cli and drt suites (all in the shared run of the landing), `pnpm check` (the sentinel, PROTOCOL §9.2).
- Tree: 1482ddd2e on 110684ce7
- Baseline-only: no
- Probes: none (D-21)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations: 1. More files than filed, because the name is a field (plan commit 45612cce7). 2. The caption of a message has no row: no run printed one.
- Open: a text that a program prints in the shape of a header is still read as an error or a warning, and a second line of a message that begins with `error: ` is still a line of its own. Only `--json` can tell them apart. No verdict rests on it, for the same reason as above; the note stands in `diagnostics.ts`.
- Next: land it with T-P6-767.

### 2026-12-31T08:37Z · obj-O1-rev-430 · review → done (head dee81dff8)
- **Did:** read the whole change and each use of `severity` in the packages, the scripts and the tests.
- **The two answers, as asked:** (1) I agree that no verdict of the product could get better from an unread name: the readers that decide go by the exit code and a whole report, and where only errors are looked at (`locate.ts`, `module-builds.ts`) the run is a build of Lake, which prints no name. (2) I agree that `diagnostics.ts` stays in the key of the kept answers: what is kept is written from the parsed run.
- **Acceptance:** all rows but `pnpm check`.
- **Probes:** eight headers of my own through the parser. Names with an underscore or a quote mark, a named info and a place with an end are read; empty brackets or a name with a space stay plain lines, as before. No mistakes were planted.
- **Commands, on dee81dff8, one file at a time:** lean-toolchain 173, lean-scenarios 31, lean-audit 59, spread-merge 6, pipe-11-lean-run 21, lean-of-recordings 10, all green.
- **By the author, not repeated by me:** seven more test files of the readers, `lean-of-recordings --only large-types`, types, six gate parts with static-steps.
- **Not run by me:** whole suites: in the gate. The whole of `lean-of-recordings`, `affected`.
- **Limits:** a line that a program prints in the shape of a header is still read as one. After the landing each kept answer of Lean is asked anew once.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** a move where range-diff shows only "=". It lands only together with T-P6-767.
