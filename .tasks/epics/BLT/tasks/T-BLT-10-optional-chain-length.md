---
id: T-BLT-10
title: "Lower `.length` under an optional chain through the built-in length rows"
phase: BLT
lane: translate
status: done
owner: impl-T-BLT-10
claimed_at: 2026-10-04T20:04Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-OUT-01]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/fixtures/optional-length/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.13]
fulfils: []
relates: [T-BLT-07, T-CHK-10]
---

# T-BLT-10 — Lower `.length` under an optional chain through the built-in length rows

## Goal
`xs[0]?.length ?? 0` (with `xs: number[][]` or `string[]`) and the chain continuation `o?.a.length ?? 0` translate to Lean that elaborates and agrees with Node. The array and string `length` rows (`TsLean.Array.length`, `TsLean.JsString.length`, both returning `JsNum`) are used under `?.` exactly as they are on a plain receiver.

## Why
Found by the T-CHK-10 reviewer, unfiled. The failure is loud (a Lean build error, never a wrong value), hence priority `normal`. Verified on `main` @ 233ae44b with the `lean-probe` harness (`extractProgram` then `moduleText`, then `lean()`), fixture:

```ts
export function firstLen(xs: number[][]): number { return xs[0]?.length ?? 0 }
export function optLen(o: { readonly a: number[] } | undefined): number { return o?.a.length ?? 0 }
```

Extraction succeeds (`status: "extracted"`, no codes). The translator emits, for `firstLen`:

```lean
return (TsLean.Logic.nullish (_root_.Option.map (fun o => o.length) idx_1) (fun () => (TsLean.JsNum.int 0)))
```

and Lean rejects it:

```text
error: Type mismatch
  o.length
has type
  Nat
but is expected to have type
  JsNum
error: (kernel) declaration has metavariables '…Input.firstLen'
```

`o.length` is Lean's `List.length : Nat`; the built-in row returns `JsNum`. The sibling `string[]` case (`xs[0]?.length`) elaborates today, because `JsString.length` happens to be a structure-style projection that is already `JsNum`; do not rely on that (test it as a regression guard). The chain continuation `o?.a.length` fails differently:

```lean
return (TsLean.Logic.nullish (_root_.Option.map (fun o => o.a) o).length (fun () => (TsLean.JsNum.int 0)))
```
```text
error(lean.invalidField): Invalid field `length`: The environment does not contain `Option.length` …
  Option.map (fun o => ?m.7) o
```

Cause, in `packages/translate/src/expr.ts` (`case "field"`, about lines 685-704): the `expr.optionalChain` branch comes first and always emits the generic projection `(fun o => o.<name>)`, so the `length` rows (`expr.name === "length" && expr.obj.type.k === "array"` / `"str"|"lit"`) that follow are never reached under `?.`. A chain continuation (`o?.a.length`: a non-`?.` link whose receiver is an `option` that the checker accepted only because the chain short-circuits) reaches the plain-field path with an `Option` receiver and projects `length` off the `Option` itself.

## Findings addressed
- C03.13: both shapes fixed; the `length` rows are applied under `?.` and across chain continuations.

## Decision
- D-03 (the built-in rows are the one source of how a built-in lowers): `length` is a built-in member row; the optional-chain path must go through it instead of a generic projection. This task does not re-decide the catalogue; it fixes the one site that bypasses the rows today. T-BLT-07 later moves the whole `field` case behind `FACADE`; it keeps this task's tests.

## Read first
- `packages/translate/src/expr.ts`: `case "field"` (the `optionalChain` branch and the two `length` rows right after it), `isOptionFieldOf`, `projName`.
- `packages/front/src/lower/expr.ts:319-337`: how `optionalChain` is recorded on `field` nodes (only the `?.` link carries it).
- `lean/TsLean/Array.lean:35` (`Array.length : JsNum`), `lean/TsLean/String.lean:105` (`JsString.length : JsNum`).
- `packages/translate/test/loops.test.ts` and `test/support/lean-probe.ts`: the Node-vs-Lean differential pattern to copy.

