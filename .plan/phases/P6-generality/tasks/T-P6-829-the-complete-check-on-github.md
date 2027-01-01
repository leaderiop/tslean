---
id: T-P6-829
title: "GitHub's complete check of main has been red since 2026-12-26: 22 test files that hold only on the machine of the owner"
phase: P6
lane: process
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T14:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".github/workflows/check.yml"
  - "scripts/lib/required-tools.mjs"
  - "packages/drt/test/module-form.test.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/exports-object.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/text-makers.test.ts"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/**"
  - "tests/declared-inputs.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/test-record.test.ts"
  - "scripts/gate-together.mjs"
  - "scripts/new-worktree.mjs"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/test/values-of-an-instance.test.ts"
  - packages/front/src/tsapi.ts
  - packages/front/test/a-node-without-an-answer.test.ts
  - packages/front/test/syntax-against-node.test.ts
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-829 — The complete check on GitHub is green again

> **Filed 2027-01-01 under PROTOCOL §16** by obj-O6, on the order of the coordinator: a slice of O3.

## Goal
`check` on GitHub is red only when something is wrong, and when it is red, the log that the coordinator reads says so.

## Why
The last green complete run is 52002241770 (2026-12-26). T-P6-516 repaired a part and left the rest to be seen on main; nobody looked. The runs 53108910247 and 53099045765 are red in the same 22 files, 153 tests and one suite: Ubuntu 26.04, Node 22.22.0, few processors.

Sorted from the log of 53108910247. "Seen": repeated on our machine. "Read": from the log or the source. "Open": not known yet, and what stands there is a guess.

| Cause | Files | |
|---|---|---|
| `z3` is not installed. `run-check` and `test-record` ask for it since T-P6-520, and a test that plays a local machine takes `GITHUB_ACTIONS` away | `check-order`, `gates-on-the-repository`, most of `kept-results`, `made-record`, `memory-scope` (3 of 4) and `test-reuse-commands`; by the exit code 2 probably also `load-flakes`, `run-check`, `step-record`, `take-made` and four rows of `test-record` | read |
| Node 22.22.0 lacks a member: the export `module.exports`, `Promise.try`, `RegExp.escape` | `exports-object` (4), `text-makers` (2), `type-predicates-named` (27) | read |
| Node 22.22.0 does not start the program of the row | `module-form` | seen |
| Node 22.22.0 does not read the program, perhaps for `using` | `changed-built-in` | open |
| The first limit of a call is 1 s, by the wall clock on Node 22; the function takes 0.86 s of processor time here | `throw-free-compared` | read |
| The processor is slower: 83 s where 75 are allowed | `scale-sweep` | open |
| The machine has less than 16 GiB | `memory-scope` (1) | read |
| `GITHUB_ACTIONS` is set, so the command compares nothing | `gate-readers` (2) | open |
| Node 22 removes an empty folder without rights, Node 26 does not | `declared-inputs` | open |
| No namespace of users for `unshare`, and other core tools | `test-record` (some 18) | open |
| `HOME` and `XDG_CACHE_HOME` | `run-generators` | open |
| The wall | `lean-wall` | T-P6-816 |

No value that Lean gives was found to differ between Node 22.22.0 and 26.13.0. The built-ins that Node 22 lacks and that we accept are T-P6-830.

## Instructions
1. Each cause is repaired where it is, and tried in a container with Ubuntu 26.04 and Node 22.22.0, or in a run on GitHub. No limit is raised and no row is left out. A row that cannot hold there says so by name.
2. `z3` is installed by the workflow.
3. A proposal, not built here: how the result of the last complete run reaches the history of the sentinel, and the smallest check under Node 22.22.0 before a push.

## Acceptance criteria
- [ ] A complete run on GitHub has none of these files red, `lean-wall` excepted
- [ ] The proposal is with the coordinator
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `lean-wall`: T-P6-816.
- The sentinel itself: the coordinator changes it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
