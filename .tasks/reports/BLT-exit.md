# BLT exit report

> **Task:** T-BLT-EXIT · **Measured:** 2026-12-17 on branch `tsl/T-BLT-EXIT-blt-exit` (base `main` `46ca4db8c`, the claim commit on top of `4a56e7fa7`; the code under `packages/`, `scripts/`, `lean/` and `fixtures/` is `main`'s) · **Author:** wf105-impl-T-BLT-EXIT
> **Verdict:** the D-03 exit gate holds. All 37 BLT tasks and `.plan` T-P2-59 are `done`, and C03.1 to C03.46 are `closed`. The deletion check finds the 26 tables only as the catalogue's own constants (in `packages/tsir/src/builtins/**`), `FACADE`, `EFFECT_ROWS` and SMT's `FormId`-keyed `ROUNDING`; outside the catalogue both `rg` commands print nothing. Step 83 enforces one id parser. The probe of D-03 gives the decided outcome for each case. Both compile-time completeness demonstrations fail as designed. Only T-BLT-06 changed TSIR goldens, and only by `form` plus the schema version. No BLT task changed the Lean corpus. Adding a built-in touched 8 files, against 12 files in 2 commits for T-P2-30. The census moved only by qadi source drift. One residue is recorded as an open item (§5.3): two redundant `"ReadonlyMap"` comparisons that T-P2-31 added after BLT closed. They are unreachable and change no behaviour.

Every command was run from the worktree `../tsl-T-BLT-EXIT` with `TMPDIR=$PWD/.tmp`, with exit codes not piped, at a 1-minute load of 6 to 10. The branch diff is this report, four glossary rows and the task file.

## 0. Every BLT task done

- `.tasks/TRACKER.md` on `main`: `| [BLT] | 0 | 1 | 0 | 0 | 0 | 0 | 37 | 0 | 38 | 99 % |`. T-BLT-01 to T-BLT-37 are `done`, and the one open task is this one. Every other `depends_on` of T-BLT-EXIT (T-P6-18, T-P2-53, T-P0-27, T-P0-45, T-P5-09, T-P0-78, T-P6-17, T-P6-07, T-P6-03a, T-P6-32, T-P0-77) is `done`. This was checked at claim time by reading each task file's `status:`, and no non-`done` id was printed.
- Findings: `grep -E '^\| C03\.' .tasks/TRACKER.md | grep -vc '| closed |$'` → `0` (46 rows, C03.1 to C03.46).
- `.plan` T-P2-59 is `status: done`. Its handoff entry `2026-10-06T01:10Z · impl-T-BLT-08 · claimed → review` reads "Fulfilled by T-BLT-08 … Merge with T-BLT-08". The pair merged in `26ea01ab9` ("T-BLT-08 + T-P2-59: merge-closed; status done; trackers regenerated").

## 1. Verification (D-03)

### 1.1 Tables: 26 → the catalogue + `FACADE` + `EFFECT_ROWS`

Where each of D-03's 26 inventory tables is on `main` today (the `rg` commands are in §2):

| # | Old table | Today |
|---|---|---|
| 1 | `registry/es.ts` `areaEntries` | file deleted (§2 cmd 3); the registry derives from the catalogue (T-BLT-03) |
| 2, 3, 4 | Effect `registry/effect.ts` rows, `adapters/effect.ts` `ROWS`, `DATA_FIRST` | one table, `EFFECT_ROWS` (`packages/front/src/registry/effect.ts:45`); `\bROWS\b` and `DATA_FIRST` have no match in `packages/front/src` |
| 5 | `LIB_CONSTS` | catalogue constants (`registerConstants`, `es/<area>.ts`); no match outside the catalogue |
| 6, 7 | `MUTATING_MEMBERS`, `FRESH_RESULTS` | catalogue-private constants `MUTATING_BY_OWNER`/`ALL_NAMES` and `FRESH_RESULTS` (`catalogue.ts:125,165,203`); `mutating-members.ts` deleted |
| 8 | `SLOT_DUPLICATING` | the row fact `writes.duplicatesSlots`, set only for a member that writes (`catalogue.ts`, `conservativeFacts`) |
| 9, 10, 11 | `LIVE_VIEW_*`, `NON_RETAINING_OWNERS`, `NON_RETAINING_OBJECT_STATICS` | catalogue-private constants of the same names (`catalogue.ts:179,180,237,238`) |
| 12, 13, 14 | `THROWING_READS`, `NEEDS_INITIAL`, `ELEMENT_TO_STRING` | catalogue-private constants (`catalogue.ts:185,197,198`), read only into `facts.throws` |
| 15 | `OWN_KEY_READERS` | `REFLECTS` → `facts.reflects` (`catalogue.ts:266`, T-BLT-05) |
| 16 | `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` | `CALLBACKS` → `facts.callbacks`, owner-aware (`catalogue.ts:304`) |
| 17 | `MEMBERSHIP` | `MEMBERSHIP_SAME_VALUE_ZERO`/`MEMBERSHIP_STRICT` → `facts.membership` (`catalogue.ts:257-258`) |
| 18 | `REFLECTED_OPERATIONS` (text-keyed) | `REFUSED_REALM_ROWS` → `facts.realm` (`catalogue.ts:286`, T-BLT-05); `reflectedOperationRefusal` deleted |
| 19 | `ELEMENT_CONTAINERS` | deleted by T-FLOW-11 (§2 cmd 5: no match) |
| 20 to 25 | `LIB_CALL_TABLE`, `SET_HAS_MODELS`, `INDEX_CALLBACK_ROWS`, `LIB_CALL_FACADE_NAMES`, `DEFAULT_SORT_ROWS`, `LIB_CONST_VALUES` | `FACADE` (`packages/translate/src/facade.ts:112`), complete by type over `FormId`; constants from the catalogue (T-BLT-07) |
| 26 | SMT `ROUNDING` | kept and re-keyed by `FormId` (`packages/smt/src/encode.ts:166`), as D-03 §8 decides ("`smt/src/encode.ts` keys `ROUNDING` by `FormId`"). It is a consumer of forms like `FACADE`, not an id table |

Result: the ES facts are in one catalogue (`@ts-lean/tsir/builtins`), and the Lean spelling of a form is in `FACADE`. The Effect adapter keeps its one row table, `EFFECT_ROWS`. The constants that keep their old names exist only inside `packages/tsir/src/builtins/catalogue.ts`, which is why the literal `rg` of §2 still matches there.

### 1.2 Id-parsing idioms: 12 → 1 (`builtinRef`), enforced by step 83

```text
$ node scripts/check-builtin-ids.mjs                                              exit=0
check-builtin-ids: ok (ids are parsed only by packages/tsir/src/builtins; every FormId is named by the specifications and no spec form is unknown)
$ ls scripts/check-steps | grep 83
83-builtin-ids.mjs
```

`packages/tsir/src/builtins/ref.ts` `builtinRef` is the only parser (`GRAMMAR`, line 31). Its siblings `constructorOriginName`, `constructorModelId`, `canonicalModelId` and `globalOriginName` are the only spellers. Step 83's rule (a) rejects any id literal, id-shaped regex or `#prototype`/`#constructor` test in `packages/*` source outside `packages/tsir/src/builtins/**`. Its self-test `tests/check-builtin-ids.test.ts` has 32 cases.

### 1.3 Owner-alias sites: 12 → 1 (`ref.ts`)

`ref.ts` `canonicalOwner` (lines 33-47) is the one place that maps a spelled owner to its canonical owner. It maps `Readonly(Array|Map|Set)` to the base owner with `readonlyView`, `*Constructor` to the base name, and `CallableFunction`/`NewableFunction` to `Function`. Every `BuiltinRef.owner` that `builtinRef` returns is canonical. The 12 sites D-03 listed are gone: tables 1, 6, 7, 9, 10, 12 and 20-22, the `Constructor$` strip, `params.ts:315`, `exact.ts`'s `includes("Object")` and `integrate.ts`'s regex.

Measured with `rg -n '"Readonly(Array|Set|Map)"|Constructor\$|ReadonlyArray#|ReadonlySet#|ReadonlyMap#' packages/*/src -g '!packages/tsir/src/builtins/ref.ts'`, three kinds of residue remain:

- **Inside the catalogue** (`packages/tsir/src/builtins/catalogue.ts`, `es/array.ts`, `es/collections.ts`): the seed data spells `ReadonlyArray`/`ReadonlySet`/`ReadonlyMap` rows and table keys on purpose. The rows are enumerated per spelled owner (`catalogueRows()`), so the lib test can catch an alias whose facts differ (D-03 "Open risks": "The lib test runs per **spelled** owner"). This is data inside the catalogue, not a second canonicaliser.
- **Type level** (`front/src/types/{structural,naming,map-type}.ts`, `front/src/lower/call-flows.ts:340,608,840`): these compare the checker's *type* reference name (`refName === "ReadonlyMap"`) to map a type to TSIR `array`/`map`/`set`. This is the type mapper's job, on the D-02/D-09 side of the boundary (the same class as the old `ELEMENT_CONTAINERS`). It is not a built-in id owner.
- **Two redundant built-in owner comparisons outside the catalogue:** `front/src/lower/receiver-mutation.ts:557` `(call.ref.owner !== "Map" && call.ref.owner !== "ReadonlyMap")` and `:657` `member === "Map#get" || member === "ReadonlyMap#get"`, where `member` is built from `call.ref.owner`. Both came from `.plan` T-P2-31 (`419d93e2d`, 2026-12-12, after BLT closed). Both read `call.ref.owner`, which `builtinRef` always canonicalises to `Map`, so the `ReadonlyMap` operands can never be true. The code behaves the same with them removed, but they are alias spellings outside `ref.ts`. See open item §5.3.

### 1.4 Pure refactors byte-identical

Which BLT commits changed a regenerated artifact (`git log --grep='^T-BLT-NN:' -- <artifact>`, for NN in 01 02 03 05 06 07 08):

```text
fixtures/golden/tsir                       only c05576f09 T-BLT-06 (tsir/0.3, libCall.form)
lean/TsLeanCorpus, lean/TsLeanCorpus.lean  none
```

The T-BLT-06 golden diff, classified line by line (`git show c05576f09 -- fixtures/golden/tsir`, `form` values and hashes normalised):

```text
     66 +"form": <F>,
      1 +"schemaVersion": "tsir/0.3",
      1 -"schemaVersion": "tsir/0.2",
17 files changed, 67 insertions(+), 1 deletion(-)
```

- TSIR goldens after T-BLT-02 and T-BLT-03 are byte-identical: neither changed a golden. The handoffs agree: T-BLT-02 `gen-tsir-goldens --check` exit 0, 48 byte-identical; T-BLT-03 exit 0, 48 byte-identical ("no fixture calls `new Map(x)`/`new Set(s)` with a non-array: the step-7 delta set is empty", so the listed constructor refusals change no golden).
- The Lean corpus after T-BLT-07 (the `FACADE` switch) is byte-identical. No BLT commit touched it, and T-BLT-07's handoff records `gen-corpus-lean --check` exit 0, 129 byte-identical.
- The only golden diffs at T-BLT-06 are `form`, plus the schema version that the `tsir/0.3` bump requires.
- On `main` today:

```text
$ node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check           exit=0
gen-tsir-goldens --check: 53 goldens byte-identical
$ node --experimental-strip-types scripts/gen-corpus-lean.mjs --check            exit=0
gen-corpus-lean --check: 156 corpus files byte-identical
```

### 1.5 D-03's probe, re-run

Scratch project `.tmp/bltprobe/` (gitignored; strict `tsconfig`, `lib: ES2022`), `src/probe.ts`:

```ts
export interface P { readonly a: number }
export function hasOwnX(p: P): boolean { return Object.hasOwn(p, "x") }
export function reflectHasX(p: P): boolean { return Reflect.has(p, "x") }
export function keysOf(p: P): number { return Object.keys(p).length }
export function copyMap(m: Map<string, number>): number { return new Map<string, number>(m).size }
export function copySet(s: Set<number>): number { return new Set<number>(s).size }
export function setOfString(): number { return new Set<string>("ab").size }
export function sliceIt(s: string): string { return s.slice(1) }
export function mapThis(xs: readonly number[]): number[] { return xs.map((x) => x + 1, undefined) }
```

```text
$ pnpm -s ts-lean extract -p .tmp/bltprobe/tsconfig.json --out .tmp/bltprobe/tsir           exit=1 (refusals expected)
src/probe.ts:3:53: TSL-E310 … `Reflect.has` is refused (TSL-E310): the realm assumes no Proxies and no reflected mutation — the model cannot observe the indirection.
src/probe.ts:7:48: TSL-E205 Constructor call is outside the registry: new Set: a string argument (iterating a string, code units or code points, is not modelled: EL-COMP-012): `new Set` is modelled for no argument, an array, or a Set of the same element type
src/probe.ts:2:1: TSL-E305 A reflective operation on a value that is not exact: reflective operation on l:p, whose runtime key set is not provably the static type (spec 007 R-Exact)
src/probe.ts:4:1: TSL-E305 A reflective operation on a value that is not exact: … (spec 007 R-Exact)
extract: 9 declarations, 4 extracted, 4 refused, 4 error diagnostics
```

`src__probe.tsir.json`: forms `"Map.new:copy"`, `"Set.new:copy"` (models `lib:es/Map#constructor`, `lib:es/Set#constructor`). `module.externals`:

```text
[{"id":"x:es/String#prototype.slice", …},{"id":"x:es/ReadonlyArray#prototype.map", …}]
```

```text
$ pnpm -s ts-lean translate --tsir .tmp/bltprobe/tsir --out .tmp/bltprobe/lean --namespace BltProbe     exit=0
translate: 1 modules, 6 declarations translated, 0 refused by the translator, 4 refused by the front end (not in TSIR); 7 files written under .tmp/bltprobe/lean
  copyMap … return (TsLean.JsMap.copy m).size
  copySet … return (TsLean.JsSet.copy s).size
$ npx vitest run packages/translate/test/collection-constructors.test.ts packages/front/test/collection-constructors.test.ts   exit=0
 Test Files  2 passed (2)      Tests  32 passed (32)
```

The translate collection-constructors suite type-checks the emitted Lean with the real compiler and evaluates it against the values Node computes for the same fixture. Its cases are "type-checks with the real compiler and evaluates to the Node results (duplicate keys, -0 and NaN keys included)" and the contradicting-guard control.

| D-03 expected | Measured |
|---|---|
| `Object.hasOwn(p,"x")`, non-exact `p` → TSL-E305 | TSL-E305 (`probe.ts:2`) ✔ |
| `Reflect.has(p,"x")` → TSL-E310 | TSL-E310 (`probe.ts:3:53`) ✔ |
| `new Map(m)` / `new Set(s)` → translated, agree with Node | `Map.new:copy` / `Set.new:copy` → `JsMap.copy` / `JsSet.copy`; e2e Node agreement green ✔ |
| `new Set("ab")` → TSL-E205 | TSL-E205 (`probe.ts:7:48`) ✔ |
| `x:es/String#prototype.slice` and the `thisArg` map in `module.externals` | both listed ✔ (T-BUG-06) |

A note on the probe: `xs.map(f, undefined)` with `f` a *parameter* is refused by TSL-E309 (R-External: the external calls a function the model cannot see). That is a separate, correct refusal. The `thisArg` case was therefore measured with a local lambda, as above.

### 1.6 Compile-time completeness (temporary edits, reverted with `git checkout --`; `git status --short` empty afterwards)

(a) Remove one `FACADE` entry (`"Array.some:idx"`, `packages/translate/src/facade.ts`):

```text
$ pnpm -s typecheck:packages                                                       exit=1, 1 error
packages/translate/src/facade.ts(112,14): error TS2741: Property '"Array.some:idx"' is missing in type '{ "Array.map": FacadeRow; … 58 more …; "globalThis.Boolean": FacadeRow; }' but required in type …
```

(b) Add a lib member to a catalogued owner. The lib files belong to the pinned `typescript` package, which pnpm links from its shared store, so editing them in place would change every worktree on the machine. The same effect was simulated at the reader: one line in `packages/front/test/support/lib-members.ts` `readLib()`, `members.get("Array")?.add("bltExitProbe")`, which is what a TypeScript upgrade that adds `Array.prototype.bltExitProbe` produces.

```text
$ npx vitest run packages/front/test/builtins-lib.test.ts       (baseline)          exit=0, 36 passed
$ npx vitest run packages/front/test/builtins-lib.test.ts       (with the member)   exit=1, 3 failed | 33 passed
 × has a catalogue row for every member, and none falls through to the conservative fallback
     + "Array#prototype.bltExitProbe -> lib:es/Array#prototype.bltExitProbe"
 × classifies EVERY lib member of every table owner as a writer or as read-only, exactly one, and agrees with the catalogue
     + "Array#bltExitProbe: neither a pinned writer nor read-only"
 × decides every member as a throw site, a non-throwing read, or a retaining member (a throw site anyway)
     + "Array#prototype.bltExitProbe (neither pinned throwing nor non-throwing, and not retaining)"
```

### 1.7 The cost of adding a built-in

T-BLT-09's dry run (scratch branch `scratch/T-BLT-09-dryrun-findIndex`, never merged; numbers from its implementer's handoff entry) added `Array#prototype.findIndex` as the modelled form `Array.findIndex`. It took **8 files, 25 insertions, 1 deletion**:

