# CHK exit report

> **Task:** T-CHK-EXIT · **Measured:** 2026-11-30 on branch `tsl/T-CHK-EXIT-chk-exit`, based on `main` `7c77ba89` (T-CHK-01 … T-CHK-47 all `done`; the branch diff is this report, the glossary, the task file and the EL-COMP-016 sentence) · **Author:** wf16-impl-T-CHK-EXIT · **Reviewer:** (pending)
> **Verdict:** every D-09 CHK check passes as written except one. The gate "panic containment exists once" finds **four bare catch-alls** around checker-reaching code outside `tsapi.ts` (`mono.ts:448,504`, `lower/module.ts:252,1031`) that swallow every error, not only the contained checker panic. No native panic reaches them (the adapter contains every native read), and every fallback is a refusal, so no claim is wrong. But a defect of the planner or of the type mapper reads as a checker panic, which is the class T-CHK-41 closed for the trust scan (C09.44). Per the task's Pitfalls, a failed gate is not fixed here: it is filed as **C09.51 / T-CHK-48** (plan commit `7c77ba89`), and T-CHK-EXIT now depends on it. **The epic closes when T-CHK-48 is `done` and section 1.6 is re-measured.**

All commands ran from the worktree `../tsl-T-CHK-EXIT` with `TMPDIR=$PWD/.tmp`. Exit codes are unpiped. The task's `rg -nE` form is `--encoding` in ripgrep (15.2.0 here, as T-SRC-EXIT found with 15.1.0), so the patterns ran as `rg -n -e` with the pattern text unchanged. Machine load average during the runs was 5 to 50 (five agents on one machine).

## 1. Gate results

| # | Check (D-09 "Verification", the CHK items) | Target | Measured | Pass |
|---|---|---|---|---|
| 1.1 | Hygiene gate and its self-test | `front hygiene: ok`; one planted case per rule | ok; 625 tests, 18 rules, each with a planted case | ✅ |
| 1.2 | Counts (checker calls, API views, flag masks, flag enums) | no match outside `tsapi` | no match (4 × exit 1) | ✅ |
| 1.3 | Only the adapter names TypeScript | `tsapi.ts` only | `packages/front/src/tsapi.ts` only | ✅ |
| 1.4 | T-P0-67 behaviour | tuple extracted and agrees with Node; rest refused naming `rest` | 33 tests pass; T-P0-67 `done` | ✅ |
| 1.5 | Detached mapping | no `withScratch`/`scratchMap`; tests pass | no match; 14 tests pass | ✅ |
| 1.6 | Panic containment exists once | no containment of a checker call outside `tsapi` | 4 catch-alls swallow every error around checker reads | ❌ → C09.51 / T-CHK-48 |
| 1.7 | Performance | both T-CHK-07 ratios ≤ 1.10 | 0.99 and 1.06 (reviewer); 0.89 and 0.83 (implementer) | ✅ |
| 1.8 | `packages/front/test` | all pass | 95 files, 7073 tests pass | ✅ |
| 1.9 | Glossary | 4 rows | 4 matches | ✅ |
| 1.10 | `node .tasks/tracker.mjs` / `node scripts/check-plan.mjs` | exit 0 | exit 0 on `main` (252 tasks, 261 findings, 12 decisions; 550 tasks valid) | ✅ |
| 1.11 | `pnpm check` | exit 0 | deferred to the re-measurement after T-CHK-48 (section 8) | — |

### 1.1 Hygiene gate

```text
$ node scripts/check-front-hygiene.mjs
front hygiene: ok                                                         exit=0
$ pnpm vitest run packages/front/test/front-hygiene.test.ts
 Test Files  1 passed (1)      Tests  625 passed (625)                    exit=0
$ node -e 'import("./scripts/check-front-hygiene.mjs").then(m => console.log(m.ruleNames().length, m.ruleNames().join(", ")))'
18 positional child access, positional kids helper, string syntax-kind comparison, identifier text comparison, ts-import,
   dynamic-import, dynamic-code, checker, api-view, flag-enum, flag-mask, bridge, augmentation, brand-closed, test-seam,
   computed-seam, tsapi-namespace, corpus-specific function name
```

