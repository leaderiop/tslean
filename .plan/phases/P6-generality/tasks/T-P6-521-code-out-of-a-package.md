---
id: T-P6-521
title: "A package can hand back the built-in Function (`pkg.get(C, \"constructor\")(text)`), the text writes module state, and no entry says that packages do not"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T14:54Z
size: M
priority: critical-path
depends_on: [T-P6-467, T-P6-498]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "spec/changes/CCR-EL-513.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-513
---

# T-P6-521 — Code that comes out of a package

> **Filed 2026-12-28T14:54Z under PROTOCOL §16** by obj-O6-rev-382, for O1 (no false result), on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-498; seen on main at c0fa6132d.

## Goal
A program that calls a function of a package says what it assumes of that package, and a program that asks a package for `Function` itself is refused.

## Why
`get` of a package reads a member by its name, as lodash's `get` does:

```ts
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
class C {}
export const evil = (code: string): void => { pkg.get(C, "constructor")(code) }
```

`pkg.get(C, "constructor")` is Function. A call of it with a text builds code, which can import the module and write `S`. Node reads 2, `read` is extracted with 1, and no entry of the report names the package. The same with `["constructor"]` and with the name in a `const`. The program has no read under an unknown key, so the rules of T-P6-461 and T-P6-498 do not start.

T-P6-467 names a package only where a constant or a class with state is handed to it, and says that it does not write it. Nothing says that a package does not run a text as code and does not hand back something that builds code.

## Decided by the coordinator, 2026-12-28
1. **The base is a statement.** Every program that calls a function of a package has a named condition: the packages it names do not run a text as code, and do not hand back `Function` or a function that builds code. Count first in how many recordings, corpus results and outcomes of qadi, tempo and zod it appears; the coordinator is told before any of them changes.
2. **A refusal on top, where the program itself asks for it**: a package is given `constructor` or `__proto__` as a name, also through a `const`, in a list, or as a part of the text of a path (`"a.constructor.b"`); or a value that the program does not know is called with a text that came from outside.
3. **One rule** with the package rule of T-P6-498 and with T-P6-467, and no third list. It is built on the head of T-P6-498 when that is approved.

## Measured and decided, 2026-12-28 (after the count)
A text that runs in the program needs no name to change more than state. On Node 22.22.0 and 26.13.0 it starts a worker or a child process, which attaches a debugger to the main thread and changes a local, a parameter and a constant that is a number. So a list of constants closes nothing.

4. **The condition stands on every declaration** of a project that builds code or uses a package by value, `a:package-code.<name>.1`. It names two things: the text or the package does not use the debugger, and it does not load a file of the project. EL-COMP-005 §2.1 keeps its exception for a constant that no module exports, whose reason is true under this condition; `node:vm` and the other loaders of T-P6-522 then follow it too.
5. **A changed built-in is not named here**: `a:realm.1` stands on every module, and EL-COMP-007 §10 names packages and built code (agreed with obj-O5, T-P6-490).
6. **`verify` prints one line for this and for `a:keyed-reads`**: the number of theorems, the names of the packages, whether code is built from a text, and where the full text is. In the report and the JSON the entries stay separate. Each says whether the declaration reads state or stands there only because of the debugger and loading. The text is for a reader who does not know the debugger: one sentence what is assumed, one why.
7. **No status word changes.** It is an assumption as `a:realm.1` is. No gate, summary number or known-limit row counts it as a loss.
8. The list of packages, the filter and the wording are one with T-P6-498 (agreed with obj-O6); its entry then says nothing of packages. A value that may come from a package needs a test of its own, where doubt counts as yes.

| the count, on main at af6c0fb9c | runs | get the condition | declarations | from built code | from a package |
| --- | --- | --- | --- | --- | --- |
| our own programs (64 more are refused as projects) | 638 | 85 | 5171 of 20558 | 503 | 4722 |
| qadi | 73 modules | 68 | 102 of 118, 26 read state | 0 | 102 |
| zod | 1 | 1 | 18 of 18 | 18 | 0 |
| tempo, std-semver, compare-versions | 3 | 0 | 0 | 0 | 0 |

The modules of Node that run code are T-P6-522, which lands first.