- `packages/tsir/src/builtins/es/array.ts` (catalogue row)
- `packages/tsir/src/builtins/forms.ts` (`FORM_IDS` entry + `CallForm`)
- `packages/translate/src/facade.ts` (`FACADE` row)
- `lean/TsLean/Array.lean` (`findIndexM`)
- `scripts/grids/array.mjs` (grid row) + the generated `lean/TsLean/Tests/GridArray.lean`
- `spec/components/014-jsarray-semantics.md` (step 83 gate (b): the FormId must be named)
- `packages/tsir/test/builtins-flow-facts.test.ts` (one expected row)

The compiler asked for nothing else, because `FACADE` is complete by type.

T-P2-30 added index-passing callbacks before BLT, in two commits:

```text
$ git show --stat ff09f81b3   7 files changed, 363 insertions(+), 5 deletions(-)
  packages/front/src/lower/expr.ts, packages/front/src/registry/es.ts, packages/translate/src/expr.ts, + 4 test/fixture files
$ git show --stat 20d725760   5 files changed, 1010 insertions(+), 3 deletions(-)
  lean/TsLean/Array.lean, lean/TsLean/Tests/Array.lean, lean/TsLean/Tests/GridArray.lean, scripts/grids/array.mjs, task file
```

Source places then: front lowering rules (`lower/expr.ts`), the front registry (`registry/es.ts`) and the translator table plus emission branches (`translate/src/expr.ts`), across two packages, plus the Lean facade and grid. Source places now: one catalogue data file, `forms.ts`, `FACADE`, the Lean facade and the grid, and the type checker lists the translator side.