## Deliverables
- `packages/translate/src/expr.ts`: in `case "field"`, when the (unwrapped) receiver type is `array` / `str` / `lit` and `name === "length"`, the optional-chain branch maps the built-in row over the option (`_root_.Option.map TsLean.Array.length o` / `TsLean.JsString.length`), not `fun o => o.length`. A non-`?.` field whose receiver type is `option` of an array/string (the chain continuation) is lowered the same way, mapped over the option, so `o?.a.length` is `Option.map TsLean.Array.length (Option.map … o)` (or one fused map). Other continuation members that reach the plain path with an `option` receiver are audited: any that project off the `Option` itself get the same treatment or a loud refusal, and the audit result is recorded in the handoff log.
- `packages/translate/test/fixtures/optional-length/{input.ts,tsconfig.json}`: the fixture functions below.
- `packages/translate/test/optional-length.test.ts`: the Lean-compiled differential test.

## Interface
No interface change. `emitExpr`'s `field` case keeps its signature; only the emitted Lean for `?.length` and `?.a.length` changes.

## Instructions
1. Add the fixture with: `firstLen(xs: number[][])` (`xs[0]?.length ?? 0`), `firstStrLen(xs: string[])`, `optLen(o: {a: number[]} | undefined)` (`o?.a.length ?? 0`), `optStrLen(o: {s: string} | undefined)`, `maybeLen(xs: number[] | undefined)` (`xs?.length`, result `number | undefined`, checked with `=== undefined`), and a chain that is present and absent in the middle (`o?.a[0]?.length`).
2. Write the test first and watch it fail on `firstLen` and `optLen` with the errors in *Why* (control row, as `loops.test.ts` does).
3. Fix the `field` case as in *Deliverables*. Keep the existing non-chain `length` rows untouched.
4. Run the test; run the whole translate suite for goldens and corpus movement (none is expected).

## Tests replaced (deleted / moved)
- **New at the interface:** `optional-length.test.ts`: rows (Node value vs `#guard` on the emitted Lean, through `lean()` from `support/lean-probe.ts`) for `firstLen([[1,2],[3]])` = 2, `firstLen([])` = 0, `firstLen([[]])` = 0, `firstStrLen(["abc"])` = 3, `firstStrLen([])` = 0, `optLen({a:[1,2,3]})` = 3, `optLen(undefined)` = 0, `optStrLen` both ways, `maybeLen` both ways, and the middle-absent chain. Each Node value is computed fresh by importing the fixture, never hard-coded only.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `loops.test.ts`, `array-index-callbacks`, `set-has` and the other Node-vs-Lean suites; the TSIR goldens and Lean corpus stay byte-identical.

## Acceptance criteria
- [ ] The two failing repros compile: `pnpm exec vitest run packages/translate/test/optional-length.test.ts` → passes, with every row's Lean `#guard` agreeing with the Node value.
- [ ] The test fails on the pre-fix `expr.ts` with `Type mismatch … Nat … JsNum` (control row recorded in the handoff log).
- [ ] No corpus or golden churn: `pnpm exec vitest run packages/translate` → exits 0; `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- `JsString.length` already elaborates under `?.`; the string row must stay a regression guard, not a "fixed" case.
- `Option.map` takes the function first, `Option.bind` the option first (see the comment in the `optionalChain` branch); every Lean core name stays `_root_`-qualified (T-P2-55).
- Do not widen to `Map#size` / `Set#size` unless the audit shows the same bypass; if it does, fix it here with its own test row.