## Added by the coordinator, 2026-12-28 (after T-P6-522)
9. **Code that nobody read** is also a JavaScript file behind a declaration that the project wrote (`x.d.mts`, `x.d.ts`, `declare module`). It stands in the same entry by its path. Node reads 2 and `read` is extracted on main today. Where the file can be found, its imports are read as text (`import`, `import()`, `require`, through further unread files): if it reaches a file of the project, the constants with state there are refused with the place; a name that is computed reaches everything. Where it cannot be found, the condition alone. Files that ts-lean reads (`allowJs`) are not meant. If this grows large it becomes a task of its own, and the condition names the case until then. Count by a search over the import lines: 6 of 669 folders of our programs, none with a JavaScript file at the place; two test files of qadi; none in the libraries.
10. **A package is named by where its file lies**, as `resolveOrigin` does (T-P6-490), never by its having a `.d.ts`: one row with TypeScript source beside the one with a `.d.ts`, same entry.
11. **The words shared with `a:keyed-reads`** (agreed with obj-O6): "a function or an object of Node that loads or runs code, such as `process`, `getBuiltinModule`, `mainModule`, `_load` or `createHook`".
12. **`node:child_process` and `Worker` go under the condition**, printed in the report, and no longer refuse the state. `kill` of an object that is shown to come from `spawn`, `fork`, `exec` or `execFile`, and `terminate` of one from `new Worker(…)`, does not count; every other `kill` does.
13. A key that nobody knows, read off the context of a test of `node:test` (rows `v2` and `v3` of the reviewer): T-P6-498 refuses it, and the join of the two tasks must keep that.

**The number to win back.** T-P6-522 costs 25 of the 260 extracted declarations of our own `packages/cli` and `packages/drt` (main 4dec48a3a against its head 41934ee6c, 1125 declarations). All 25 are constants that no module exports, no function is among them.

| what counts there | places |
| --- | --- |
| an import of `node:child_process` | 6 files |
| `kill` of `process`, also under another name | 5 |
| `globalThis as { process … }`, held in a constant | 4 |
| `child.kill(…)` of a child process | 2 |
| `process` handed on | 2 |
| `process.on` and `removeListener` with a listener from elsewhere | 2 |
| an import of `Worker` | 1 |
| `fs`, `path` or another module handed on, `https.get(url)` | 0 |

One place is enough to lose the state of the whole project, so the gain shows only when each form that is left is gone or stands under the condition. To measure it again, in a worktree with the head to measure:

```sh
mkdir packages/zz-price
echo '{ "extends": "../../tsconfig.base.json", "include": ["../cli/src/**/*.ts", "../drt/src/**/*.ts", "../*/src/**/*.d.ts", "../*/test/**/*.d.ts"], "exclude": ["../*/test/fixtures/**"] }' > packages/zz-price/tsconfig.json
node --input-type=module -e 'const { extractTypeValid } = await import(process.cwd() + "/packages/front/src/extract.ts"); const { outcomes } = await extractTypeValid("packages/zz-price/tsconfig.json", { repoRoot: process.cwd() }); const n = {}; for (const { status } of outcomes) n[status] = (n[status] ?? 0) + 1; console.log(n)'
rm -r packages/zz-price
```

## What the reviewer will attack (a868d9042a7000864)
- The name as a path (`"constructor.constructor"`, `"a[constructor]"`), in a list, in an object (`{ path: "constructor" }`), through a `const`, a parameter or a default, in a template or a tag, joined from parts. Where the source cannot show the text, the condition has to carry it.
- Uses of a package that are no direct call: a tag, a function handed on (`list.map(pkg.f)`), `extends pkg.Base`, `const { get } = pkg`, a re-export through a file of the project, `import()`, `require`.
- The condition appears for a module that is extracted alone, while another file of the project uses the package.

## Instructions
1. The programs of the reviewer as rows, red on main, and one row for each form above.
2. The count, before a recording changes.
3. The condition and the refusal in one place with T-P6-498's list of packages, agreed with obj-O6.
4. The text of the condition in EL-COMP-005 §2.1 and EL-COMP-007 §9 (CCR-EL-513).

## Acceptance criteria
- [ ] No program of the list above is extracted without the condition; each that visibly asks for `Function` is refused, and the message names the place
- [ ] The count stands here, and each changed recording, golden and census number has a cause
- [ ] One list of packages and one wording for T-P6-467, T-P6-498 and this task
- [ ] Hand-applied mutants of each new branch are killed
- [ ] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