## 2. Deletion check

Run from this worktree, whose code is `main`'s.

```text
$ rg -n "mutating-members|MUTATING_MEMBERS|FRESH_RESULTS|SLOT_DUPLICATING|LIVE_VIEW_OWNERS|LIVE_VIEW_MEMBERS|NON_RETAINING_OWNERS|NON_RETAINING_OBJECT_STATICS|THROWING_READS|NEEDS_INITIAL|ELEMENT_TO_STRING|ELEMENT_CALLBACKS|FOLD_CALLBACKS|MEMBERSHIP|OWN_KEY_READERS|REFLECTED_OPERATIONS|reflectedOperationRefusal|parseBuiltinMember|externalRetainsArgs|returnsFreshContainer" packages
```

This prints 38 lines, **all under `packages/tsir/src/builtins/`**:

- `catalogue.ts`: the catalogue-private constants of §1.1 rows 6 to 17, and doc comments that cite the old table each one replaces;
- `es/{number,collections,object,array,string,members,iterators}.ts`: comments of the form "the old `THROWING_READS` lists …".

No match is a deleted module, an import of one, or a table outside the catalogue. The same command restricted to everything outside the catalogue:

```text
$ rg -n "<same pattern>" packages -g '!packages/tsir/src/builtins/**'              exit=1 (no match), prints nothing
```