## Out of scope
- Moving the `field` case behind `FACADE` / forms: T-BLT-07.
- Any change to the Lean library's `length` definitions.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T22:30Z · impl-T-BLT-10 · claimed → review
- Did: `packages/translate/src/expr.ts`. (1) `case "field"`: the optional-chain branch now also covers a chain continuation (a plain `.f` whose receiver type is `option`), and routes `length` of an array / string receiver through the built-in rows (`_root_.Option.map TsLean.Array.length o`, `TsLean.JsString.length`); new helper `lengthRowOf` also serves the plain-receiver rows (behaviour unchanged). (2) `emitIndex`: an `option` receiver (`o?.a[0]`, the index continuation) is matched (`none` gives `pure none`, the index expression is evaluated only in the `some` branch); the fresh name is taken only in that case, so no existing name counter moves. (3) Audit, loud refusal: a `libCall` / `extCall` whose receiver type is `option` (`o?.a.map(f)`, `o?.s.toUpperCase()`) is refused TSL-E500 instead of emitting Lean that does not elaborate. New: `fixtures/optional-length/{input.ts,tsconfig.json}`, `fixtures/optional-length/calls/{input.ts,tsconfig.json}`, `test/optional-length.test.ts` (3 tests: 21 Node-vs-Lean `#guard` rows incl. the middle-absent chain, a control, the refusal test). `vitest.config.ts`: test added to SPAWNING_TESTS (it reaches `lean()`); added to `touches`.
- Audit of continuation members that reach the plain path with an `Option` receiver: field `o?.p.q` (record, optional or not) now map/bind, correct; `.length` fixed; `o?.m.size` (Map/Set): CORRECTED in the 2026-10-05 entry below, this was wrong, main emitted `(Option.map (fun o => o.m) o).size`, rejected by Lean (`Invalid field size … Option`), and the widened `option`-receiver condition fixes it (as it does `o?.p.q`, also broken on main); index `o?.a[0]`, `o?.s[0]` fixed (was `atIndex (Option.map …)`, a type error); method calls (libCall `o?.a.map(f)` was a Lean type error, extCall `includes`, `toUpperCase`, `Map.get` passed an `Option` receiver to an opaque external) are now TSL-E500 refusals.
- Acceptance:
  - control, pre-fix `expr.ts`: `pnpm exec vitest run packages/translate/test/optional-length.test.ts` exit 1, Lean `Type mismatch … Nat … JsNum` on `firstLen`/`maybeLen` and `Invalid field length … Option.length` on `optLen`/`optStrLen` (string rows `firstStrLen` elaborated, regression guard)
  - `pnpm exec vitest run packages/translate/test/optional-length.test.ts` exit 0, 3 passed
  - `pnpm exec vitest run packages/translate` exit 0, 51 files / 446 tests (before the refusal test was added; the file alone was re-run after, exit 0, 3 passed)
  - `pnpm exec vitest run tests/vitest-projects.test.ts packages/translate/test/optional-length.test.ts` exit 0, 8 passed
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node .tasks/tracker.mjs` exit 0 (1 pre-existing warning T-PIPE-04/T-P2-58); `node scripts/check-plan.mjs` exit 0 (280 tasks)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (129 byte-identical)
  - `pnpm check` exit 0, exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential). Note: the first full run failed step 74 (3 corpus files stale): my first `emitIndex` took a fresh name unconditionally and shifted counters; fixed by taking it only for an option receiver, then corpus check and the full check were green.
  - `git diff --stat`: no change under `fixtures/golden/`, `lean/TsLeanCorpus/`.
- Tree: base `6a35846e` (claim commit on main)
- Baseline-only: yes (3 known failures only)
- Probes: control row above (pre-fix); no formal mutation run (reviewer's job); the new test's `midLen` rows kill a revert of the `emitIndex` change, the `firstLen`/`optLen` rows a revert of the `field` change, the refusal test a revert of the call refusals.
- Regenerated artifacts: unchanged (goldens, Lean corpus, digest). The census `cmp` of qadi.json was not run: the diff is in `packages/translate` only, extraction (`packages/front`) is untouched.
- Flakes: none
- Evidence: this entry
- Deviations: (1) `vitest.config.ts` added to `touches` (rule (d): the test reaches `lean()`), which made the full `pnpm check` mandatory; it was run. (2) Beyond the two shapes in the task: the index continuation (`o?.a[0]?.length` is in the task's fixture list and needed it) and the call-continuation refusals (the task's audit clause); accepted. (3) The fixture needed distinct record field names: see Open 1.
- Open (no task files created, because TRACKER.md and FINDINGS.md are edited on main only; the orchestrator should file these):
  1. FRONT BUG, soundness-adjacent: anonymous object types with the same field names but different field types are merged into one record declaration (the first wins): `{readonly a: number[]}` and `{readonly a: string[]}` in one module both become `RecordA` with `a : List JsString`, so `optLen` was typed against the string-array record. Loud only when a Lean literal or call mismatches, but the declared Lean parameter type is wrong. Repro: the two functions in one file, `extractProgram` then read `module.decls`. Epic CHK (type mapper, C09) or a new front task.
  2. Calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`) are refused TSL-E500 here; lowering them properly (map the row over the option, bind for monadic rows) is a follow-up, ideally with T-BLT-07 (the `FACADE` move of the `field` case and the call rows).
