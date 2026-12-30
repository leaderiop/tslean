---
id: T-P6-701
title: "Two builds that write into one library run one after the other, also when they start in different folders"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T13:46Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/walled-build.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/recording.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "scripts/lean-scenarios.mjs"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "packages/cli/src/lean/build-lock.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "scripts/check-lean-seam.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-701 — One library, one builder

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. Found by a7951d5ea849e3dc6 with `lean-scenarios.mjs --check`.

## Goal
Two `ts-lean verify` at the same time, of two projects that use one library which is not built yet, both say of their project what each would say alone.

## Why
`lake` has no lock. The one of T-P6-422 and T-P6-499 (`oneAtATime` in `adapter.ts`) belongs to the folder where `lake` runs. A build also writes into the packages that it requires by path. Two builds in two folders then hold two locks and make the same modules of one library at once.

**A user meets it.** Tried with the product on 546f3183d: two copies of a good project with eight proven theorems, `verify` on both at once, `TSL_BUILD_STORE=off`, the library not built. In the first round one of the two ended with exit code 1:
```
verify: build: fail — lake build TsLeanProject P (the code of the proofs ran behind a wall): 2 error(s); 3 of 3 generated modules built
  TsLean.Lib.Clock was not built: no such file or directory (error code: 2) (no TS declaration located)
  TsLean.Logic was not built: no such file or directory (error code: 2) (no TS declaration located)
  something that the build needs was not there. […] put a file that Lean reads during the build (include_str) into that folder […]
```
The other one said 8 PROVEN. So a good project is refused, and the advice is about something else. Seen during that round: two `lean` processes of the two builds that wrote `TsLean/Loop` and `TsLean/Lib/Effect` at the same time.

- With the store of builds and a wall, the usual case, the modules of the repository are built in the repository's own folder first (`oursBuilt` in `pipeline/verify.ts`), and there the lock holds. That is by reading; the trial of it goes into the log.
- Without a wall, the same as with `TSL_BUILD_STORE=off`, by reading.
- `lean-scenarios.mjs --check`: twelve workspaces, one library. Ten cold starts, one red. Four plain `lake build` at once: 2 of 6 rounds had a failure.

## Instructions
1. A build takes a lock on every folder that it can write to: the workspace where it runs, and each package that it requires by path, also through another one. Each folder by its real path, with symbolic links resolved, and each once.
2. The locks are taken in one fixed order, the same for every build, so that two builds never wait for each other.
3. What T-P6-499 gave stays: a build of what is built does not wait; who waits says for whom after 10 s; the locks end with the last process of the build, however it ends.
4. Where a folder cannot be locked, the build starts as today. Where the required packages cannot be read, it does not start more loosely than today.
5. A build that failed because of something outside the project never reads like a refused proof, and the advice about `include_str` stands only where it can be the cause.
6. `lean-scenarios.mjs --check` builds through the same lock. A library that is not built is never reported as a difference to a recording.

## Acceptance criteria
- [ ] The trial above, with the product, repeated at least ten times with the store off and ten times with it: no round differs from a run alone
- [ ] A row: two builds in two folders that require one package run one after the other; two that share nothing run beside each other
- [ ] A row: the same package reached by a symbolic link is the same lock
- [ ] A row: two builds that require the same two packages in the opposite order both end
- [ ] A row: a build of what is built does not wait for a lock on a required package
- [ ] A row: a killed build gives all its locks back
- [ ] A row for the message of instruction 5
- [ ] Ten cold starts of `lean-scenarios.mjs --check`, all green

## Handoff log