```text
$ rg -n "unmodelledCallShape|callbackShapeRejection|typedShapeRejection|LIB_CALL_TABLE|SET_HAS_MODELS|INDEX_CALLBACK_ROWS|LIB_CALL_MODELS|LIB_CALL_FACADE_NAMES|DEFAULT_SORT_ROWS|LIB_CONST_VALUES|LIB_CONSTS|libRow\b|DATA_FIRST|rowLabel" packages
packages/tsir/src/builtins/forms.ts:227:      const shapeIssue = callbackShapeRejection(member, cmp, 2, 0, undefined)
packages/tsir/src/builtins/forms.ts:265:function callbackShapeRejection(member: string, callback: TsirType | undefined, expected: number, arg: number, facts: CallShapeFacts | undefined): string | undefined {
$ rg -n "<same pattern>" packages -g '!packages/tsir/src/builtins/**'              exit=1 (no match), prints nothing
```

The two matches are the form selector's private callback-arity helper in the catalogue (`forms.ts`, the "call-shape rules" that D-03 §1 moves into the catalogue). `front/src/lower/expr.ts`'s `unmodelledCallShape`/`callbackShapeRejection`/`typedShapeRejection` are gone.

```text
$ test ! -e packages/front/src/registry/es.ts && test ! -e packages/front/src/mutating-members.ts && test ! -e packages/translate/test/libcall-rows.test.ts && test ! -e packages/front/test/builtins-parity.test.ts
exit=0
$ node scripts/check-builtin-ids.mjs
check-builtin-ids: ok (ids are parsed only by packages/tsir/src/builtins; every FormId is named by the specifications and no spec form is unknown)
exit=0
$ rg -n "ELEMENT_CONTAINERS" packages
exit=1 (no match), prints nothing: T-FLOW-11 (done) deleted it; no FLOW open item
```

