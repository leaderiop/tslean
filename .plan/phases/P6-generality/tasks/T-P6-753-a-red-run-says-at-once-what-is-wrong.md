---
id: T-P6-753
title: "A red run says at once what is wrong: a missing report shows how the command ended, and forbidden words in Lean are found before the build"
phase: P6
lane: process
status: claimed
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
- [ ] A row shows the text for a command that ended without its file: the code, the signal and the output are in it.
- [ ] No other test of the command line reads such a file without that function, and what was looked at is named here.
- [ ] A source with two forbidden words: both are named, with file and line, and no build has begun.
- [ ] The static steps are red for it, in seconds.
