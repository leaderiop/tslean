# BUG exit report

> **Task:** T-BUG-EXIT · **Measured:** 2026-10-04 on `main` at `36b6961b` (claim commit; all six BUG tasks `done`) · **Author:** claude-impl-bugexit
> **Verdict:** the exit gate holds. Every reproduction is fixed, every deletion check is empty, every regression test is present, both `fulfils` targets are `done`, and the four glossary terms are recorded. Two points are not "closed" in the tracker and are stated in section 6 (C03.9, C03.10).

**How the red side was measured.** `87316129` is the last commit before the epic (the base the task names). It is checked out at `../tsl-bug-exit-red`. The six BUG regression tests, their fixtures and `value.test.ts` + `value.golden.json` from `main` were copied onto it, because those tests do not exist there. The red run is one command over all seven test files. The green run is the same command on the BUG-EXIT worktree (current `main`).

```text
$ pnpm vitest run packages/cli/test/analyze-bigint.test.ts packages/cli/test/analyze-type-valid.test.ts packages/tsir/test/value.test.ts packages/translate/test/name-collision.test.ts packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts packages/front/test/externals-register.test.ts
at 87316129 (tests copied in):  exit 1, Test Files 7 failed (7), Tests 22 failed | 22 passed (44)
on main (BUG-EXIT worktree):    exit 0, Test Files 7 passed (7), Tests 44 passed (44)
```