**Reading of step 2's "prints nothing".** Read literally, the first two commands print lines. The Goal says what they prove: the tables "are down to the catalogue, `FACADE` and the adapter's row table". Every printed line is in the catalogue, and the restricted form, which covers everything outside it, prints nothing. The literal output is recorded above so the reviewer can judge it.

## 3. Test replacement

**New interface tests** (all present; `it`/`test` counts by `grep -cE '^\s*(it|test)(\.each)?\('`):

| File | Cases | Added by |
|---|---|---|
| `packages/tsir/test/builtins-ref.test.ts` | 8 | T-BLT-01 `5aec1b716` |
| `packages/tsir/test/builtins-catalogue.test.ts` | 18 | T-BLT-01 `5aec1b716` |
| `packages/tsir/test/builtins-forms.test.ts` | 27 | T-BLT-01 `5aec1b716` |
| `packages/tsir/test/form-migration.test.ts` | 25 | T-BLT-06 `c05576f09` |
| `packages/front/test/builtins-lib.test.ts` | 36 | T-BLT-04 `36b201722` |
| `packages/front/test/library-callback-facts.test.ts` | 6 | T-BLT-02 `f71fec6a9` |
| `packages/front/test/collection-constructors.test.ts` | 6 | T-BLT-08 `791d450ff` |
| `packages/translate/test/facade.test.ts` | 39 | T-BLT-07 `891e1d1ec` |
| `packages/translate/test/collection-constructors.test.ts` | 6 | T-BLT-08 `791d450ff` |
| `tests/check-builtin-ids.test.ts` | 32 | T-BLT-09 `636f4b881` |

