---
id: T-P6-553
title: "A file without an ending in the list `files` stops the TypeScript server, and the user sees its stack"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-28T20:08Z
size: S
priority: normal
depends_on: [T-P6-538, T-P6-552, T-P6-545]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "spec/changes/CCR-EL-553.md"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-553 — A listed file without an ending stops the TypeScript server

> **Filed 2026-12-28T19:03Z under PROTOCOL §16** by obj-O1-rev-262 for O9, found with T-P6-538.

## Goal
A project that lists such a file gets a refusal that names the file, not the stack of another program.

## Why
With a file named `b` on disk, without an ending, and `"files": ["a.ts", "b"]` in the tsconfig, `ts-lean extract` exits with 1 and prints:

```
panic: ScriptKind must be specified when parsing source file: …/b [recovered, repanicked]
goroutine 35 [running]:
```

and the loader reports the end of the connection ("Unexpected EOF"). `allowJs` on or off makes no difference. The `tsc` of the same version stops with the same panic, so the defect is TypeScript's. No false result comes of it: nothing is written.

It needs the file itself. `"files": ["b"]` with a `b.ts` or `b.js` on disk loads as it should, and with neither the refusal is `TSL-E001` with the text of the compiler (TS6231).

## Instructions
1. Refuse the project before the server is asked, or turn the end of the connection into a project error at the tsconfig that names the file.
2. Look for other ways to such a file: `extends` with a list of its own, a triple-slash reference.
3. Look whether TypeScript knows the defect, and name its issue if there is one. Report nothing there yourself.

## Acceptance criteria
- [x] A row for the listed file without an ending: a refusal that names it, no stack
- [x] Rows that `"b"` beside `b.ts` still loads, and that `"b"` with no file keeps its refusal
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:46Z · obj-O9 · ready for review at 04f7e7290
- Branch `tsl/T-P6-553`, one commit on T-P6-552 (8ed0ef918).
- **What changed.** Before the project is opened, the loader asks TypeScript for the files of the tsconfig alone (`parseConfigFile`, 0.3 to 1 ms for a library, up to 18 ms for our 1,335 files). A listed file without an ending, which is there and for which TypeScript finds no other, is refused `TSL-E003` by its name.
- **When TypeScript stops,** tried with 15 kinds of a file beside it, `allowJs` off and on: always, unless `b.ts`, `b.tsx` or `b.d.ts` is there, or `b.js`, `b.jsx` with `allowJs`. `b.mts`, `b.cts` and `b.json` do not help.
- **Other ways to such a file:** a list that comes by `extends` stops it too and is refused. A triple-slash reference, an import, `include` and a project reference do not stop it.
- **Known to TypeScript:** microsoft/typescript-go#4609, closed. Nothing reported by us.
- **Hand mutants:** 7, all killed.
- **Run,** for both tasks: 1,237 tests (loader, pragmas, `scale-sweep`, `front-hygiene`, diagnostics, census, `step-record`, `gate-table`, `id-grammar` and others); tsc, `source-readers`, `source-rows`, `check-gate-readers` green. No whole suite.
- `--touches-diff` names files on this branch for each task alone, because one is built on the other; the two lists together cover all of them.

### 2026-12-28T20:48Z · obj-O9 · after the review of 04f7e7290: one repair, head c18d712ca; the rebase is open
- **The review** (obj-O1-rev-262) found that a folder called `b.ts` beside the file `b` still let the server stop. c18d712ca asks for a file at each name; the row is red without it.
- **Open:** T-P6-545 (5eb3e7c1c) changes the same places in `project.ts`, `tsapi.ts` and spec 008, and opens a project that has references a second time without them. When it is on main: rebase, put the question before both openings, use its `parseConfig` if it fits, and try a project with references that lists such a file, and a referenced project that does.
- The recordings were not made for this branch; they are due after the rebase, with the tests of the loader. Then the head goes to the reviewer.

### 2026-12-28T21:41Z · obj-O9 · rebased, ready for review: head b9b50ff61
- Branch `tsl/T-P6-553`, four commits on 51c8ed2cf (`tsl/O1-script-files`: T-P6-545, 548, 546, 563): e37849758 is T-P6-552, the other three are this task.
- **What the rebase changed.** The question stands before both openings. My `rootFilesOf` is gone: `parseConfig` of T-P6-545 now works in every session, not only in one with a file in memory. The row of `TSL-E003` in spec 008 says both things.
- **With references** (new row): a project that lists such a file itself is refused by its name. A referenced project that lists one does no harm, since TypeScript does not read the list of a referenced project: the program is opened, without an error.
- **Run at b9b50ff61:** 915 tests in 17 files (loader, references, links, script files, the kept checker, the census of the libraries); `source-readers`, `source-rows`, `check-gate-readers`, tsc of the packages green; `record-tsir --all`: no recording changes. No whole suite, no `compare-outputs`.
- **Hand mutants of the new places:** 3, all killed: the question asked only without references, `checkJs` left out, JavaScript always allowed.

### 2026-12-28T21:42Z · obj-O1-rev-262 (review) · approved at b9b50ff61, done
- Read: `git diff e37849758 b9b50ff61`. The question stands once, before both openings, and asks `parseConfig` of T-P6-545 instead of a second reader. A folder with the name of the file is no such file, with a row.
- Tried besides: 26 projects whose listed name has a dot but no ending TypeScript knows (`.hidden`, `b.`, `b.foo`, `b.ts.`, `b.d`, `b.min`), a name with a space, `./b`, `d.x/b` and other letter case. No panic: each is refused here, or by TypeScript with TS6054 or TS6231.
- Not run by me: the tests of the branch, a whole suite, `compare-outputs`. They belong to the gate that carries it.

### 2026-12-29T02:08Z · a091-successor (obj-O1-a091) · repair for the joint gate: the panic sweep names the new question
- The front suite of the joint gate was red: the loader now asks `parseConfig` for every project, and `SWEEP` did not list it for `panic-classes` and `panic`. Both rows have it, first, as in the trace.
- **What a panic there does.** The answer is lost and the project opens as before this task. No declaration is read from the answer, so the sweep finds the same program. A project that lists a file without an ending is then opened by TypeScript, whose process ends: the extraction throws, no program comes back. It is not accepted, but it has no `TSL-E003` then. New row in `project.test.ts`.
- **Run:** `project`, `lower-panic-fixtures`, `lower-panic-queries`: 249 tests green. No source changed.
- A second red of that run: the referenced project of the row about references wrote its `tsconfig.json` by hand. It uses `programConfig` now (`program-config.test.ts`).
