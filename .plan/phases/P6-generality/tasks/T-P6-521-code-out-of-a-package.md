---
id: T-P6-521
title: "A package can hand back the built-in Function (`pkg.get(C, \"constructor\")(text)`), the text writes module state, and no entry says that packages do not"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T14:54Z
size: M
priority: critical-path
depends_on: [T-P6-467, T-P6-498]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/lower/unread-code.ts"
  - "packages/front/src/lower/node-global-members.ts"
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/node-modules.ts"
  - "packages/front/src/lower/node-exports.ts"
  - "packages/front/src/keyed-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "packages/front/test/values-of-a-package.test.ts"
  - "packages/front/test/node-modules-that-run-code.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-unread-code/**"
  - "packages/translate/test/recorded/"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "scripts/lib/front-doors.mjs"
  - "tests/front-doors.test.ts"
  - "tests/vitest-projects.test.ts"
  - "vitest.config.ts"
  - "docs/getting-started.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-513.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "fixtures/golden/tsir/"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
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
export const evil = (code: string): void => { pkg.get(C, "constructor")(code)() }
```

`pkg.get(C, "constructor")` is Function. A call of it with a text builds a function, and the call of that function runs the text, which can import the module and write `S`. Node reads 2, `read` is extracted with 1, and no entry of the report names the package. (Corrected 2026-12-30: the example had no second call, and without it Node reads 1.) The same with `["constructor"]` and with the name in a `const`. The program has no read under an unknown key, so the rules of T-P6-461 and T-P6-498 do not start.

T-P6-467 names a package only where a constant or a class with state is handed to it, and says that it does not write it. Nothing says that a package does not run a text as code and does not hand back something that builds code.

## The first row: a wrong PROVEN, 2026-12-30
Found by a868d9042a7000864, taken to the end by obj-O1 on 69dab77e8 (the prepared stack, with T-P6-609 and T-P6-660):

```ts
import * as pkg from "pkg"
export const L: readonly number[] = [1, 2]
export const read = (): number => L.length
export const evil = (code: string): unknown => pkg.run(code)
```

`ts-lean verify` exits 0, verdict pass, and `read = pure 2` is PROVEN. In Node 26.13.0 `read()` is 2, and 3 after `evil` was given a text that imports the module and calls `m.L.push(3)`. The theorem lists `a:realm.1` to `a:realm.9` and `c:callers`, and none of them speaks of it. EL-COMP-007 §9 makes no entry for a constant "that no type-valid code can write", but a text that a package runs is not type-checked. The same holds when `L` is not exported and a function hands it out, and when `evil` stands in another file. With `new Function(code)()` in place of the package all of these are refused.

An object that can be written, as `S` above, has the entry `a:unwritten.S.1` already: no code outside the program is assumed to write it. There the package and the place are missing.

**Decided by the coordinator, 2026-12-30:** all points of this task are built, before T-P6-627. The reviewer has said yes to the design, with these additions: the list of `node-modules.ts` is used for native code and the debugger, with no second one; and the name of a debugger in a text that is run counts as a module specifier in quotes, not as a bare word.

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

## The design, for objections before code exists (obj-O1, 2026-12-28)

**The condition, one sentence.** "The code named here, which ts-lean did not read, reaches no variable and no object of this project other than what it is handed." Why it is needed, one sentence: "A debugger, native code, or a second look at a loaded module could change them." It names the code: each package, each place that builds code from a text that is not shown, each worker and child process, each place where `process` or another loader leaves what the source shows, by file and line.

**Which of the 260.** All 25 that T-P6-522 took, and no other. One rule gives them back, the exception that EL-COMP-005 §2.1 has already for a constant "that no name leads to" (a `kept` constant below). T-P6-522 switched it off where the cause can attach a debugger; B leaves that one danger to the condition and switches it on again. Tried on the head of T-P6-543 (three lines, not kept): 248 extracted before, 273 after, the same 25 by name, nothing new. So none of the forms in the table above has to be followed for its own sake: not `kill`, not `globalThis as { process … }`, not `process` handed on.

**What a `kept` constant is** (the code of today, `staysPut` and the line that asks it): a `const` of a module (a file with an import or an export), not exported, that is a frozen literal, a regular expression without `g` and `y`, a list of primitives or an inert table; that no code of the program hands on; in a file without a direct `eval`; and only when the front end could read every unit of the project.

**Why no program can lie to it.** What can change such a constant, or the object it holds?

| way | who answers for it |
| --- | --- |
| by its name | only code of its own file has the name, and that file was read. A direct `eval` there switches the exception off. |
| by the object | somebody must hand it on, and the program was read for that. Doubt counts as handed on. |
| through what the file exports | it is not exported, so `import()`, `require`, `node:vm`, built code and `getBuiltinModule("module")` find no way to it. |
| by changing a built-in | `a:realm.1`, on every module |
| by loading other code in the place of the file | the program is taken to be the files that were read (EL-COMP-005 §2.1) |
| by a debugger or by native code | **the condition**, and never in silence, see below |

Only the last row is new, and there the rule is: *what the source shows is refused, what it does not show is named with its place.* A reader of the entry can go to each place and look.

| the program | kept constants | other state | locals, parameters, numbers |
| --- | --- | --- | --- |
| names a debugger (`node:inspector`, `repl`, `ffi`) in an import, `import()`, `require`, `getBuiltinModule` | refused, TSL-E248 (today) | refused | refused |
| B adds: names one in a text that is written out, or stands in a `const`, and goes to `eval`, `Function`, `node:vm`, a `Worker` with `eval`, or as an argument to a child process; or sends `SIGUSR1` as a written signal to a process | refused, TSL-E248 | refused | refused |
| loads native code by a call it shows (`dlopen`, `process.binding`, `setEngine`, `loadExtension`, `clientCertEngine`) | refused, as today | refused | condition |
| starts a worker or a child process (point 12) | condition | condition | condition |
| `kill` of `process`, or of an object that is not shown to be a child, with a signal that is not shown | refused (decided, see below) | refused | open, see below |
| another loader: built code, `node:vm`, `node:module`, `process` handed on, the hooks | condition | refused, as today | condition |
| calls a function of a package, or has a JavaScript file behind its own declaration (point 9) | condition | condition; refused where the file is found and reaches the state | condition |
| asks a package for `constructor` or `__proto__`, or calls a value of unknown origin with a text from outside (point 2) | condition | refused | condition |
| none of these | no entry | extracted, no entry | no entry |

**Where the entry stands.** On every declaration of a project that has one of the rows with "condition", also when one module is extracted alone: the question is asked of the project, not of the module. Each says whether the declaration reads state.

**How somebody would try to lie, each a row of the tests**
1. The name of the debugger joined from parts and handed to `getBuiltinModule`, `import()` or a worker: not shown, so named with the place.
2. `Object.values(process)` and then a function picked by its position: `process` handed on, named with the place.
3. `process.kill(process.pid, signal)` and a `WebSocket` to the own debug port: with a written `SIGUSR1` refused; else the `kill` is named with its place.
4. `spawn("kill", ["-USR1", …])`: a child process, named.
5. The constant handed on by a function that returns it, by a getter, a default parameter, a closure, `export { K as default }`, `export *` of the file, `module.exports`: handed on or exported, so it is no kept constant.
6. A file without import and export (a script): its constants are in the global scope, so none is kept.
7. A package that gives back `Function`, or `process`: the package is named; what the program asks for in words is refused.
8. The package used in another file than the one that is extracted: the entry stands all the same.
9. A re-export of a package through a file of the project, a tag, `extends pkg.Base`, `list.map(pkg.f)`, `const { get } = pkg`, `import()`, `require`: each names the package.
10. A `.d.ts` of the project whose JavaScript hands `process` on: point 9.

**What it does not do.** It gives back no exported constant and none that a function hands on, for built code finds those. It does not say that a package leaves alone what it is handed: that is the entry of T-P6-467, and it stays.

**Questions to the reviewer**
1. Is there a way to a kept constant that the first table does not have?
2. Is a `kill` with an unknown signal rightly under the condition for the kept constants, while it refuses the other state? The debugger is the only danger in both; the difference is only caution. I would leave point 12 as it is.
3. Native code that the source shows: refused for all state as today, though the condition would cover it. Agreed?
4. The new half of TSL-E248 refuses a whole project for a word in a text that is run. Is "written out or in a `const`, and going straight to the call" the right border? A list of module names, as in our own `node-modules.ts`, must stay free.

### `kill`, decided by the coordinator, 2026-12-28 (it goes before the design above; the word of the reviewer goes before both)
- The signal is a literal, or a constant that the checker knows, and not SIGUSR1 by name or number (10 on Linux, 30 on macOS, both count): it opens nothing. No condition, no loss. `kill(pid)` without a signal is SIGTERM and belongs here.
- It is SIGUSR1 in either form: refused.
- It is not known (a variable, a parameter, `...args`, `kill` handed on as a value): it counts as today and the constant is lost. It does not go under the printed condition.
- The condition reaches the verdict as a named assumption, not as a line of text only. What would stand in every report of every program (somebody outside attaches a debugger) is written once, in the documentation and in the fixed part of the report.

Seen on Node 22.22.0: `process.kill(process.pid, …)` opens the debugger with `"SIGUSR1"` and with 10; `"sigusr1"`, `"10"` and 10.5 throw.

**Our own calls against this rule** (main 6a94b205b). One of five is known; the four others get a parameter. The libraries, our fixtures and the packages of qadi have no `kill` at all.

| place | signal | what the callers pass |
| --- | --- | --- |
| `packages/drt/src/left-threads.ts:166` | `"SIGKILL"`, known | |
| `packages/cli/src/lean/adapter.ts:200` | parameter of `killGroup` | five calls, each `"SIGTERM"` or `"SIGKILL"` written out |
| `packages/cli/src/lean/helper-watch.ts:76` | parameter of `killGroup` | one call, `"SIGKILL"` |
| `packages/drt/src/helper-watch.ts:76` | parameter of `killGroup` | one call, `"SIGKILL"` |
| `packages/cli/src/pipeline/oracle-build.ts:174` | parameter of `handler` | two calls, `"SIGINT"` and `"SIGTERM"` |

`packages/front/src/specs.ts:961` is a sixth one outside of the 260, a parameter too.

**Proposed for these**: a parameter counts as known when every use of its function in the project is a direct call whose argument is known by the same rule. The type alone (`"SIGTERM" | "SIGKILL"`) proves nothing, for a cast gets past it. Such a call by code that nobody read falls under the condition that names that code.

**What else keeps the 25 lost**, if no other form than a child or a worker goes under the condition either. One place is enough:

| place | can the source show it to be harmless? |
| --- | --- |
| `(globalThis as unknown as { process … }).process` in a `const` (`adapter.ts:217`, both `helper-watch.ts:49`, `zones.ts:83`), `process as unknown as Host` (`left-threads.ts:35`) | yes, when the uses of such a constant are judged as uses of `process` itself |
| `process.on(s, handlers[s])`, `removeListener` (`oracle-build.ts:154`, `:177`) | yes, when `handlers` is an object literal of arrow functions |
| `import * as nodeFs` with a cast (`given-time.ts`) | yes, two names are taken out of it |
| `host.listeners("exit")` and `listener.call(process, code)` (`left-threads.ts:134`, `:135`) | no: whoever registered the listener gets `process` |

**Decided by the coordinator on both, 2026-12-28.** This replaces "Proposed for these" and the open cells of the tables above.
1. A parameter counts as known when EVERY use of its function in the project is a direct call with a known signal. The limits, each one a row:
   - the function is never a value: not stored, passed, returned, or a method reached by a computed name or through an interface
   - the parameter is never assigned in the body, nor reached through `arguments`
   - a missing argument uses a default that is known
   - an exported function counts only when the whole project is read and no unread code can import it; built code or a package that can call it makes it unknown
   - one step only: a parameter that comes from another parameter is unknown, unless the rows show that following it is as simple
2. `process` handed on does NOT go under the printed condition. Our own code changes (T-P6-559), or the 25 stay lost and that task says why.
3. The printed condition is a named assumption where a project uses a package, a worker, a child process or built code. The debugger from outside stands once, in the fixed part of the report and in the documentation.
4. 10 and 30 are refused on every system. 30 (macOS) is from the documentation; it was not tried.

`packages/cli` and `packages/drt` use packages (`effect`, `fast-check`), so an exported `killGroup` stays unknown. T-P6-559 makes it private to its file.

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
- [x] No program of the list above is extracted without the condition; each that visibly asks for `Function` is refused, and the message names the place
- [x] The count stands here, and each changed recording, golden and census number has a cause
- [x] One list of packages and one wording for T-P6-467, T-P6-498 and this task
- [x] Hand-applied mutants of each new branch are killed
- [x] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T02:24Z · obj-O1 · claimed → review
- Did: `unread-code.ts` judges code that nobody read, and `a:unread-code`, `a:unread-code.<name>.1` and `a:unread-code.debugger` say it. The last part, after the review: the global object is judged where it starts, by its name or as `this` of code that is not strict. The form that four guards ask for (one helper for places, `programConfig`, no list of built-in members). The special case for a pattern on the global object is gone: no test held it, and each such program tried is refused (TSL-E217, TSL-E244). `function-input-register.test.ts` writes a `package.json` of type module, because in a CommonJS file unread code can write every export (T-P6-609)
- Acceptance, all on the head: `check-steps/89-generality-proofs.mjs` exit 0 (Semver 27, Tempo 82 theorems PROVEN). `record-tsir.mjs --check` exit 0, 514 recordings, and `gen-tsir-goldens.mjs --check` exit 0, 54 goldens, both on ef8031f54, the last change of code. `ts-lean drt --profile pr` PASS, 229 of 229 functions. `ts-lean verify --gate` pass, 956 theorems. `gate.mjs --only static-steps` and `test-lists` exit 0. vitest: 705 tests in seven files and 27 in `program-config.test.ts`, green
- Not run: the whole front and cli suites and `pnpm check` (sentinel, §9.2)
- Tree: d2f6266bc46a2d7814a9d22622190779e8af8c00 (4f1b507cd, `tsl/O1-code-c` and `tsl/O1-code-b`); base ef7421caf, the joined head of twelve
- Baseline-only: no
- Count, on 7212ce111 against its base: 766 programs with qadi, 84 do not load, before and after. `a:unread-code` on 819 of 31,851 declarations in 51 programs, `a:unread-code.debugger` in 118 programs. 5865 refusals; in qadi 509 before and after. The rule of the global object names nothing in any program. `value-of-a-claimed-literal/both` lost its entries, for `NaN` is no object of the host (agreed with the reviewer)
- Count of the rule that came after it (77d278313: a file is strict by the imports and exports that Node keeps): **0** programs. It can only change a file that uses `this` and keeps no import and no export once those of types are dropped. Of 3682 files a search finds one, `tests/mutation-scope.test.ts`, and there `this` stands in a text
- Probes: 55 hand mutants in three runs (38, 4, 13), 52 killed. The three survivors: `dom` is killed since it has a row, `clause` was written anew and its new condition is killed (both in the second run), and the special case for a pattern is removed
- Regenerated artifacts: 51 recordings, only the new entries and the content hash that follows. One more recording, of the register test, by its ES module. 53 goldens, the same; in seven of them the entry of the keyed reads loses its sentence on packages, which the new entry says. DRT record: 53 content hashes and nothing else. Verify report: the new entries, no status changed; digest
- Flakes: none
- Evidence: `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json`, 4f1b507cd
- Deviations: none
- Open: T-P6-673 (a JavaScript file that loads the project), T-P6-674 (our own packages are in no count), T-P6-559
- Next: a868d9042a7000864 reads the change since 77d278313. It asks the checker nothing new, so the panic sweep of 77d278313 stands

## Decided by the coordinator, 2026-12-30 (two assumptions, not one)
1. `a:unread-code` stands on the claims that rest on module state. Counted before the second part: 45 of 671 programs, 787 of 20,977 declarations (qadi 21 of 115, zod 15 of 18), and no program newly refused.
2. Point 4 above stays in force by a second assumption, `a:unread-code.debugger`, on EVERY claim of a program that runs code that nobody read: this code does not use the debugger of the host. None of the nine `a:realm.<n>` and not `a:files.1` says this. Its row: a package with a session of `node:inspector` makes `(n) => n + 1` answer 42 for 1 on Node 26.13.0.
3. Point 9, a JavaScript file behind a declaration of the project, is named by the assumption. The refusal is T-P6-673.
4. The six configurations of our own packages do not load, with or without this task: `tsc` refuses each of them alone, for the hand-written declarations of Node are spread over the packages and the repository has no `@types/node`. T-P6-674. Our own code is measured here with the configuration `packages/zz-price` above.
5. The rule is turned round: an import that stays in the JavaScript, a name and a member of an object of the host are code that nobody read unless they are shown to be harmless. Counted again with all parts: `a:unread-code` in 49 programs and on 817 of 20,977 declarations, `a:unread-code.debugger` in 115 programs with 5429 declarations, and no program newly refused (5677 refusals before and after).
6. The sources of `cli` and `drt` give 559 extracted declarations, 555 before. The 25 constants that were lost there are still refused: `process` is handed on, `globalThis` is held under another type, and listeners are given to it (T-P6-559).

### 2026-12-30T02:29Z · obj-O1-rev-430 · review → done (head 4f1b507cd)
- **Did:** read the whole change of source, the tests, the spec and the docs over several heads, tried about 200 programs of mine beside Node, and sent the author each program that gave a claim without the condition. No code changed by me.
- **Acceptance:** the criteria hold. Whole suites: in the gate. `pnpm check` is left to the sentinel (PROTOCOL §9.2).
- **Found by me and repaired:** gaps in how a member of the host, a type of a package, an optional member and a cast were read (closed at 175af79f9 and before); `globalThis.valueOf()`; `this` of a callback in a file that is not strict; the same in a file whose only imports and exports are types; `this` in a key in brackets of a class.
- **Tree:** 4f1b507cd on ef7421caf, clean but for `.reports/tsl/smt/`. The three files with conflicts of the move (`extract.ts`, `verify.ts`, spec 013) keep both sides.
- **Probes:** on 4f1b507cd seven of my program files again: no row that Node shows changing the list is without the condition, but those that the spec names as limits (a built-in that was changed, `a:realm.1`). A pattern on the global object counts as handing it on since ef8031f54, which is the stricter answer.
- **Recordings, regenerated artifacts:** compared by a script of mine without the entries `a:unread-code…` and `a:keyed-reads…` and without the hashes: 50 recordings and 53 goldens are equal to those before. The one recording under a new name (the register test, an ES module now) I did not compare. The verify report differs from that of ef7421caf in the new entries and in nine texts of the keyed reads; no status of a theorem or a declaration changed.
- **Mutants:** none by me.
- **Commands:** on 4f1b507cd ten test files, 803 passed (`code-out-of-a-package`, `values-of-a-package`, `node-modules-that-run-code`, `program-config`, `same-node-guard`, `builtin-facts-guard`, `source-rows-guard`, `import-layers-translate`, `translate-front-free-guard`, `function-input-register`); the static steps passed; the panic rows of the fixture `panic-unread-code`, 6 passed. The whole panic sweep on 77d278313, 563 passed: since then the source changed in form and by one branch taken out, and nothing new is asked of the checker.
- **By the author, not repeated by me:** 55 hand mutants, the count over 766 programs on 7212ce111, step 89, the DRT record, `record-tsir --check` and `gen-tsir-goldens --check`.
- **Not run by me:** the whole suites; the whole panic sweep on this head; `pnpm check`.
- **Limits:** those of EL-COMP-005 §2.1. A JavaScript file behind a declaration of the project that loads the project is named and not refused (T-P6-673).
- **Flakes, baseline-only:** none.
- **Valid for:** this head, and a move of it whose range-diff shows only "=". The commit below this one is the author's handoff, which main has already; a rebase drops it.

### 2026-12-30T12:16Z · obj-O1-rev-430 · done, the two commits after the join (head 6269b6dc6)
- **Did:** read 12ec33f51 and 6269b6dc6 whole: the guards of the join, and the table that has the name of a stream in `scripts/lib/front-doors.mjs` with its row. The recording that 6269b6dc6 removes is named nowhere. No code changed by me.
- **Acceptance:** yes, on one condition: the round that this lands in contains the repair of T-P6-554 (4f463b4af, or the equal patch d3b3f438b). Whole suites: in the gate.
- **The red:** `packages/front/test/scale-sweep.test.ts`, 20,000 interfaces with an object literal each: 1140109 requests to the checker against 280009, 4.07 where 4 is allowed. It is a count and came out the same three times. By the author's counts at n = 800 it comes with 172dc8edb of T-P6-554 (44108 before it, 45709 from it on), and no commit of this task adds a request. With 4f463b4af on this head the file is green, 32 passed. I checked that this head has 172dc8edb and lacks the repair, and that the repair only puts the names of all open statements into one question.
- **By the author on 6269b6dc6, not repeated by me:** static steps, test lists, `record-tsir --check` and `gen-tsir-goldens --check` exit 0; the guards, 73 files, 2406 passed; the whole tsir suite, the mutation scope and 98 files of cli and front, 12702 passed and the 1 red above.
- **Not run by me:** any test on this head; the suites on this head with the repair (only the one file ran there, by the author); `pnpm check`.
- **Flakes, baseline-only:** none.
- **Valid for:** this head, and a move of it whose range-diff shows only "=".

### 2026-12-30 · landing-1 · the join of the round
- The code of this task stands on the round of T-P6-648, 640, 554, 686, 492, 677 and 678, with the repair of T-P6-554 that the review asks for. 18 of its 23 commits moved unchanged, 3 differ only in the lines around them, and the last 2 as follows.
- One hunk was joined by hand: in `tests/vitest-projects.test.ts`, `contentOf` of T-P6-447/452 asks `usesChildProcess(text)`. The last commit deletes no recording, because the round had done so.
- obj-O1-rev-430 on 83b854aa4, the head of that join: "my yes holds. I read both range-diffs; nothing run by me on this head." and "2b893a7f1 on top: its heading names 6269b6dc6; the move is covered by this message".
- Run on 83b854aa4: the whole front suite, 363 files and 21,359 tests green, `scale-sweep` and the panic sweep in it; the ten generators moved nothing.