**Deleted** (`git log --diff-filter=D`):

- `packages/front/test/mutating-members.test.ts`: T-BLT-02 `f71fec6a9`. Its lib section had already moved to `builtins-lib.test.ts` and `test/support/lib-members.ts` (T-BLT-04).
- `packages/translate/test/libcall-rows.test.ts`: T-BLT-07 `891e1d1ec`.
- `packages/front/test/builtins-parity.test.ts`: T-BLT-09 `636f4b881`.
- The lib section of `ownership-params.test.ts`, `describe("throw classification vs the TypeScript lib (T-P0-41)")` with its "classifies every member of every non-retaining owner" case: removed by T-BLT-04 `36b201722`. The file keeps its analysis sections (T-P3-05, T-P0-38 to -43, T-SRC-04).

**Guards unchanged:**

- `packages/front/test/reflective-reads.test.ts` (T-BUG-05): one commit in its whole history (`git log -- <file> | wc -l` → 1), none from BLT.
- `packages/front/test/value-sources.test.ts` (D-09 "D-03 handoff"): T-BLT-02, the switch of the fact reader to rows, did not touch it. Its only BLT change is T-BLT-08 `791d450ff`, a one-line fixture-builder edit, `form: null` added to the hand-built `libCall` that `tsir/0.3` requires. No assertion changed.
- The e2e suites: no BLT task deleted or weakened one, and the reviewer's single full run (§9 step 5) re-runs them.