The self-test iterates the script's own rule tables (`RULE_TABLES`, `ruleNames()`). "every rule the script exports has a planted case" and "a rule added to the script with no planted case fails the coverage check by name" both pass, so a rule without a planted case cannot exist. The planted-import typecheck cases are in `describe("the raw checker types are not exported by tsapi.ts")`: a positive control compiles, and a planted `import type { … }` and `import { … }` of each raw checker type does not compile. No ratchet or allowlist remains (`grep -n -i 'ratchet\|allowlist' scripts/check-front-hygiene.mjs` → no match; the test names the former ratchet file `lower/context.ts` only to prove that no file is exempt).

### 1.2 Counts

```text
$ rg -n -e 'checker\.[a-zA-Z]+\(' packages/front/src | rg -v '^packages/front/src/tsapi'                                   exit=1 (no match)
$ rg -nU 'as unknown as \{[^}]*\b(getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|hasRestParameter|flags|valueDeclaration|declarations|intrinsicName)\b' packages/front/src | rg -v '^packages/front/src/tsapi'
                                                                                                                             exit=1 (no match)
$ rg -n -e '1 << [0-9]|flags[^&;]*& *(0[bx])?[0-9]' packages/front/src | rg -v '^packages/front/src/tsapi'                    exit=1 (no match)
$ rg -n -e '\b(TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\.' packages/front/src | rg -v '^packages/front/src/tsapi'
                                                                                                                             exit=1 (no match)
```

D-09's own literal greps were also run:
- `grep -rE 'checker\.[a-zA-Z]+\(' packages/front/src | grep -v '^packages/front/src/tsapi.ts'` gives 0 lines.
- `grep -rnE '1 << [0-9]|flags[^&]*& *(0[bx])?[0-9]' packages/front/src | grep -v tsapi` gives 0 lines.
- `grep -rn 'as unknown as' packages/front/src | grep -v tsapi` gives 284 lines in 19 files. None is an API-shape view of a checker handle. Classified by the keys of the inline views (`rg -no 'as unknown as \{[^}]*\}'`): `expression` (76), `name` (51), `text` (36), `initializer` (16), `arguments` (13), `operatorToken`, `left`/`right`, `typeParameters`, `statement(s)`, `body`, `modifiers`, … These are syntax-node child views, the typed-AST re-exports D-09 Rule 5 keeps. A few are Node-process and fs views in `specs.ts` (`process`, `mtimeMs`, `isMainThread`, `threadId`), and two are TSIR effect fields in `effects.ts` (`throws`, `mutatesParams`). The named-type casts are `Node` (4), `Diagnostic` (3), `Assumption` (2), `TypeMapCheckpoint`, `TsirType`, `DeclId` and `CheckpointData` (1 each). No view names a handle member of D-09 Rule 2(c). The acceptance regex above is the one that targets those members, and it has no match.

### 1.3 Only the adapter names TypeScript

