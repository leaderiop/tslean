---
id: T-P6-895
title: "A mount of another program that comes and goes does not stop a verify"
phase: P6
lane: process
status: review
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

# T-P6-895 — The outer namespace of the wall takes only the folders of the system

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
- [x] Behind the wall there are the same view and the same rights as before: compared on one machine, with the old head beside the new one
- [x] The same rows of the wall are green on Fedora and in the Ubuntu box, none skipped that ran before
- [x] A row with a mount that comes and goes, in a mount namespace of its own: red before, green after
- [x] Rows for the advice: a lasting cause names the option, a disturbance does not
- [x] A red build step in `premises-on-the-screen.test.ts` shows its message
- [x] No weakened version of the wall was run, and no damaged proof file was made
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What the wall shows and allows inside.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T15:10Z · obj-O9 · claimed → review
- Did: one commit, d0fda69a5. `wall.ts`: the outer `bwrap` takes only the folders of `SYSTEM`. The trial writes down what is mounted outside while the wall stands. A refusal says with `canPass` that another run can have a wall. `pipeline/verify.ts` names `--trust-proof-build` only without `canPass`. `premises-on-the-screen.test.ts` throws with the messages of the build step when that is not "pass". EL-COMP-013 §1.2, docs/cli.md, CCR-EL-901.
- Found on the way, same cause: of 40 trials beside a mount that comes and goes, 11 failed to bind `/`, and 6 refused a good wall ("/proc was seen behind it" and the like). The system gives the device number of a file system that is gone to the next one, and the two lists were of two moments.
- Acceptance:
  - The same view and rights: `find` over all but /proc/<pid>, the mounts, the capabilities, the ids, the limits, the environment, the descriptors, what can be written, and mounting or a namespace of its own, as the code behind the wall sees them. 95,322 lines, equal with the code of main and with this, and equal for main twice. On Fedora only; in the box the rows alone were run.
  - `packages/cli/test/lean-wall-trial.test.ts` on Fedora 44 (Node 26.13.0) and in the Ubuntu 26.04 box (Node 22.22.0): 60 passed, 1 skipped in both. The skipped one is for a runner that hands on descriptors, as before.
  - The three new rows with the `wall.ts` of main: 3 failed. With this one: passed. By a script, 200 of 200 trials gave a wall beside the same mounts.
  - premises-on-the-screen, walled-build, lean-wall, own-keys, kept-library, build-store, wall-arm-workflow, declarations on Fedora: 159 passed. premises-on-the-screen, walled-build, lean-wall, kept-library and the trial file in the box: 169 passed, 1 skipped.
  - A `bwrap` that only refuses makes premises-on-the-screen print the whole message of the build step; before it printed none.
  - The seven quick checks of the gate, `check-gate-readers.mjs --any --since 0` and `check-test-types.mjs`: green.
- Tree: 02a3a54c9ec2d3a35a02d8015964fb90674e0145; base 41539df72
- Baseline-only: no
- Probes: none. A changed version of the wall is not run without the word of the coordinator. The rows that already hand `bwrap` other arguments ran as they were.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. The trial's list of outside mounts was not in the order; it is the same disturbance.
- Open: why premises-on-the-screen.test.ts was red at 08:01 on 2027-01-02 is still not known. If it comes again, its output says why.
- Next: a review by somebody who did not write it. `rules` of the wall has changed, so kept builds of proof libraries are made once more.

### 2027-01-02T15:11Z · obj-O9 · review → review
- Did: the comparison of the view and the rights in the Ubuntu box too, by order of the coordinator; no file of the branch changed.
- Acceptance: the same script, with the walls of main and of d0fda69a5 as they are: 3,259 lines, equal, and equal for main twice (Ubuntu 26.04.1, bubblewrap 0.11.1, Node 22.22.0). Eight idle processes ran beside it: without them neither version finds a wall there, see Open.
- Open: in a container with few processes `bwrap` fails at `/proc/3/ns/ns`, on main as here. It is a line of *Found on the way* of O9.