## 4. Census (TSL-C1, front end, qadi)

TSL-C1 comes from the committed `.reports/tsl/census/qadi.json` history. No qadi checkout was used: the numbers are the committed ones.

| Point | Commit | qadi | declared | extracted | type-only | refused | extraction rate |
|---|---|---|---|---|---|---|---|
| last census before T-BLT-01 (`5aec1b716`, 2026-10-01 13:15) | `34143427c` T-BUG-05/T-P3-12, 2026-10-01 11:28 | `dd4d2479` | 564 | 34 | 175 | 355 | 6.03 % |
| after T-BLT-08 (merge `26ea01ab9`) | `86c256b28` T-BLT-05 (`git show 26ea01ab9:… \| cmp` with it: identical) | `c75220e8` | 560 | 31 | 176 | 353 | 5.54 % |

Between the two points only one commit touched the census: `git log 34143427c..26ea01ab9 -- .reports/tsl/census/qadi.json` → `86c256b28` (T-BLT-05). Every delta comes from that commit's qadi pin move, `dd4d247` → `c75220e`, not from T-BLT-05's code:

| Module | Delta | Cause |
|---|---|---|
| `DecisionCache.ts` | extracted 1 → 0: new declaration `CACHE_OUTCOMES_BY_OUTCOME` refused TSL-E244 | qadi source drift (a new declaration) |
| `Evaluate.ts` | extracted 2 → 0: new `POLICY_TAGS_BY_TAG`, `EVALUATION_ERROR_TAGS_BY_TAG` refused TSL-E244 | qadi source drift |
| `Policy.ts` | declared 92 → 88: five `segmentBrand__lit(...)` rows (TSL-E213) gone, type-only +1 | qadi source drift |
| `SubjectSet.ts` | counts unchanged, `loc` changed | qadi source drift |

