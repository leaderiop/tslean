---
id: T-CHK-17
title: "Pin the recorded external parameters on the shapes the source fixture cannot reach: fixed-then-rest, tuple rest, `this`, destructured and default parameters"
phase: CHK
lane: front
status: done
owner: implementer-T-CHK-17
claimed_at: 2026-10-05T07:41Z
size: S
priority: normal
depends_on: [T-CHK-08]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/**"
  - "packages/front/test/fixtures/panic/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.15]
fulfils: []
relates: [T-CHK-08, T-OUT-06]
---

# T-CHK-17 — Pin the recorded external parameters on the shapes the source fixture cannot reach

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-08 reviewer's report, items (a), (e), (f) (`[claude-filer20]`). Items (b), (c), (d) of the same report are folded into **T-OUT-06** (the renderer's fate), not here.
>
> **Checked first, per §6.5:** no open task touches `externals-params.test.ts` or `externalParameters` in `lower/module.ts` (`rg -l "externals-params|externalParameters" .tasks .plan`: only the done T-CHK-08 and the open T-OUT-02/05/06 for other purposes). T-CHK-08 is `done`, so its test cannot be reopened; this is the small follow-on test task.

## Goal
`externalParameters` (`packages/front/src/lower/module.ts`, T-CHK-08) is pinned on every parameter shape a TypeScript signature can have, with the surviving mutation killed and the unverified tuple-rest case decided with evidence. No change of behaviour unless a fixture proves a defect (then the fix lands here, with the fixture as its regression test).

## Why
The T-CHK-08 reviewer ran 14 mutations of the implementation: 13 killed, 1 survivor.
- **(a) Rest at the wrong index survives.** The only rest external in the source fixture, `String.prototype.concat`, has one parameter, so `rest && index === 0` is equivalent to "rest is last". A signature with fixed parameters followed by a rest parameter is unpinned.
- **(e) Tuple-typed rest is unverified.** `...args: [A, B]` is recorded as one `array` of `getParameterType(sig, index)`. The checker may expand a tuple rest into several positional parameters, or return the tuple type for the one rest slot; the arity recorded may be wrong. Never checked.
- **(f) Unreachable from a source fixture.** A source fixture (`.ts` calling a lib or package function) cannot produce an external whose signature has a `this` parameter, a destructured parameter or a default parameter: those shapes need a declaration file in a package. They are untested.

## Findings addressed
- **C09.15** (new, `FINDINGS.md`): the recorded external parameters are pinned only on the shapes of the lib/package calls in one fixture; a rest-index mutation survives; tuple-rest arity is unverified.

## Decision
- D-09 Rules 2 and 3 (parameter types come from the adapter, never from a hand-read handle member). No new decision. For the tuple rest, the task decides one of: (1) record one entry per tuple element (matches the checker's positional view); (2) keep one `array` entry and document the over-approximation in the doc comment of `externalParameters`. The choice follows from what the checker returns; the handoff records the evidence and why.

## Read first
- `packages/front/src/lower/module.ts#externalParameters`; `packages/front/test/externals-params.test.ts` and its fixture dir; the T-CHK-08 handoff log (reviewer entry, "Open (gaps for the filer)").
- `signatureShape` and `parameterType` in `packages/front/src/tsapi.ts`.

## Deliverables
- A source fixture (under `fixtures/externals-params/**`) with an external lib or package call whose signature is fixed parameters followed by a rest parameter (for example `Math.max`-like or `Array.prototype.push(...items)` is rest-only; pick a lib signature with a fixed prefix, or declare one in the package fixture), asserting the recorded list: fixed entries in order, the rest entry last as `array{elem, readonly:false}`.
- A **package `.d.ts` fixture** (a `node_modules`-style package under the fixture dir, resolved by the test's project) declaring functions with: a `this: T` parameter, a destructured parameter (`{a, b}: {a: number; b: string}`), a default parameter (`n?: number` and `n = 1` in a declaration), and a tuple rest (`...args: [number, string]`), each called from the fixture source. The test asserts the recorded `params` for each.
- The tuple-rest decision above, with the fixture as its pin; if the recorded arity was wrong, fix `externalParameters` in the same change.
- Mutation proof, recorded in the handoff: `rest && index === 0`, `this` counted as a parameter, destructured parameter dropped, default parameter dropped, tuple rest reverted; each fails the new assertions.

## Instructions
1. Write the fixtures and read what `externalParameters` records now. 2. Decide the tuple case with the evidence. 3. Pin all shapes. 4. Run the mutations. Regenerate the goldens only if the code changed (`gen-tsir-goldens --check`, `gen-corpus-lean --check`, digest: expected unchanged).

## Tests replaced (deleted / moved)
- **New at the interface:** the cases above in `externals-params.test.ts`.
- **Deleted:** none. **Kept unchanged:** `externals-register.test.ts`, the existing `externals-params.test.ts` rows.

## Acceptance criteria
- [x] `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` passes; the 'rest at the wrong index' mutation now fails it (recorded in the handoff)
- [x] The `this`, destructured, default and tuple-rest shapes each have an assertion; the tuple-rest decision is recorded in the handoff and the doc comment of `externalParameters`
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` exit 0 (unchanged unless the handoff justifies a delta)
- [x] `pnpm check` exits 0 (or the cheap gate of PROTOCOL §7 if no gate-listed file changes)
- [x] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- The `renderExternalTemplate` / `renderExternal` fate and the stale comment at `externals.ts:42-47` (T-OUT-06).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T09:55Z · implementer-T-CHK-17 · claimed → review
- Did: (1) DEFECT found and fixed: a tuple rest `...args: [A, B]` was recorded as `[array<A>]` (`getParameterType` at the rest index answers only the FIRST tuple element; the checker's positional arity is 2). `externalParameters` (`lower/module.ts`) now expands the rest symbol's tuple type (`typeOfSymbol` + `tupleElements`, both `certain`-wrapped) to one entry per element: required -> its type, optional -> its `option` (the element type already carries `undefined`, so no extra wrap), a rest element inside the tuple -> a trailing `array`; an array rest is unchanged. Decision for the tuple case: option (1), one entry per element; doc comment of `externalParameters` rewritten with the evidence. (2) Fixtures: `String.raw(template, ...subs)` in `externals-params/input.ts` (lib fixed-then-rest, `["opaque","array"]`); package `.d.ts` fixture `externals-params/pkg-src/{package.json,index.d.ts}` + `pkg-input.ts`, copied by the test into `mkdtemp(os.tmpdir())/node_modules/tsl-shapes` (a committed `node_modules` dir is gitignored; nothing is written in the repo tree). Shapes: fixed-then-rest, tuple rest, fixed+tuple rest, optional tuple element, tuple with inner rest, `this` (method on an object type), destructured, optional, "default". (3) `fixtures/panic/input.ts` gains `rawJoin` so lower-panic's reach scan reaches the new rest-position reads.
- Acceptance:
  - `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` -> exit 0, 6 passed
  - `pnpm vitest run packages/front` -> exit 0, 59 files, 4149 passed
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0 (first run failed the `kind === "rest"` string-kind rule; fixed with a local `trailing = element.kind.startsWith("rest")`)
  - `node scripts/check-plan.mjs` -> exit 0; `gen-tsir-goldens.mjs --check` -> exit 0; `gen-corpus-lean.mjs --check` -> exit 0 (unchanged)
  - cheap gate only: diff touches no scripts/**, vitest config, package.json, lockfile, lakefile, toolchain or schema.ts; `pnpm check` not run. `--check-trackers` on main is the reviewer's step.
- Tree: see `git rev-parse HEAD^{tree}` of the branch tip; base 49dc772e
- Baseline-only: not applicable (cheap gate)
- Probes (6 mutations of `externalParameters`, tests: 4 in the two files): `rest && index === 0` killed (2 failed); `this` counted as a leading param killed (2); destructured parameter dropped killed (1); optional/default parameter dropped killed (2); tuple rest reverted (`tuple` branch disabled) killed (1); tuple-inner rest element treated as plain element killed (1, after adding `tupleWithRest`). One earlier survivor (re-wrapping an optional tuple element in `option`) was equivalent code, removed from the implementation instead.
- Regenerated artifacts: unchanged (goldens, Lean corpus). Digest not run separately.
- Flakes: none
- Evidence: branch tsl/T-CHK-17-externals-params-fixtures
- Deviations: 1. A `.d.ts` cannot hold `n = 1`, so "default parameter" is pinned as `n?: number` / `n?: number, s?: string` (what a declaration can express); a source-level default is a local function, never an external. 2. `this` is pinned via a method `tick(this: {n:number}, k)` on a declared object, since a free function with a `this:` parameter cannot be called without `.call`. 3. `touches` gained `packages/front/test/fixtures/panic/input.ts` (lower-panic reach scan, required by the new certain reads). 4. `Array.prototype.splice`/`Object.assign` are not externals (modelled elsewhere), hence `String.raw`.
- Open: the destructured parameter records `ref t:input.ts#RecordAB`, a synthesized record id named from the property names; it is pinned as-is (path- and name-dependent, in the temp project). No new task needed. `Array.prototype.splice` having no external at all is as designed, not a gap.
- Next: reviewer should run `node scripts/check-plan.mjs --check-trackers` after the merge.

### 2026-10-05T10:05Z · implementer-T-CHK-17 · review → review (addendum)
- Deviation 5 (V8): the panic fixture addition made `check-plan` fail "unordered overlap: T-CHK-13 and T-CHK-17" on `fixtures/panic*/**`. Resolved by adding `T-CHK-17` to T-CHK-13's `depends_on` (front matter line only, T-CHK-13 is todo/unclaimed); `check-plan.mjs` -> exit 0 (only the expected stale-tracker warnings on a branch). The reviewer must merge this edit with the rest; T-CHK-13 then waits on T-CHK-17. The lower-panic reach scan needed a rest-parameter external in a swept fixture (every sweep fixture is T-CHK-13's), so there was no other ordering-free option.

### 2026-10-05T10:20Z · reviewer-T-CHK-17 · review → done
- Verdict: APPROVED, merged ff-only. Plan edit (T-CHK-13 `depends_on` += T-CHK-17) accepted: T-CHK-17 depends only on T-CHK-08, no cycle, `check-plan` exit 0, T-CHK-13's other deps untouched.
- Independent tuple-rest evidence (throwaway package `.d.ts` through `extractProgram`, probe not committed): overloads resolve per call (`ov(1)` -> [num], `ov("a",true)` -> [str,bool]); named tuple `[x: number, y?: string]` -> [num, option<str>]; `readonly [number, string]` -> [num, str]; `[number?, string?]` -> [option<num>, option<str>]. The expansion is `certain`-wrapped (`typeOfSymbol`, `tupleElements`); removing either `certain` fails lower-panic's source scan (2 mutations killed), and `fixtures/panic/input.ts#rawJoin` reaches the rest-position reads (lower-panic 84 passed).
- Downstream: the only consumer of external `params` is `translate/src/externals.ts` (`renderExternal`, T-OUT-06); flows, ownership, DRT do not read them. Goldens, Lean corpus unchanged; census `.reports/tsl/census/qadi.json` byte-identical (cmp) between clean main (68a51937 worktree) and the branch. The census wrote only `../qadi/node_modules/.cache/tsl-census/<file>.ts.json` (43 per-file tsconfigs, rewritten idempotently; 42 of them touched in this run, none created new, nothing else under ../qadi; other agents write the same cache).
- Acceptance re-run, real exit codes: the two vitest files 0 (6 passed); `pnpm vitest run packages/front` 0 (59 files, 4149 passed); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (stale-tracker warnings only on the branch); `gen-tsir-goldens --check` 0; `gen-corpus-lean --check` 0.
- Mutations: 12 of mine on `externalParameters` + 3 (destructured dropped, optional/default dropped, `this` counted) + 2 `certain`-removal mutations on the panic scan = 17 run, 17 killed, 0 survivors (rest at index 0, rest guard removed, loop short by one, tuple branch off, inner rest as plain element, array rest readonly, inner rest readonly, tuple reversed, mapOf always opaque, tuple first element only, wrong rest symbol, inner rest element opaque).
- Gaps (for the filer): (1) an EMPTY tuple rest `...a: []` is recorded `[array<opaque>]` (arity 0 expected): `tupleElements` answers undefined for the empty tuple, so the array fallback fires. (2) a rest typed as a UNION of tuples `...a: [number] | [string, boolean]` is recorded `[array<opaque>]` (fallback; positional arity is not one list). (3) a variadic-generic rest (`...a: [...T, string]`, `...a: T`) yields no external at all (call not lowered), so it is unpinned. (4) the destructured-parameter ref id `t:input.ts#RecordAB` is name- and path-dependent (the implementer's note). All four are rare shapes in the corpus; none is reachable by a corpus or qadi program (goldens and census unchanged).
- Full gate (§9, rebased tree b8dad4eb, base 47002e02, load < 50): `pnpm check` -> exit 0, exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), `baseline-only: yes`. Known flake `tests/test-tree-purity.test.ts`: did not occur. R4: goldens and corpus `--check` exit 0 after the rebase, no regenerated artifact.