```text
$ node scripts/check-front-hygiene.mjs                       front hygiene: ok   (the ts-import, dynamic-import and dynamic-code rules cover every syntax and every non-test source under packages/**)
$ rg -ln '["'"'"'`]@?typescript["'"'"'/`]' packages/*/src
packages/front/src/tsapi.ts                                  exit=0 (one file)
```

### 1.4 T-P0-67 behaviour

```text
$ pnpm vitest run packages/front/test/tuple-types.test.ts packages/translate/test/tuples.test.ts --reporter=verbose
 Test Files  2 passed (2)      Tests  33 passed (33)                      exit=0
   17 ✓ |unit| packages/front/test/tuple-types.test.ts
   16 ✓ |spawning| packages/translate/test/tuples.test.ts
```

- `(p: readonly [number, string]) => p[0]` is `first` in `packages/translate/test/fixtures/tuples/input.ts:11`. The test "agrees with Node on every modelled position in the real Lean compiler" runs it in Node and `#guard`-checks the Lean.
- `[number, ...string[]]` is `withRest` in `packages/front/test/fixtures/tuple-types/input.ts:23`. "a rest member" asserts the message contains "tuple with a rest member" and "index 1" (`TSL-E115`).
- `.plan/phases/P0-front-end/tasks/T-P0-67-tuple-element-flags.md` has `status: done`. The fulfils ledger, `.tasks/TRACKER.md` §4 on `main`, reads `| T-P0-67 | done | T-CHK-06 | done |`.

### 1.5 Detached mapping

```text
$ rg -n 'withScratch|scratchMap' packages/front/src                       exit=1 (no match)
$ pnpm vitest run packages/front/test/types-detached.test.ts
 Test Files  1 passed (1)      Tests  14 passed (14)                      exit=0
```

### 1.6 Panic containment exists once: FAILED, filed as C09.51 / T-CHK-48

`rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'` prints 77 lines (exit 0). Of these, 23 are `catch` clauses (`rg -n '\} catch( \(|\s*\{)' packages/front/src -g '!tsapi*'`). The other 54 are comments, `catchBinding`/`catchClause` fields of the TSIR and AST, the Effect rows `catch`/`catchTag`, and diagnostic text. Since T-CHK-01, `tsapi.ts` wraps every native read in `contain`, so a native panic is a typed miss and never a throw. Where an answer is required, `certain` turns the miss into `CheckerPanicError`, which `InfiniteLiteralTypeError` extends. So no `catch` outside `tsapi.ts` can receive a native panic. Each clause was read:

| Site | Body | Catches | Purpose | Verdict |
|---|---|---|---|---|
| `types.ts:2209` `collectTypeDecls` | the declaration collection | `CheckerPanicError` with a culprit; rethrows others | sets the declaration aside, rolls back, retries, refuses it `TSL-E218`/`E241` (T-CHK-13, T-CHK-35) | policy on a typed panic: ok |
| `trust.ts:115` `scanAnyTypedValues` | `certain(adapter.typeAt)` | `CheckerPanicError`; rethrows others | records an unknown node (T-CHK-41) | ok |
| `lower/module.ts:727` `contained` | the lowering of one declaration | everything | the per-declaration failure boundary: rolls back and refuses `TSL-E218`, or `TSL-E241` naming the error, so a defect is reported, not hidden (T-CHK-13, T-CHK-37) | ok (designed boundary) |
| `lower/module.ts:853` `olderCauseOrNonFinite` | a trial lowering | `InfiniteLiteralTypeError`; rethrows others | keeps the older refusal cause (T-CHK-39) | ok |
| `lower/module-init.ts:348, 910, 929, 982` | unit scan, module units, `readsState`, `symbolAt` of an import | `CheckerPanicError`; rethrows others | widest sound reading: `writes`/`universal`/holds state/relevant (T-CHK-13) | ok |
| `literal-range.ts:101` | the search for a non-finite literal | `CheckerPanicError`; rethrows others | no literal found (T-CHK-39) | ok |
| `adapters/effect.ts:226` `serviceTable` | one port's read | `CheckerPanicError`; rethrows others | keeps the panic against that declaration (T-CHK-13) | ok |
| `specs.ts:389, 594` | `readFileSync` of a module | everything | an unreadable source has no annotations (I/O) | ok (no checker) |
| `specs.ts:756` | the spec wrapper's check | everything | each annotation fails `TSL-E262` naming the error, so nothing is hidden | ok (reported) |
| `specs.ts:883, 948, 972, 990, 1019` | `readlinkSync`, the spec directory body, `kill(pid, 0)`, `readdirSync`, the stale-dir sweep | everything / rethrown later (948) / `EPERM` | process and filesystem housekeeping | ok (no checker) |
| `origin.ts:107` | `JSON.parse(readFileSync(package.json))` | everything | no package metadata (I/O) | ok (no checker) |
| **`mono.ts:448`** `planMonomorphizationSafe` | `planMonomorphization` (25 `certain` reads in `mono.ts`) | **everything** | "any native checker failure degrades to an empty plan" | **❌ swallows a defect** |
| **`mono.ts:504`** the planner's call walk | `certain(symbolAt)`, `canonicalSymbol`, `resolveTuple` | **everything** | "The native checker panicked on this call: skip the call site" | **❌ swallows a defect** |
| **`lower/module.ts:252`** the planner's `mapArg` | `mapType` (74 `certain` reads in `types.ts`) | **everything** | "Exotic actual types can panic the native checker" → `null` | **❌ swallows a defect** |
| **`lower/module.ts:1031`** `mapBinding` | `mapType` | **everything** | `null` | **❌ swallows a defect** |

The last four are containment around checker reads. Their comments describe a native panic that can no longer arrive. What they catch today is the typed `CheckerPanicError`, which is legitimate, together with every other error. Each fallback is sound: a generic stays uninstantiated and refuses, or a binding is not inferable. So no claim is wrong, but a `TypeError` of the planner or the type mapper is silently read as a checker panic. T-CHK-13 ruled this out for the catchers it owned ("a catch-all that also swallows a lowering bug is not acceptable"), and T-CHK-41 (C09.44) closed the same class in `trust.ts`. Filed under PROTOCOL §6.5 as **C09.51**, closed by **T-CHK-48** (plan commit `7c77ba89`, `normal`, S). `depends_on` of T-CHK-EXIT gained T-CHK-48.

### 1.7 Performance

The gate of record is T-CHK-07's, quoted from its handoff. Medians are of three runs of `node scripts/bench-front.mjs --qadi` on the same machine:

| Measurement | fixtures.totalMs before → after (ratio) | qadi.totalMs before → after (ratio) | qadi.msPerKloc before → after |
|---|---|---|---|
| T-CHK-07 implementer (baseline re-measured at claim commit `6144c4da`, load 4-11) | 8891 → 7904 (**0.89**) | 10311 → 8576 (**0.83**) | 886 → 737 |
| T-CHK-07 reviewer (interleaved main/branch, load 4-8) | 8165 → 8058 (**0.99**) | 8680 → 9223 (**1.06**) | — |

Both ratios are ≤ 1.10 in both measurements. The T-CHK-01 baseline (23448 / 36615 ms, 3148 ms/kloc at the claim point `0c00838b`) was taken on a loaded machine. T-CHK-07 and its reviewer replaced it with a same-machine baseline, and the reviewer judged the true ratio to be about 1.00 to 1.06.

For information only, there was a re-run on the current tree (code identical to `main` `7c77ba89`, qadi at `a3ac039a`) at load 28 to 53: fixtures 20856 / 22473 / 24884 (median 22473), qadi 56301 / 32405 / 44630 (median 44630), msPerKloc 3041 / 1750 / 2411 (median 2411). At that load the spread within one series is 1.7×, so these numbers are not a ratio. `.reports/tsl/bench/front.json` was restored and is not in the diff. Later CHK tasks made the front faster where they touched cost (T-CHK-45: lowering linear in the declarations, `containFailure`'s checkpoint now a journal).

### 1.8 Front test suite

```text
$ pnpm vitest run packages/front/test
 Test Files  95 passed (95)      Tests  7073 passed (7073)      Duration 312 s      exit=0
```

### 1.9 Glossary

```text
$ rg -n "^\| \*\*(Branded handle|Checker adapter|Detached type mapping|Hygiene ratchet)\*\*" .plan/GLOSSARY.md
12: Branded handle · 17: Checker adapter · 22: Detached type mapping · 35: Hygiene ratchet          (4 matches, alphabetical)
```

### 1.10 Plan

```text
$ node .tasks/tracker.mjs            (on main, read-only)      tracker: 252 tasks, 261 findings, 12 decisions valid   exit=0
$ node scripts/check-plan.mjs        (branch)                  check-plan: 550 tasks valid (2 warning(s): trackers stale by design on a branch)   exit=0
$ node scripts/check-plan.mjs --check-trackers   (on main)     check-plan: 550 tasks valid   exit=0
```

### 1.11 Other D-09 items (owned by SRC, re-run here)

- `grep -rn '"num", "bigint", "str", "bool"' packages/*/src` prints `tsir/src/decls.ts:78` (`PRIMITIVE_KINDS`) and `tsir/src/schema.ts:89`. The second is the schema's kind list, not a set; T-SRC-EXIT 1.1 judged it so.
- `rg -n -e '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` finds definitions only in `tsir/src/decls.ts`.
- The value-sources items are measured in `.tasks/reports/SRC-exit.md`.
- Goldens and corpus on this tree: `gen-tsir-goldens --check` → 51 goldens byte-identical; `gen-corpus-lean --check` → 138 corpus files byte-identical.

## 2. Tasks

Merge commit = the `<id>: regenerate both trackers (done)` commit on `main`, or the squash commit for T-CHK-09 and T-CHK-10.

| Task | Merge | Outcome |
|---|---|---|
| T-CHK-01 | `ba3e6d9f` | The checker adapter: branded handles, the named-query surface, small users migrated, the hygiene ratchet |
| T-CHK-02 | `86d45f84` | Detached type mapping owned by `types.ts`; `withScratch` deleted |
| T-CHK-03 | `369fa1bf` | The type mapper through the adapter, flags decoded by enum (tuples still refused, by reason) |
| T-CHK-04 | `b1d7dac6` | Lowering and call-flows through the adapter; call-flows tested at its own interface |
| T-CHK-05 | `f1ddc7b8` | The Effect library adapter and mono through the checker adapter |
| T-CHK-06 | `96111538` | Fixed tuples admitted; optional, rest and variadic members refused by kind; every tuple position modelled or refused (fulfils T-P0-67) |
| T-CHK-07 | `7c48cac1` | The seam closed: checker types unexported, ratchet deleted, hygiene self-test, bench within 10 % |
| T-CHK-08 | `25b35e70` | Externals record their checker-resolved parameter types |
| T-CHK-09 | `6a3b0d6c` | `using` / `await using` in a function body refused (`TSL-E245`) |
| T-CHK-10 | `233ae44b` | `for…of` head binding kind decoded: `var` is `TSL-E231`, a mutated `let` head modelled |
| T-CHK-11 | `fa0e3bb2` | Anonymous record identity keyed by the full structural type |
| T-CHK-12 | `64e2ee1a` | A project file outside the repository root is a located loader refusal, not an internal error |
| T-CHK-13 | `cb6aa7e4` | Panic-sweep hardening: survivors named, a contained panic refuses one declaration, exhaustive run gated |
| T-CHK-14 | `0ed4526f` | A type parameter's default read through the adapter: defaulted generics monomorphized |
| T-CHK-15 | `b3009251` | Hygiene seam hardened: planted-case gaps and the pre-existing evasions closed; self-test reads the real rule list |
| T-CHK-16 | `e973f03a` | The front and the flow walk never crash on a large or deeply shaped module |
| T-CHK-17 | `b8dad4eb` | Recorded external parameters pinned on fixed-then-rest, tuple rest, `this`, destructured, default |
| T-CHK-18 | `d4d84d42` | External rest parameters recorded exactly (empty tuple, union of tuples, variadic generic) |
| T-CHK-19 | `61dd9c9e` | External rest parameters exact or refused by kind (intersection, readonly, branded) |
| T-CHK-20 | `e8dee011` | An empty tuple type or literal never loses the program |
| T-CHK-21 | `f3ded1f9` | Array-typed rest parameters: function, call sites and DRT call agree |
| T-CHK-22 | `3d0ab5f2` | A default-only `switch` emits well-formed Lean |
| T-CHK-23 | `53d7fe11` | The trust scan's unknown-node behaviour pinned |
| T-CHK-24 | `ec33063c` | A function type with a rest parameter refused by kind in the mapper |
| T-CHK-25 | `3eed0e7f` | Real rest-parameter support (TSIR rest flag, packing, DRT spreading, Lean emission) |
| T-CHK-26 | `fae3ae13` | A refused non-string enum refuses by kind, even when declared in the project |
| T-CHK-27 | `318e5063` | The translate tuples test no longer pins `TSL-E217` for a rest-signature call |
| T-CHK-28 | `1fb62405` | Spec 011 names the services record `Services<Keys>-<12 hex>` |
| T-CHK-29 | `bab85aad` | A type with a call or construct signature refused by kind, never an empty record |
| T-CHK-30 | `1dba96bf` | An overload set refused by kind in the mapper |
| T-CHK-31 | `fcd33bfd` | A `switch` evaluates its scrutinee once |
| T-CHK-32 | `37801d13` | A middle `default` that falls through refused `TSL-E235` |
| T-CHK-33 | `f71f2b90` | `case -1:` accepted as the label -1 |
| T-CHK-34 | `7029a0f5` | A clause that cannot complete is not a fall-through |
| T-CHK-35 | `eb959cf7` | A numeric literal past the double range lowered or refused by name (`TSL-E241`/`E218`) |
| T-CHK-36 | `4502498c` | A `try` left only by a loop jump elaborates |
| T-CHK-37 | `afd61287` | A refused or panicked declarator never takes its siblings with it |
| T-CHK-38 | `617b450b` | A service port typed by an infinite literal refused `TSL-E218` by name |
| T-CHK-39 | `6144a499` | `TSL-E218` exact, ordered after older causes, worded right |
| T-CHK-40 | `bf54bee2` | The relation walk's contained reads pinned by the panic sweep |
| T-CHK-41 | `0ef2456f` | `scanAnyTypedValues` catches the contained panic, not every error |
| T-CHK-42 | `0262c31a` | A direct call of a function-typed record field refused `TSL-E213` |
| T-CHK-43 | `c492c045` | Mono inference agrees with TypeScript (union argument, `T \| undefined`, inferred literal) |
| T-CHK-45 | `93980aea` | Lowering linear in the declarations of a module (checkpoint journal) |
| T-CHK-46 | `977750da` | An overloaded function declaration yields one row; `verify` no longer dies |
| T-CHK-47 | `22232da6` | The 64 census survivors get a fixture or a proof |
| T-CHK-48 | — (`todo`) | Filed by this exit (C09.51): the four catch-alls catch the contained panic only |

T-CHK-44 was withdrawn: C09.47 was closed by T-CHK-16's reviewer, and the id stays unused (PROTOCOL §2). No CHK task was dropped.

## 3. Deletion check

| Removed | Command | Result |
|---|---|---|
| raw checker calls outside the adapter | `rg -n -e 'checker\.[a-zA-Z]+\(' packages/front/src \| rg -v '^packages/front/src/tsapi'` | exit 1 |
| flag enums and masks outside the adapter | the two `rg` of 1.2 | exit 1, exit 1 |
| `withScratch`, `scratchMap` (T-CHK-02) | `rg -n 'withScratch\|scratchMap' packages/front/src` | exit 1 |
| the hygiene ratchet allowlist (T-CHK-07) | `grep -n -i 'ratchet\|allowlist' scripts/check-front-hygiene.mjs` | exit 1 |
| T-CHK-03's interim tuple message | `rg -n 'admitted by T-CHK-06\|naming T-CHK-06' packages/` | exit 1 |
| the old types.ts helpers (T-CHK-03) | `rg -n '\b(hasFlag\|typeHandle\|LiteralHandle\|OBJECT_FLAG_MAPPED\|rawChecker)\b' packages/front/src` | exit 1 |
| exported raw checker types (T-CHK-07) | the planted-import typecheck cases of `front-hygiene.test.ts` (1.1) | do not compile |


## 4. Test replacement

Checked for every task: the "New at the interface" files named in the task file exist on `main`, and `git log main --name-status --grep="^<id>:" -- '*.test.ts'` shows what each task's commits did to test files. The script is in the implementer's scratchpad. Every named file exists. No task's commits deleted a test file (no `D` status anywhere), so every replacement was case-level, as the task files say.

- The interface tests this exit must find: `packages/front/test/tsapi.test.ts` (T-CHK-01), `front-hygiene.test.ts` (T-CHK-01, extended by T-CHK-07 and T-CHK-15), `types-detached.test.ts` (T-CHK-02), `call-flows.test.ts` (T-CHK-04), `tuple-types.test.ts` (T-CHK-06), and `packages/translate/test/tuples.test.ts` (T-CHK-06). All six are present and pass (1.1, 1.4, 1.5, 1.8).
- The deletions this exit must find gone:
  - The ratchet cases of `front-hygiene.test.ts` (exempt pair, stale entry) are gone. No ratchet mechanism remains. The only mention is the case "no file is exempt from <rule>: it fires in the former ratchet file `lower/context.ts` too".
  - T-CHK-03's interim case "a fixed tuple is refused, naming T-CHK-06" in `types.test.ts` is gone. `types.test.ts:263` now maps a tuple, `:287` refuses optional and rest naming the kind and index, and `:294` maps a fixed tuple parameter.
- Per task, the test files added (A) or modified (M count):

| Task | Added | M |
|---|---|---|
| 01 | `tsapi.test.ts`, `front-hygiene.test.ts` | 6 |
| 02 | `types-detached.test.ts` | 9 |
| 03 | — (cases in `types.test.ts`) | 3 |
| 04 | `call-flows.test.ts`, `lower-panic.test.ts` | 4 |
| 05 | — (cases in `adapter-effect.test.ts`, `mono.test.ts`) | 3 |
| 06 | `tuple-types.test.ts`, `translate/test/tuples.test.ts` | 8 |
| 07 | — (planted-import cases in `front-hygiene.test.ts`) | 3 |
| 08 | `externals-params.test.ts` | 1 |
| 09 | `await-using-refusal.test.ts` | 0 |
| 10 | `for-of-head.test.ts`, `tests/differential/for-of-head.differential.test.ts` | 0 |
| 11 | front and translate `record-identity.test.ts`, `services-record-identity.test.ts` | 6 |
| 12 | front and cli `project-outside-root.test.ts` | 2 |
| 13 | `panic-survivors.test.ts` | 2 |
| 14 | front and translate `mono-defaults.test.ts` | 3 |
| 15 | — | 4 |
| 16 | `scale-sweep.test.ts`, `cli/test/scale-bound.test.ts`, `tsir/test/spread-calls.test.ts` | 6 |
| 17, 18, 19 | — (`externals-params.test.ts`) | 1 each |
| 20 | `empty-tuple.test.ts` | 0 |
| 21 | front and drt `rest-params.test.ts` | 4 |
| 22 | `switch-default-only.test.ts` | 1 |
| 23 | — | 2 |
| 24 | `rest-function-types.test.ts` | 5 |
| 25 | `translate/test/rest-params.test.ts`, `tsir/test/rest-migration.test.ts` | 14 |
| 26 | — | 2 |
| 27 | — | 2 |
| 28 | — (spec only) | 0 |
| 29 | `callable-object-types.test.ts` | 1 |
| 30 | `overloaded-function-types.test.ts` | 0 |
| 31 | `switch-scrutinee-once.test.ts` | 2 |
| 32 | `switch-default-fallthrough.test.ts` | 2 |
| 33 | `switch-negative-label.test.ts` | 2 |
| 34 | `switch-clause-exits.test.ts` | 2 |
| 35 | `numeric-literal-range.test.ts` | 0 |
| 36 | — | 2 |
| 37 | `sibling-declarators.test.ts` | 1 |
| 38 | `service-port-infinite-literal.test.ts` | 1 |
| 39 | — | 1 |
| 40 | — | 1 |
| 41 | — | 1 |
| 42 | `field-callee.test.ts` | 5 |
| 43 | `mono-inference.test.ts` | 3 |
| 45 | `type-map-checkpoint.test.ts` | 2 |
| 46 | `overloaded-declaration.test.ts` | 1 |
| 47 | — | 2 |

## 5. Tuple admission

- **The audit table** is T-CHK-06's handoff, "Instruction 4", 13 rows. Rows 1, 3, 4, 5, 8 (modelled) and 13 are in `packages/translate/test/fixtures/tuples/input.ts`, run in Node and `#guard`-checked in the real Lean compiler. Rows 2, 6, 7, 9, 10, 11 and 12 (refused) are in `refused.ts`, one assertion per function for the code and message.
- **The position sweep** has one host per path of `positions.ts`'s `fieldPositions`, 61 paths in all:
  - 55 paths hold a well-typed tuple probe: 41 emit and elaborate together in one Lean file, and 14 are refused with a located code (`TSL-E500` × 13, `TSL-E512` × 1);
  - 6 paths cannot hold a tuple (an index or a number position).
- **Mutations,** all recorded in T-CHK-06's handoff log:
  - implementer round 1: 26, all killed;
  - first reviewer: 30, 24 killed, the survivors turned into findings F1-F4;
  - implementer round 2: 12, all killed;
  - approving reviewer: 17, 14 killed, 3 argued survivors.
- **Evidence today:** the two test files pass (1.4), and the tuple-bearing goldens and corpus are byte-identical (1.11).
- **T-P0-67** is `done`, fulfilled by T-CHK-06 (paired claim `e55b876a`, merged together). The `.tasks/TRACKER.md` §4 ledger shows both `done`.

## 6. Performance

| | fixtures.totalMs | qadi.totalMs | qadi.msPerKloc |
|---|---|---|---|
| T-CHK-01 baseline (claim point `0c00838b`, loaded machine) | 23448 | 36615 | 3148 |
| T-CHK-07 same-machine baseline (`6144c4da`) | 8891 | 10311 | 886 |
| T-CHK-07 after (implementer) | 7904 (0.89) | 8576 (0.83) | 737 |
| T-CHK-07 reviewer, main → branch interleaved | 8165 → 8058 (0.99) | 8680 → 9223 (1.06) | — |

Both T-CHK-07 ratios are ≤ 1.10, so the D-09 performance gate holds. The informational re-run at load 28-53 is in 1.7.

## 7. ADR-EL-003 compliance

ADR-EL-003 (accepted at the P0 exit, CCR-EL-130) states that "all direct TypeScript imports and API-shape adaptation" live in `tsapi.ts`. CHK restores compliance with it and does not reopen it (D-01 §3). That statement is now true and enforced:
- The type system enforces it: `tsapi.ts` exports no raw `Checker`, `Type`, `Symbol` or `Signature`, and the planted-import cases do not compile. The handles are closed brands that a raw handle cannot be assigned to.
- `scripts/check-front-hygiene.mjs` (check-step 70, in `pnpm check`) enforces it with 18 rules, each with a planted case, over every non-test source under `packages/**`. That covers every syntax of naming the `typescript` package, checker calls, API views, flag enums and masks, bridges, module augmentation and the test seam.
- The counts of 1.2 and the single `typescript` naming file of 1.3 confirm it.
- Native panic containment lives once, in `tsapi.ts` `contain`. The residual of 1.6 is about catchers outside the adapter swallowing *defects*; it is not native containment outside the adapter. Once T-CHK-48 lands, every catcher of a checker failure outside `tsapi.ts` will catch the typed `CheckerPanicError` only.

## 8. Honest residuals

1. **C09.51 / T-CHK-48 (blocks the exit).** Four catch-alls swallow defects around checker reads (1.6). Sound, because every fallback refuses, but a defect is reported as a checker panic. When T-CHK-48 is done, re-run 1.6 and the full `pnpm check`, then move this task to `review`.
2. **`pnpm check` was not run on this branch.** The branch changes no code, test, script or configuration file: only this report, `.plan/GLOSSARY.md`, the task file, `spec/components/016-construct-coverage.md` and `spec/README.md`. The exit is blocked on T-CHK-48, which changes code, so the one full run required here is made on the final tree after it lands (PROTOCOL §14: one heavy command, full runs only where required). The cheap gates ran on this branch: `pnpm typecheck:packages`, hygiene, check-plan, the generators' `--check`, the spec checks, and `packages/front/test` in full.
3. **Tuple limits (amendment of 2026-10-05).** These were measured on this tree with throwaway probes (a 9-function fixture under `.tmp/`, run through `extractTypeValid` and `translate`, then removed):
   1. **Array methods on a tuple.** The amendment expected `filter`, `flatMap` and `reverse` over a tuple to fall to opaque externals that elaborate. That is no longer the behaviour:
      - `t.filter(p)` and `t.map(f)` are refused `TSL-E500` ("the library call `lib:es/ReadonlyArray#prototype.filter` on a tuple receiver has no emission (a tuple is a product, not a list: the array rows do not apply)");
      - `t.flatMap(f)` is refused `TSL-E500` ("the external call `x:es/ReadonlyArray#prototype.flatMap` on a tuple receiver has no emission"). Its opaque external is still declared in `External.lean`, but nothing calls it;
      - `t.reverse()` and `t.sort()` on a mutable tuple are refused `TSL-E313` by the front (a mutating built-in on a non-fresh receiver);
      - `toReversed` does not exist on the tuple type under the corpus `lib` (`TSL-E001`).

      So no tuple method elaborates to an unevaluable external. Each is a located refusal.
   2. **No tuple-to-tuple conversion, confirmed.** Each of these is refused `TSL-E512`:
      - `[num, ShapeC] → [num, Shape]`, at a declaration and at a parameter;
      - `[num, str] → [num, str | undefined]`;
      - `[num, num] → num[]`.

      Literal members (`readonly [1, "a"]` into `readonly [number, string]`) map to the same TSIR types and extract and emit unchanged.
   3. **Spec coverage.** EL-COMP-008 revision 1.34 (CCR-EL-206) already lists both refusals. EL-COMP-005 §6.1 defers the translator's tuple positions to EL-COMP-008, so it needs no sentence. EL-COMP-016 stated neither, so this task added them to its `TupleType` row (revision 1.9, CCR-EL-256, reserved at the claim).
4. **`as unknown as` views.** 284 syntax-node, process and TSIR-field views remain outside `tsapi.ts` (1.2). They are D-09 Rule 5's typed-AST re-exports, not handle views. The hygiene `api-view` rule fires on any that names a handle member.
5. **Bench numbers on a shared machine.** The gate of record is T-CHK-07's same-machine measurement. A quiet-machine re-measurement against the pre-CHK commit was not made here (load 28-53 during this task).
6. **The CHK README task graph** (mermaid) stops at T-CHK-17. The task table and the EXIT `depends_on` are complete, and `check-plan` validates the graph from the front matter. The diagram is informational and is not regenerated.

## 9. CCR

CCR-EL-256: EL-COMP-016 revision 1.9, the `TupleType` row states the tuple limits (`TSL-E500` for array methods and externals on a tuple receiver, `TSL-E313` for a mutating one, `TSL-E512` for a tuple widened member by member or into an array). `spec/README.md` revision 1.257.