- Next: T-BLT-07 keeps this task's tests; `lengthRowOf` is the single place the length rows are chosen, for the plain and the chain path.

### 2026-10-04T23:00Z · rev-T-BLT-10 · review → in-progress (changes requested)
- Did: independent review of f30f771c (rebased state = main 6a35846e + 1 commit). Implementation judged correct; three test gaps and one false audit claim, no code defect found.
- Acceptance (reviewer re-run):
  - `pnpm exec vitest run packages/translate/test/optional-length.test.ts` exit 0, 3 passed
  - `pnpm exec vitest run packages/translate tests/vitest-projects.test.ts` 52 files / 452 tests passed
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (280 tasks); `node .tasks/tracker.mjs` exit 1 only because TRACKER.md is regenerated on main at merge (the branch flips the task status); gen-corpus-lean / gen-tsir-goldens / gen-lean-grids / gen-lean-tokens `--check` exit 0 (129 corpus, 48 goldens byte-identical, no step-74 name shift)
  - differential vs clean main worktree: `tsl-census.mjs` qadi.json `cmp` identical; translate of the whole qadi core (`extractProgram` + `translate`, 152 decls, 147 emitted / 5 refused) declaration table and every generated file byte-identical old vs new
  - 145-row Node-vs-Lean `#guard` probe (21 functions: `o?.a[i]`, `o?.s[i]`, `s?.[i]`, `xs?.[i]`, `o?.p.q`, `o?.p.r.length`, `o?.p?.q`, `o?.m.size`, `o?.st.size`, `xs[i]?.a.length`, `xs[i]?.p.r[0]`, `null` receivers, non-BMP strings, `o?.a[x + 0.5]`): all agree with Node except negative indices (pre-existing, below)