Caveat on the red side: at `87316129` some of the 22 failures in `name-collision.test.ts` (cases 3-6 pass on the unfixed code per T-BUG-04's own red run) fail because the test uses APIs that landed after `87316129`, not only because of B4. The per-bug red quoted below therefore prefers each task's own recorded red run where it exists, and the CLI/node reproductions run at `87316129`.

## 1. Reproductions

### B1 (`runTs` crashes on a bigint post-state) · T-BUG-01

Red, at `87316129` (re-run here):

```text
$ node --experimental-strip-types packages/cli/src/main.ts analyze --project $PWD/packages/cli/test/fixtures/analyze-bigint/tsconfig.json --out /tmp/red-b1.json
Error: tsl-value: value of type bigint is outside the model      (uncaught; stack through Worker.emit)
exit=1, no report written
```

Matches T-BUG-01's recorded red (`analyze-bigint.test.ts` 1 failed, same message). Green, on `main`:

```text
$ pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-bigint/tsconfig.json --out /tmp/b1.json
analyze: 1 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 0 unknown (510 ms)
  src/m.ts f  REFUTED [spec]  input {x: 3, u: 0n (unconstrained)}  returned 0, expected 4
  src/m.ts f  REFUTED [no-fail]  input {x: NaN, u: 0n (unconstrained)}  returned NaN
exit=0
$ jq -c '.functions[] | select(.fn=="f" and .query=="spec") | {verdict, defaulted}' /tmp/b1.json
{"verdict":"REFUTED","defaulted":["u"]}
```

### B2 and C07.9 (`analyze` skips type-valid extraction; regex project root) · T-BUG-02

Red, at `87316129` (re-run here; ill-typed fixture):

```text
$ node --experimental-strip-types packages/cli/src/main.ts analyze --project $PWD/packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out /tmp/red-analyze-ill-typed.json
analyze: 2 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 1 unknown
analyze: report written to /tmp/red-analyze-ill-typed.json
exit=0     (an ill-typed project is analysed and a report is written)
```

T-BUG-02's recorded red for C07.9: `ts-lean internal error: TypeScript did not open project …/analyze-tsconfig-name/tsconfig.src.json/packages/cli/test/fixtures/analyze-tsconfig-name/tsconfig.src.json`. Green, on `main`:

```text
$ pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out /tmp/b2.json
index.ts:2:31: TSL-E001 Ill-typed file: TS2322: Type 'number' is not assignable to type 'string'.
analyze: project refused: 1 error diagnostic(s); no report written
exit=2          (/tmp/b2.json does not exist)
```

C07.9 green: the `tsconfig.src.json` case of `analyze-type-valid.test.ts` ("analyzes a project whose tsconfig is not named tsconfig.json, deriving the root from its directory") passes in the 44-test green run above. Red at `87316129`: the same case fails (`analyze-type-valid.test.ts`: 3 of its 4 cases failed there, the tsconfig-name, strict-project and ill-typed ones).

### B3 (`"NaN"`, `"+Inf"`, `"-Inf"` strings do not round-trip) · T-BUG-03

Round trip through `@ts-lean/tsir` (`toJson(encodeValue(s))`, `JSON.stringify`, `fromJson`, `decodeValue`), run from `packages/cli` so the workspace package resolves:

```text
at 87316129:
"NaN"  -> "NaN"                      -> null (the number NaN)       BROKEN
"+Inf" -> "+Inf"                     -> null (the number Infinity)  BROKEN
"-Inf" -> "-Inf"                     -> null (the number -Infinity) BROKEN
on main:
"NaN"  -> {"utf16":[78,97,78]}       -> "NaN"                       ROUND-TRIPS
"+Inf" -> {"utf16":[43,73,110,102]}  -> "+Inf"                      ROUND-TRIPS
"-Inf" -> {"utf16":[45,73,110,102]}  -> "-Inf"                      ROUND-TRIPS
exit=0 both
```

Also red at `87316129`: `value.test.ts` "round-trips strings spelled like the number sentinels (T-P4-12)" and "keeps the committed golden file current" fail; both pass on `main`. The Lean mirror: T-BUG-03's handoff records `lake build TsLean.Tests` → exit 0 with the six new encoder-arm `#guard`s; `~/.elan/bin/lake build` on this worktree → "Nothing to build" (up to date, all guards held).

### B4 (bare-name callee and use closures) · T-BUG-04

```text
$ pnpm vitest run packages/translate/test/name-collision.test.ts
on main: 1 file, 7 passed, exit 0
```

T-BUG-04's recorded red (unfixed code): case 1 (E507, same module) and the real-Lean case fail (`userK` refused, so `userK` unknown to Lean). Its deviation stands: case 2 (E507, two modules) passes on unfixed code, because `declUses` only matched names against the caller's own module, so the cross-module form could not collide; it stays as a pin. Cases 3-6 also pass on the unfixed code, as the task predicted. My red run at `87316129` failed all 7 (harness API drift, see the caveat above), so it adds no evidence beyond the task's own.

### C03.9 and C03.10 (reflective reads; TSL-E310 never fired) · T-BUG-05

```text
$ pnpm vitest run packages/front/test/reflective-reads.test.ts packages/front/test/ownership-realm.test.ts
on main: 2 files passed (both inside the 7-file green run), exit 0
at 87316129: reflective-reads 3 of 3 failed; ownership-realm 5 failed
  (refuses Object.hasOwn/hasOwnProperty/propertyIsEnumerable/Object.keys on a non-exact parameter;
   refuses Reflect.get/set/has/ownKeys, Object.defineProperty/setPrototypeOf and new Proxy with TSL-E310;
   refuses a getter interface and a valueOf interface with TSL-E310; and the origin-keyed shadow and Map.size cases)
```

### C03.12 (externals register omits registered opaque calls) · T-BUG-06

```text
$ pnpm vitest run packages/front/test/externals-register.test.ts
on main: 2 passed, exit 0
at 87316129: 1 failed ("lists every opaque call the lowering emitted, modelled or not by the registry"), 1 passed
```

This matches T-BUG-06's recorded red: case 1 fails on the old code, and the corpus-guard case passes there (no committed golden module calls a registered opaque shape), so it is kept as the invariant guard.

### C07.9

See B2 above (same test file).

## 2. Deletion check

All five are empty (`rg` exit 1 = no match), run on `main`:

```text
$ rg -n 'extractProgram' packages/cli/src/commands/analyze.ts
(no output)   exit=1
$ rg -n 'unambiguous\b|SENTINEL_SPELLINGS' packages/cli/src
(no output)   exit=1
$ rg -n 'function declUses' packages/translate/src
(no output)   exit=1
$ rg -n 'REFLECTED_OPERATIONS|reflectedOperationRefusal' packages/front
(no output)   exit=1
$ rg -n 'registry\.lookup\(origin\) === undefined' packages/front/src/lower/module.ts
(no output)   exit=1
```

## 3. Test replacement

| Test | Interface | Kept unchanged by |
|---|---|---|
| `packages/cli/test/analyze-bigint.test.ts` | `ts-lean analyze` CLI: exit 0, `f` REFUTED, `defaulted: ["u"]` | T-RUN-01 (`todo`) |
| `packages/cli/test/analyze-type-valid.test.ts` | `ts-lean analyze` CLI: type-valid extraction, exit 2 + TSL-E001/E002, root from the tsconfig directory | T-PIPE-04 (`todo`) |
| tsir golden `str_spelled_*` (`packages/tsir/test/value.golden.json`, run by `value.test.ts`; mirrored in `lean/TsLean/Tests/Value.lean`) | `toJson`/`fromJson` in `@ts-lean/tsir`; `toJsonWith` in Lean | T-VAL-02 (`claimed`) |
| `packages/translate/test/name-collision.test.ts` | `emitModule` / the translate entry (E507 closure, thrower ε, `partial_fixpoint`) | T-REF-01 (`todo`), T-OUT-01 (`todo`) |
| `packages/front/test/reflective-reads.test.ts`, `packages/front/test/ownership-realm.test.ts` | `extractProgram` diagnostics (TSL-E305, TSL-E310) | T-BLT-05 (`todo`) |
| `packages/front/test/externals-register.test.ts` | `module.externals` of the lowered TSIR | T-BLT-03 (`todo`) |

Waste tests the epic deleted: the `reflectedOperationRefusal(calleeText)` cases (text-keyed, in `ownership-realm.test.ts`), replaced by the origin-keyed `realmOperationRefusal` unit cases and the extraction-interface cases above. `analyze.test.ts` is unchanged apart from a 4-line comment (T-BUG-03). No other test was deleted by BUG. The `unambiguous`/`SENTINEL_SPELLINGS` workaround had no test of its own.

## 4. `fulfils` ledger

| `.plan` task | Paired BUG task | Status | Pointer |
|---|---|---|---|
| T-P4-12 | T-BUG-03 | `done` (owner claude-impl-bug03) | its handoff: "Delivered together with `.tasks/epics/BUG/tasks/T-BUG-03-canonical-sentinel-strings.md`" |
| T-P3-12 | T-BUG-05 | `done` (owner claude-impl-bug05) | its handoff: "Delivered together with `.tasks/epics/BUG/tasks/T-BUG-05-reflective-reads-and-realm-refusals.md`" |

`grep -E '^status: done$' .plan/phases/P4-drt/tasks/T-P4-12-*.md .plan/phases/P3-ownership/tasks/T-P3-12-*.md` → 2 matches.

## 5. Census (TSL-C1)

T-BUG-05's handoff recorded only the "after" number (34/564) and no same-commit "before". This report fills the gap by running `node --experimental-strip-types scripts/tsl-census.mjs` in two detached worktrees against the same `../qadi` checkout (`c75220e86f3a82ac7690e4817bfbd90908350827`):

| Commit | What it is | TSL-C1 |
|---|---|---|
| `f36dfcce` | main just before T-BUG-05's claim (T-BUG-03 merged) | 34/560 declarations extract (350 refused, 176 type-only/reexport) |
| `d1bd4ff1` | main right after T-BUG-05's merge | 34/560 declarations extract (350 refused, 176 type-only/reexport) |

The delta is zero. The refusal-code ranking is identical in both runs and contains neither TSL-E310 nor TSL-E305. So T-BUG-05 refused no qadi declaration that extracted before, and there is nothing to justify per declaration. (The 564 in T-BUG-05's handoff is the denominator from an older qadi checkout; 560 is the current checkout's.) The refusals T-BUG-05 added are sound by construction (ADR-EL-012 for reflective reads on non-exact values, spec 007 §10 for realm operations), and the escape hatch for a reflective read is `//@ exact`. `.reports/tsl/census/qadi.json` was regenerated only inside the scratch worktrees and is not part of this task's diff.

## 6. Residuals

| Item | Status | Owner |
|---|---|---|
| C04.1, the `drt` part (`unambiguousJson`, `compare.ts#retype`, the ambiguity guard) | `rg 'unambiguousJson' packages` is empty on `main`: T-VAL-01 is `done`. The tracker shows C04.1 `closed`. | T-VAL-01 (done) |
| One string kind and strict decoders for tsl-value/0 | open; the `str_spelled_*` goldens must survive it unchanged | T-VAL-02 (`claimed`) |
| Delete `runTs` (`packages/drt/src/tsrunner.ts`), unify with `ModuleWorker` | open; `analyze-bigint.test.ts` must stay unchanged | T-RUN-01 (`todo`) |
| C03.9 and C03.10 stay `open` in the tracker | the BUG fixes are in and tested, but T-BLT-05 also lists both findings: it re-expresses the reflective-read and realm facts as catalogue `reflects`/`realm` facts. The tracker will show `closed` after it. | T-BLT-05 (`todo`) |
| Externals register from the catalogue | open; `externals-register.test.ts` must stay unchanged | T-BLT-03 (`todo`) |
| `extractTypeValid` structurally the only extraction; `projectLayout` replaces the inlined `dirname` rule | open | T-PIPE-04 (`todo`) |
| Program reference graph keyed by declaration id | open; `name-collision.test.ts` must stay unchanged | T-REF-01, T-OUT-01 |
| `Object.getOwnPropertyDescriptor` / `getOwnPropertySymbols` rows in `REFLECTIVE_READERS` are not reachable as TSL-E305 today (TSL-E100 and TSL-E102 fire first); `structuredClone` has no origin id | recorded by T-BUG-05, no action in BUG | T-BLT-05 should revisit when it re-derives the facts |

B1, B2, B3, B4, C03.12 and C07.9 are `closed` in `.tasks/TRACKER.md`. C03.9 and C03.10 are `open` only on T-BLT-05, as above. This is a deviation from the task's acceptance wording ("show `closed`"): the task text assumed BUG alone closes them, but D-10 §3 gives the catalogue half to T-BLT-05. No new task is needed, because T-BLT-05 already owns the remainder.

## Glossary

Four rows appended to `.plan/GLOSSARY.md`, alphabetically, no existing row changed: Canonical sentinel spelling, Externals register, Realm-refused operation, Reflective read.
