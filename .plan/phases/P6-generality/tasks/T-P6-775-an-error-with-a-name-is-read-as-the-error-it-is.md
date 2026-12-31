---
id: T-P6-775
title: "An error of Lean that has a name keeps its place and its severity when Lean's output is read"
phase: P6
lane: process
status: in-progress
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
- [ ] The answer to the question, by reader, in the handoff
- [ ] A row for each shape above, from recorded output of the pinned Lean and Lake; those with a name are red before
- [ ] A named error after a warning, after another error, and with nothing before it: one diagnostic with its own place each
- [ ] A named error beside an allowed one makes `lean-of-recordings` red
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