- Mutations (optional-length.test.ts): 11 run, 8 killed, 3 SURVIVED. Killed: array length row removed; string row removed; `|| expr.obj.type.k === "option"` dropped; chain length special case dropped; emitIndex option branch off; libCall refusal removed; extCall refusal removed; `none` branch made a failure. Survivors: (M8) index bindings hoisted before the `match` (eager index); (M11) `bind`/`map` choice forced to `map` (`o?.p.q` with optional `p`); (M12) string receiver index function forced to the array one (`o?.s[i]`). Control (pre-fix expr.ts) recorded by the implementer; not re-run (the 5 chain/length kills above are the same evidence).
- Findings (changes requested, all in `optional-length.test.ts` + fixture, no src change expected):
  1. The laziness claim ("the index expression is evaluated only in the `some` branch") is untested. A witness exists and passes today: `f(o: W | undefined, x: number) { return o?.a[x + 0.5] }` emits `JsNum.add x JsNum.frac` (fails `nonIntegral`) inside the `some` branch; the row `f none 3` must be `some (.ok none)` (Node: `undefined`). Add it with a plain-receiver control `g(o, x) = o.a[x + 0.5]` whose guard expects NOT `.ok`, so the row cannot pass vacuously.
  2. Add `o?.s[i]` (string receiver, present and absent) and a `o?.p.q` / `o?.p?.q` row (record with an optional field) so the string index function and the `bind`/`map` choice are covered.
  3. The audit entry is wrong: `o?.p.q` and `o?.m.size` were NOT already correct on main. Main emitted `(Option.map (fun o => o.p) o).q` and `(Option.map (fun o => o.m) o).size`; Lean rejects both (`Invalid field size/q ... Option`). This diff fixes them (the widened condition covers every field), so behaviour is right, but there is no row for them: add `o?.m.size` and `o?.st.size` (empty Map/Set: `TsLean.JsMap.empty`, `TsLean.JsSet.empty`) and correct the audit sentence in the next handoff.
  4. Refusal scope, judged acceptable: E500 is the right code (EL-COMP-008: "no emission for this TSIR construct"; the task permits a loud refusal). It is sound and loud. Note for the next entry: it also fires on the ordinary single-link forms `o.a?.map(f)`, `s?.toUpperCase()`, `m.get(k)?.map(f)`, `xs[0]?.s?.toUpperCase()` (main emitted Lean that did not elaborate for the libCall forms, so no loss), but for extCall receivers main emitted an `opaque ext_... (p0 : Option JsString)` that DOES elaborate, so the refusal is a (deliberate, soundness-preferring) narrowing there: the short-circuit is lost and the external is called on `none`. No corpus or qadi-core declaration is affected (differential above). The message example `o?.a.f(…)` should also say `a?.f(…)`. The E500 trigger list in 008 does not name this case; a one-clause addition ("a member call on an optional-chain receiver") would be a CCR-EL row, so file it with the lowering follow-up rather than here.
- Pre-existing, not caused by this diff (for the filer): (a) `TsLean.Array.atIndex` is `.at()`: a negative index counts from the end, so `xs[-1]` / `o?.a[-1]` gives the last element where JavaScript gives `undefined` (found by the probe; plain receivers identical on main); (b) `a[xs[0]!]` leaves `idx : Option` (the `!` is an `assumeCast` comment), a Lean type error on main too; (c) `xs: (W | undefined)[]` then `xs[i]?.a` maps over `Option (Option W)` and does not elaborate on main either.
- Tree: not computed (no approval). Baseline-only: not run (full `pnpm check` only after approval).
- Regenerated artifacts: unchanged. Flakes: none (machine load average 14 to 24 during the review).
- Open: none filed (a separate filer owns follow-ups). Next: implementer adds the rows in findings 1 to 3, re-runs the three survivors' mutations, sets review.

