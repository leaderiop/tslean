---
id: T-P6-505
title: "The move to TypeScript 7.1.2: the paths and three calls of its API have changed"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T07:29Z
size: M
priority: normal
depends_on: [T-P6-504]
human_gate: null
touches:
  - "package.json"
  - "pnpm-lock.yaml"
  - "packages/front/package.json"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/**"
  - "scripts/ts-canary-known.txt"
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "packages/front/src/declared-twice.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/src/project.ts"
  - "spec/changes/CCR-EL-834.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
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

**The goldens show too little.** The front suite on the trial, each file isolated: 418 of 14,216 tests fail, in 29 of 306 files. (Two runs before that failed far more widely and measured only our test helpers.) The trial is kept as `refs/tsl/old/ts712-trial` (f2e688f50).

- **285 of the 418 are in five files that inject faults by patching `Checker.prototype` or `API.prototype`** (`call-flows`, `sibling-declarators`, `tsapi`, `scale-sweep`, `project`). In 7.1.2 a method is a getter that builds the function and stores it on the object it is read from. Whoever reads `Checker.prototype.x` binds it to the prototype, and after that it fails for every checker of the process: `Cannot read properties of undefined (reading 'api')`. Some also assign to what is read-only now. A shared worker carries the damage into other files, so the suite cannot run on 7.1.2 as it is.
- **The other 133 were not explained one by one.** `library-container-names` has 71, and those looked at are refused TSL-E241 where 7.0.2 extracts. `numeric-literal-range` (9) and `merged-enum-refused-part` (6) are about literals that are fractions or infinite.
- **One error is the checker's own:** `getTargetOfType returned no type for TypeObject …`, 157 times in the whole run, in our query `baseTypes`. Which tests it reaches was not looked at.

## Instructions
1. The changes above; `kept-checker.ts` needs a new form, because a snapshot is now updated from another one. The five files that patch a prototype need another way to inject a fault, for example a seam in `tsapi.ts`. That can be done before the move.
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

### 2026-12-28T12:31Z · obj-O1-rev-401 · plan amendment
- The result of the front suite on the trial stands under "What the trial needed".

### 2027-01-01T11:21Z · obj-O5 · plan amendment: two slices on main before the switch
- Did: branch tsl/O5-both-typescripts (an adapter that has one meaning for 7.0 and 7.1) and branch tsl/O5-import-phase (TSL-E015, CCR-EL-834). Neither changes the version of TypeScript, and the task stays claimed for the switch.
- A module that throws at its start, so that nobody asks again: 90 small programs in which a statement at the top level can throw while TypeScript is silent (a declared name that is not there, a call through `any`, `!` on a missing value, a use before the definition through a function, a cast, a library call out of its range); 81 throw, and the function beside them is extracted. That is the rule of EL-COMP-007 (T-P6-640): where the loading throws, nobody gets the function. Count in the six packages of qadi and the five outside projects of fixtures/generality, at the top level of files: 0 of each of these forms and of a bare `throw`, among 3,155 calls. Whether a library call among those is out of its range was not looked at. The coordinator confirmed the rule on 2027-01-01.