T-BLT-05's handoff records the attribution check: "a census of a clean detached worktree at the claim commit (same ../qadi c75220e) is `==` the branch's (parsed JSON equal), so this task moves the census by nothing". BLT's refusal changes (TSL-E305 for `Object.hasOwn`, TSL-E310 for `Reflect.*`, TSL-E205 for non-array constructor arguments) changed no qadi declaration. TSL-E305 and TSL-E310 do not appear in either ranking, and TSL-E205 stays at 3.

For reference, today's committed census (qadi pin `e0365e0d`, after P6 work) is 91/986 extracted, 9.23 %. TSL-C1's gates are P-phase KPI rows (KPI-GATES.md rows 8 and 6), not BLT's.

## 5. Open items

### 5.1 `libCallForm`: owned by T-RUN-05, which is done

```text
$ rg -n 'libCallForm' packages
packages/front/test/collection-constructor-refusals.test.ts:23:  const libCallForms = (name: string): unknown[] => {
packages/front/test/collection-constructor-refusals.test.ts:69:    expect(libCallForms("setFromNums")).toEqual(["Set.new:array"])
packages/front/test/collection-constructor-refusals.test.ts:84:      expect(libCallForms(name)).toEqual([form])
$ rg -nw 'libCallForm' packages                                                    exit=1 (no match)
```

T-RUN-05 is `done`. Its commit `30db4d7f5` ("… libCallForm deleted") removed the function from `packages/smt/src/encode.ts` and `packages/tsir/src/builtins/forms.ts`. The three remaining matches are a test helper whose name only starts with `libCallForm` (`libCallForms`, a local closure in a T-BLT-08-era test), not the function. With the word boundary there is no match.

### 5.2 `.plan` rows ported

`.plan` T-P2-26 (Number predicates), T-P2-53 (`toSorted`) and T-P0-45 (inspected `unknown` values) are all `done`. Their rows are in the catalogue and `FACADE`:

- T-P2-26: `"Number.isInteger"`, `"Number.isFinite"`, `"Number.isNaN"` (`forms.ts:54-56`, `facade.ts:219-221`)
- T-P2-53: `"Array.toSorted:default"`, `"Array.toSorted:cmp"` (`forms.ts:35-36`, `facade.ts:160-161`)
- T-P0-45: `Array.includes:unknown`, `Object.hasOwn:unknown`, `Object.keys:unknown`, `Object.values:unknown`, pinned by the catalogue golden `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json`

### 5.3 Redundant owner-alias comparisons outside `ref.ts`, added after BLT (not filed)

`packages/front/src/lower/receiver-mutation.ts:557` and `:657` (§1.3) compare a canonical `BuiltinRef.owner` with `"ReadonlyMap"`. `.plan` T-P2-31 added them (`419d93e2d`, 2026-12-12). They are unreachable, because `builtinRef` never returns `ReadonlyMap` as an owner, so no behaviour depends on them and no test can tell them apart. Step 83 does not cover them, since they are not id literals.

This task fixes nothing (Pitfalls), and the residue is dead code with no soundness effect. It is recorded here as input for T-TRK-EXIT's architecture re-review rather than filed as a BLT task: filing in BLT would add it to this exit's `depends_on`. If the re-review wants it closed, the change is two `&&`/`||` operands in one file, plus an optional step-83 rule (d) that rejects a `"Readonly(Array|Map|Set)"` comparison with a `.ref.owner`.

### 5.4 Not measured here

FLOW's, SRC's and CHK's own exit measurements are out of scope, and their reports are `FLOW-exit.md`, `SRC-exit.md` and `CHK-exit.md`. Mutation attestation: none of this task's evidence needs one. Any mutation-score evidence for the BLT packages is deferred under D-21 (the runner is stopped) and is not part of this report.

## 6. Glossary

Four rows were appended to `.plan/GLOSSARY.md` in alphabetical order:

- **Built-in catalogue** and **Call form (`FormId`)**, after **Branded handle**;
- **Canonical owner**, before **Canonical sentinel spelling**;
- **Facade row (`FACADE`)**, after **Facade (`TsLean.Spec`)**.
