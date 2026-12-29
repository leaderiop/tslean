---
id: T-P6-612
title: "A Lake that fills its artifact cache beside `verify` does not make the audit red"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/test/verify.test.ts"
  - "lakefile.toml"
kpis: []
adrs: []
evidence: []
---

# T-P6-612 — A hard link is no changed library

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 (objective O7), out of the gate of T-P6-591.

## Goal
Two test files that run at the same time in one worktree do not make each other red through the compiled files of the repository. `verify` still sees every change of a compiled file, also one that was undone.

## Why
The gate of T-P6-591 (164a87e12, 2026-12-29, 08:24) was red in one row of `packages/cli/test/verify.test.ts`: "30 finding(s)", `.lake/build/lib/lean/TsLean/….olean was changed after the generated library was built`. No byte had changed.

- `verify` marks each compiled file with its hash, inode, size and the time of its last change (ctime), since T-P6-465.
- The row "`verify --project` does not use a changed entry of Lake's artifact cache either" of `verify-shipped-build.test.ts` (T-P6-515) starts Lake as a user does who has the cache on. That Lake puts the 30 compiled files of TsLean from the repository into the cache as hard links. A new link, and its removal, set the ctime.
- Seen in a run: `Array.olean` had 1 link, then 2, then 4, and the others lay in `cache/artifacts/` of that row.
- Tried by hand: the row of `verify.test.ts` alone is green. With a program beside it that makes and removes a hard link to `Array.olean` it is red with the same sentence, for that one file.

The result is wrong in the safe direction: `verify` refuses what is true, and claims nothing that is false. A user can meet it too, when a Lake with the cache on builds beside `verify`.

## Instructions
1. Find the smallest way by which the row of T-P6-515 no longer touches the compiled files of the repository, and still shows that a changed entry of the cache is not used. First ask Lake whether `enableArtifactCache = false` in the repository's own `lakefile.toml` keeps its files out of the cache of a workspace that requires it. That would help the user as well. It changes an input of nearly every kept result, so land it with something that does that anyway.
2. The mark keeps the ctime. Without it a change that is undone is not seen (T-P6-465).
3. If a user can still meet the red, the sentence says what may have happened, and what to do.
4. Mistakes planted in the marks or in the wall only in the closed box.

## Acceptance criteria
- [ ] A row: after the row about the cache the compiled files of the repository have the ctime from before it.
- [ ] The rows of T-P6-465 about a change that is undone stay as they are.
- [ ] `verify.test.ts` and `verify-shipped-build.test.ts` started together in one worktree are green three times.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