### 2026-10-05T00:10Z · impl-T-BLT-10 · in-progress → review (changes-requested items done)
- Did: all four review findings, tests + fixture only, plus the message tweak in `expr.ts`. (1) Laziness: rows `lazyIdx(none, 3)` = `some (.ok none)` (Node `undefined`; the index `x + 0.5` fails `nonIntegral` if evaluated), with two not-`.ok` controls: `lazyIdx(some, 3)` and the plain-receiver `eagerIdx(o, 3)` (`o.ea[x + 0.5]`). (2) `strIdx` (`o?.ss[i]`: present, out of range, empty, absent), `chainField` (`o?.pa.qa`, map), `chainOptField` (`o?.pb?.qb`, bind: present, field absent, receiver absent). (3) `mapSize` (`o?.mm.size`), `setSize` (`o?.st.size`) with empty `JsMap`/`JsSet`, present and absent. The earlier audit sentence is corrected above: `o?.p.q` and `o?.m.size` were NOT correct on main (`Invalid field … Option`); this diff fixes them and they now have rows. (4) The E500 message now reads "(`o?.a.f(…)`, `a?.f(…)`)" for libCall and extCall. Test harness generalised: two-parameter functions, nested record literals, optional fields, a `lean: "error"` row kind.
- Record: for extCall receivers (`s?.includes(…)`, `m.get(k)?.…`, `s?.toUpperCase()`), main previously emitted an `opaque ext_… (p0 : Option JsString)` that DID elaborate (the short-circuit is lost and the external is called on `none`). The refusal is therefore a deliberate, soundness-preferring narrowing there; T-BLT-12 (already filed on main) replaces both the libCall and extCall refusals with real lowering.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/optional-length.test.ts` exit 0, 3 passed (now 21 + 20 rows = 41 guards in one Lean run)
  - Mutations (12 patterns, `.tmp/mut.py`, each re-run of the test file): M1 array length row removed, M2 string length row removed, M3 option-receiver condition dropped, M4 chain length special case dropped, M5 emitIndex chained off, M6 libCall refusal removed, M7 extCall refusal removed, M8 EAGER index (index bindings hoisted before the `match`), M9 `none` branch fails, M10 libCall refusal code changed (this pattern did not match the source last time; fixed to the actual refusal text), M11 bind/map forced to `map`, M12 string index function forced to the array one: 12/12 KILLED, 0 survivors (including the three previous survivors M8, M11, M12). `expr.ts` restored byte-identical after the run.
  - after rebase onto main: `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0; `node .tasks/tracker.mjs` exit 1 only for the stale TRACKER.md (allowed, regenerated on main) plus the pre-existing T-PIPE-04/T-P2-58 warning; `check-plan` exit 0 (280 tasks); `gen-corpus-lean --check` exit 0 (129 byte-identical); `gen-tsir-goldens --check` exit 0 (48); `pnpm vitest run packages/translate tests/vitest-projects.test.ts` exit 0.
- Pre-existing, untouched (separate filer): negative index through `TsLean.Array.atIndex` (`xs[-1]` = last element, JS `undefined`), `a[xs[0]!]` leaving an `Option` index, `(W | undefined)[]` with `xs[i]?.a`.
- Tree: not computed. Baseline-only: not run (full `pnpm check` is the reviewer's final run).
- Regenerated artifacts: unchanged. Flakes: none.
- Open: none. Next: reviewer's final run.

### 2026-10-05T00:40Z · rev-T-BLT-10 · review → done
- Did: round-2 review of 6f252f6b (on main 3fc3fe6f). Findings 1 to 4 closed: `lazyIdx(none, 3)` = `some (.ok none)` with `lazyIdx(some, 3)` and the plain `eagerIdx` controls required NOT `.ok`; rows for `o?.s[i]`, `o?.p.q`, `o?.p?.q`, `o?.m.size`, `o?.st.size`; audit sentence corrected; extCall-narrowing note recorded; message now names `a?.f(…)`. The `lean: "error"` row kind emits a guard that is `false` on `.ok` (so it fails if Lean elaborates and runs it), Node values are computed fresh from the imported fixture, and the eager mutant (M8) is killed, so the `none` row cannot pass vacuously.
- Acceptance (reviewer, exit codes captured):
  - `vitest run optional-length.test.ts` exit 0, 3 passed
  - `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `gen-corpus-lean --check` 0; `gen-tsir-goldens --check` 0; `tracker.mjs` exit 1 only for stale TRACKER (regenerated at merge) plus the pre-existing T-PIPE-04/T-P2-58 warning
  - `pnpm check` exit 0 (8m13s), exactly 3 KNOWN-FAILURE test lines (evaluate-decision differential), all steps passed
- Probes: 12 mutants re-run independently, 12 killed, 0 survivors (M8 eager index, M11 bind to map, M12 string to array index fn now killed). Round 1: qadi.json cmp identical and whole-qadi-core translation byte-identical to clean main.
- Baseline-only: yes. Flakes: none (load average 25 to 31). Deviations: none. Open: T-BLT-12/13/14/15 already filed.
