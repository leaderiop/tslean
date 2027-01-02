---
id: T-P6-894
title: "A mount of another program that comes and goes does not stop a verify"
phase: P6
lane: process
status: claimed
owner: obj-O9
claimed_at: 2027-01-02T14:38Z
size: S
priority: critical-path
depends_on: [T-P6-816]
human_gate: null
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "packages/cli/test/premises-on-the-screen.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-901.md"
  - "docs/cli.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-901
---

# T-P6-894 — The outer namespace of the wall takes only the folders of the system

> **Filed 2027-01-02 under PROTOCOL §16** (O9) by obj-O9, by order of the coordinator. Found at landing place 2 in the gate of T-P6-871.

## Goal
`verify` builds a proof library behind its wall also while another program, for example Docker, mounts and unmounts something on the machine. Where a run was only disturbed, it does not advise to do without the wall.

## Why
On 2027-01-02 at 08:00 `own-keys.test.ts` was red once: `bwrap` could not bind `/`, because containerd had a mount at `/tmp/containerd-mount1781807603` for a moment. The outer `bwrap` of `packages/cli/src/lean/wall.ts` takes `--ro-bind / /`, with every mount of the machine, and only holds a shell that waits. What is behind the wall does not see that view: it enters the user and the process namespace of the outer one, and not its mounts. The message then named `--trust-proof-build` as a way out, which takes the protection away for a disturbance that passes.

`premises-on-the-screen.test.ts` was red at the same time with "1 error(s)", and did not print the error, so its cause is open.

## Instructions
1. First `premises-on-the-screen.test.ts` prints the error of the build step when it is red.
2. The outer `bwrap` takes only the folders of the system that the wall itself takes.
3. `--trust-proof-build` is named only where a lasting cause is known. Everything else says what happened and to run `verify` again.

## Acceptance criteria
- [ ] Behind the wall there are the same view and the same rights as before: compared on one machine, with the old head beside the new one
- [ ] The same rows of the wall are green on Fedora and in the Ubuntu box, none skipped that ran before
- [ ] A row with a mount that comes and goes, in a mount namespace of its own: red before, green after
- [ ] Rows for the advice: a lasting cause names the option, a disturbance does not
- [ ] A red build step in `premises-on-the-screen.test.ts` shows its message
- [ ] No weakened version of the wall was run, and no damaged proof file was made
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What the wall shows and allows inside.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
