---
id: T-P6-753
title: "A red run says at once what is wrong: a missing report shows how the command ended, and forbidden words in Lean are found before the build"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T01:36Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/**"
  - "scripts/check-steps/15-lean-words.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "packages/cli/src/lean/source-scan.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/step-record.test.ts"
  - "tests/support/command-file.ts"
  - "tests/command-file.test.ts"
  - "spec/process/definitions-of-done.md"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "spec/changes/CCR-EL-740.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-740
---

# T-P6-753 — A red run says at once what is wrong

> **Filed under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
Who reads a red run knows why it is red without starting it again, and does not wait minutes for what a look at the text tells.

## Why
- `proven-needs-every-step.test.ts` reads `r.json` before it looks at how `verify` ended. On 2026-12-31 at 02:10 `verify` ended after 7 s without a report, at a load of 49 to 81, and not for the first time. The test said only `ENOENT`: the exit code and the output of `verify` are lost, so the cause is not known.
- Check-step 51 builds `TsLean.Tests` for up to 650 s. Only then does `check-lean-axioms.mjs` look for forbidden words in the sources, which needs no build. The same night a gate was red for such a word after 11 minutes.

## Scope
1. Every test helper that starts one of our commands and then reads a file that the command should have written uses one function. When the file is not there it fails with the exit code, the signal and the output of the command.
2. The part of the Lean audit that reads only text comes before the build, names all its findings, and is one of the static steps too. The audit after the build stays whole: it also reads the sources of the modules that a library imports from outside.

## Acceptance criteria
- [x] A row shows the text for a command that ended without its file: the code, the signal and the output are in it.
- [x] No other test of the command line reads such a file without that function, and what was looked at is named here.
- [x] A source with two forbidden words: both are named, with file and line, and no build has begun.
- [x] The static steps are red for it, in seconds.

### 2026-12-31T02:27Z · obj-O7 · claimed → review
**A missing report.** `jsonFrom(run, path)` and `textFrom` in `tests/support/command-file.ts`: when the file is missing, cut off or cannot be read, the test says so, with the exit code and all output of the command. A command that a signal or the time limit ended never gets there: `runCommand` throws, and names it with the output.
- Used in 16 test files that read a file before they had judged how the command ended: `compiled-fixpoint`, `cross-module-ref`, `drt-gate`, `every-name-has-an-owner`, `gave-up`, `merged-values`, `module-isolation`, `proven-limits`, `proven-needs-every-step`, `statement-assumptions`, `theorem-notes-on-screen`, `two-numbers`, `unread-annotations`, `verify-project`, `verify-shipped-build` of the command line, and `overloaded-declaration` of the front end. `zones-against-node` names the signal, the exit code and both outputs itself.
- Looked at and left, because the exit code is asserted with the output first: `analyze*`, `model-stops`, `verify-interrupt`, `lean-wall-reach`, `library-takes-no-part-cli`, `schema-domain-report`, `drt-module-form`, `effect-gate-corpus`, `a-defect-is-loud`, `kept-library`, `tsl-census-readonly`, `stryker-lean-skip`, and the other places of `verify-project` and `verify-shipped-build`. `worker-result` gives the missing file as null beside the whole result.
- Why `verify` ended without a report on 2026-12-31 at 02:10 is still not known. The next time the test says it.

**Forbidden words before the build.** `check-lean-axioms.mjs --text <library>…` reads the sources only and names every finding with its file and line. The new check-step `15-lean-words` runs it for the five audited libraries, and the static steps have it; check-step 51 runs it for `TsLean` before its build. The audits after the builds are as before.
- **Found:** the scan took 29 s for 225 files (7.3 MB), nearly all of it in seven grids of 0.2 to 1 MB: at each `r` and `'` it copied the whole text read so far. It keeps the last 128 to 256 characters beside the text now and takes 0.9 s. The audits use the same scan and gain as much.
- The answers of the old and the new scan are equal on all 307 Lean files of the repository and on 60,000 random texts, 107 of which are refused.
- `TsLeanJudge` is not in the list: it is the program that judges, it uses `unsafe` and `setEnv`, and no audit reads it today either.
- CCR-EL-740: the table of the gates has row 61 for the step, and row 21 names the look before the build.

**Mistakes made on purpose**, 9, each red: the whole text copied each time; only the kept end looked at; the first finding only; a library without sources green; no look before the build in step 51; a library less in step 15; no exit code in the message; no standard error; a JSON error as it comes.

**Run, green:** on 429e4b3af the static steps, source-readers, the types of the packages and of the tests, check-gate-readers (1,225 of 1,235 files have a record that counts). Records: `check-steps-fail`, `command-file`, `drt-gate`, `gave-up`, `unread-annotations`; on 078ef868d, with the same text of these files, `step-record`, `axiom-audit`, `overloaded-declaration`, `proven-needs-every-step`, `two-numbers`, `merged-values`, `zones-against-node`.
**Not run:** the other changed test files of the command line (`compiled-fixpoint`, `cross-module-ref`, `every-name-has-an-owner`, `module-isolation`, `proven-limits`, `statement-assumptions`, `theorem-notes-on-screen`, `verify-project`, `verify-shipped-build`): long runs of Lean in which only the reading of the report changed; their types are checked, and the gate runs them. No whole suite and no `pnpm check` (§9.2).

### 2026-12-31T02:32Z · obj-O1-rev-262 · review → done
- **Approved:** the code of 429e4b3af, with the entry of 9d00f68ed. This branch is rebased onto the `main` that has T-P6-754; the code is unchanged.
- **Kind of change:** local. The scan is part of every audit, but it gives the same answers as before, so there is no wide run.
- **The scan, by reading:** the kept end is always the end of the whole text. It is asked only when the run of identifier characters begins at its third character or later. Then the character before the run is known whole, also when it is made of two halves, so the run is the same one as in the whole text. In every other case the whole text is read as before, and a run that reaches the start of a window still refuses the file.
- **The scan, by comparison, mine:** 70,100 texts made for the lengths around 128, 256 and 512, with letters of two halves, numbers, every kind of string, comments and escaped names. Old and new give the same findings in all; 37,587 have a finding, 33 are refused. As a control I broke the new rule in two ways in a copy: looking only at the kept end gives 447 differences in 16,000 texts, and a limit that is one lower gives 3 in 17,300.
- **On the repository:** the text of 225 files is clean, in 1.3 s.
- **Run by me** on 9d00f68ed: `check-steps-fail`, `command-file` and `unread-annotations`, 48 of 48. On this head: `gate-table` and `gate-readers`, since T-P6-754 changed the same table, and `static-steps`, which has the new step.
- **Not run:** nine long Lean test files of the command line in which only the reading of the report changed. The gate runs them.
- Whole suites: in the gate.
