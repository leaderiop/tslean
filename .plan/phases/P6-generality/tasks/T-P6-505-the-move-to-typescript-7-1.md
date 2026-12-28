---
id: T-P6-505
title: "The move to TypeScript 7.1.2: the paths and three calls of its API have changed"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-504]
human_gate: null
touches:
  - "package.json"
  - "pnpm-lock.yaml"
  - "packages/front/package.json"
  - "packages/front/src/**"
  - "packages/front/test/**"
  - "scripts/ts-canary-known.txt"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-505 — The move to TypeScript 7.1.2

> **Filed 2026-12-28T12:07Z under PROTOCOL §16** by obj-O1-rev-401, a case of O2, on the coordinator's order: normal, not now.

## Goal
The front end runs on TypeScript 7.1.2 and gives the same TSIR as on 7.0.2, or each difference has a reason.

## Why
7.0.2 is pinned (R-2). `scripts/ts-canary.sh` measures 7.1.2 since T-P6-500, and it breaks. Until this task is done the nightly shows it as a known failure (`scripts/ts-canary-known.txt`, T-P6-501).

## What the trial needed
On main of 2026-12-28, in a throwaway worktree:

1. Every import: `typescript/unstable/<x>` is `typescript/<x>`.
2. In `packages/front/src/tsapi.ts`:
```
-export type CheckerProcess = Pick<API, "updateSnapshot" | "clearSourceFileCache" | "close">
+export type CheckerProcess = Pick<API, "createSnapshot" | "clearSourceFileCache" | "close">
-        const snapshot = api.updateSnapshot({ openProjects: [tsconfig] })
-        const project = snapshot.getProject(tsconfig) ?? snapshot.getProjects()[0]
+        const snapshot = api.createSnapshot({ openProjects: [tsconfig] })
+        const project = snapshot.getConfiguredProject(tsconfig) ?? snapshot.getProjects()[0]
-        return { program: project.program, adapter: checkerAdapter(project.checker), rootFiles: project.rootFiles }
+        return { program: project.program, adapter: checkerAdapter(project.checker), rootFiles: project.program.getRootFileNames() }
```

With that the sources of all packages type-check, and 50 of the 53 goldens are identical; the other three differ only in order (T-P6-504).

**The goldens show too little.** The front suite on the trial fails widely. Its first run is no measure (7,601 of 14,216 tests), because the test helper `packages/front/test/support/kept-checker.ts` still used the old `updateSnapshot`. A run without that helper is in the handoff log below as soon as it has ended.

## Instructions
1. The changes above; `kept-checker.ts` needs a new form, because a snapshot is now updated from another one.
2. Go through what the front suite then shows. A query that throws where 7.0.2 answered comes first: the front end contains it and refuses the declaration.
3. The comments that name 7.0.2 in `tsapi.ts`: which are still true? One says that a panic is fixed in 7.1.2 (T-P6-326).
4. Empty `scripts/ts-canary-known.txt`.

## Acceptance criteria
- [ ] `sh scripts/ts-canary.sh 7.1.2` → `shape: ok`, `behaviour: ok`
- [ ] Goldens and census: unchanged, or each difference with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What 7.1.2 offers that is new.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
