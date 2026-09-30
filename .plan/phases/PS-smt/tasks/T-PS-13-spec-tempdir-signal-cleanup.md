---
id: T-PS-13
title: "The spec pass leaves its `.ts-lean-specs-*` directory in the user's project when the process is interrupted"
phase: PS
lane: front
status: review
owner: omp-smt-2
claimed_at: 2026-09-30T02:36:00Z
size: S
priority: normal
depends_on: [T-PS-12]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-13 — The spec pass leaves its temporary directory behind on SIGINT/SIGTERM

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-PS-12 review (omp-reviewer, 2026-09-30).

## Goal

An interrupted extraction does not leave `.ts-lean-specs-*` directories in the user's repository root, or the next extraction removes the ones no live process owns.

## Why

`attachSpecAnnotations` creates `<root>/.ts-lean-specs-XXXXXX/` (a generated `tsconfig.json` extending the user's, and `specs.ts`) and removes it in `finally`. `finally` does not run when Node is killed by a signal with the default handler: measured on a 400-function annotated project, SIGINT and SIGTERM sent while the pass ran each left the directory behind (`.ts-lean-specs-XAgOXD/{specs.ts,tsconfig.json}`). A leftover does not change later extractions (it is a dot-directory, which TypeScript's include globs skip; verified: identical output with and without it), but it is an untracked file in the user's tree that the tool created (it shows up in `git status`, and a user who adds the directory to a commit ships it).

## Instructions

1. Choose one: (a) create the directory under `os.tmpdir()` if the spec wrappers need nothing from the root (they import nothing; check `extends` with an absolute path and `@types` resolution), or (b) keep it under the root and, while the pass runs, install `SIGINT`/`SIGTERM` handlers that remove it and re-raise the signal (removed afterwards), plus a stale-directory sweep (a directory whose owner pid, recorded inside it, is not alive).
2. Test: spawn an extraction of an annotated project, kill it with SIGINT and SIGTERM once the directory exists, assert nothing remains (or that the next run removes it).

## Acceptance criteria

- [x] SIGINT and SIGTERM mid-pass leave no `.ts-lean-specs-*` directory (or the next run sweeps it), by test
- [x] extraction output unchanged (goldens byte-identical)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T04:55Z · omp-smt-2 · claimed → review
- Choice: **(b)**, keep the directory under the root, with justification for rejecting (a): the generated tsconfig `extends` the user's, and TypeScript resolves `compilerOptions.types` (and automatic `@types` inclusion) from the directory of the project it opens. Measured with the pinned `tsc` (TS 7): a user tsconfig with `"types": ["foo"]` (`node_modules/@types/foo` under the root) + a generated `extends` tsconfig in a directory outside the root → `error TS2688: Cannot find type definition file for 'foo'` (exit 1); the same files in `<root>/.gen/` → exit 0. Under (a) any project with `"types": ["node"]` would have every spec refused (the project error becomes TSL-E262 on every wrapper). A test pins the in-root behaviour (`types: ["foo"]` → spec attached, no diagnostic).
- Did (`packages/front/src/specs.ts`): (1) while a spec directory exists, one listener per signal (SIGINT, SIGTERM, SIGHUP; main thread only). A listener makes Node defer the signal to the event loop, so the synchronous pass finishes (or fails when a terminal's signal also hit the checker process) and its `finally` removes the directory; the listener removes anything still live and, **if it is the only listener for that signal**, uninstalls itself and re-raises the signal → the process ends killed by that signal exactly as with the default action; with a host listener, the host decides and nothing is re-raised. The listener is not removed at the end of the pass on purpose: the pass is synchronous, so a signal that arrived during it is delivered only afterwards, and removing the last listener before delivery would drop the signal (the process would keep running). (2) Each directory records `owner.json` (`{"pid": …}`); every pass first sweeps `<root>/.ts-lean-specs-XXXXXX` directories whose owner is dead (or which have no owner file and are older than 60 s — legacy leftovers, a crash between mkdtemp and the owner write). Nothing else is ever touched: name must match `^\.ts-lean-specs-[A-Za-z0-9]{6}$`, `lstat` must say directory (a symlink is never followed), and it must hold only `specs.ts`, `tsconfig.json`, `owner.json`; unreadable/invalid owner → kept. Nothing is written in the user's tree except that directory (the owner file lives inside it and is not in the spec project's `files`).
- Tests (`packages/front/test/specs-wiring.test.ts`, real kills, budget-independent: the child is signalled when its spec directory appears — polled every 2 ms, no fixed delay — and a pass that ended before the signal fails the test instead of passing silently): SIGINT and SIGTERM mid-pass on a 300-function annotated project → the child ends **by that signal** and the root holds exactly `index.ts`, `tsconfig.json`; SIGKILL → the directory remains with its `owner.json`, and the next in-process extraction removes it (300 specs attached, root clean); a sweep unit test (dead owner and old ownerless removed; live owner (parent pid), extra user file, fresh ownerless, invalid pid, symlink, wrong-length and non-prefixed names kept); the `types` test above. Mutation check: with the listener and the sweep disabled, the three kill tests fail (leftover `.ts-lean-specs-*`).
- Acceptance: `pnpm vitest run packages/front/test/specs-wiring.test.ts` → 13 passed · `node scripts/gen-tsir-goldens.mjs --check` → 48 goldens byte-identical (extraction output unchanged) · `pnpm tsc -p packages/tsconfig.json` → 0 · `check-plan` → OK · `pnpm check` → **exit 0** (142 files / 4021 tests; load 6.6 → 28.1; includes front hygiene, TSIR determinism).
- Typing note: the workspace typechecks against tiny Node stubs without `process.on/kill/pid`, `lstatSync`, `isMainThread`, `spawn`; they are typed locally at their only use (the stub files belong to other packages' touches).
- Residual: a pass signalled while the host has its own listener cleans up but lets the host decide (by design); pid reuse can keep a dead owner's directory until that pid is free (safe direction: never removes a live owner's).
