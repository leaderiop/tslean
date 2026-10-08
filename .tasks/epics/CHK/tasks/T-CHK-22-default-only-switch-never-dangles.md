---
id: T-CHK-22
title: "A `switch` with only a default arm emits well-formed Lean (no dangling `else`), whether or not the TSIR is synthetic"
phase: CHK
lane: translate
status: done
owner: impl-T-CHK-22
claimed_at: 2026-10-08T10:20Z
size: S
priority: normal
depends_on: [T-CHK-06, T-BLT-08, T-BLT-15, T-OUT-03]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/switch-default-only/input.ts"
  - "packages/translate/test/fixtures/switch-default-only/tsconfig.json"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.21]
fulfils: []
relates: [T-CHK-06]
---

# T-CHK-22 — A default-only `switch` never dangles an `else`

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 implementer. Not tuple-specific.

## Goal
`emitSwitch` (`packages/translate/src/stmt.ts`, the arm loop around :410-444) on a TSIR `switch` with zero cases and a non-null `default` produces valid Lean (the default block alone) instead of an `else` with no preceding `if`. Reachability from source is checked and recorded: if the front end can emit such a TSIR (`switch (x) { default: ... }`), the source-level case is the primary test; if only synthetic TSIR reaches it, a hand-built TSIR test is the evidence.

## Why
Observed on synthetic TSIR by the T-CHK-06 implementer: the arm loop writes `else` for the default unconditionally after the first position, so with no preceding arm the output starts with `else`. An invalid Lean fragment fails the Lean build instead of being refused per declaration.

## Findings addressed
- C09.21: closed.

## Decision
- D-05 (per-declaration outcomes): a declaration either translates to valid Lean or is refused with a located code, never emits text that cannot elaborate.

## Deliverables
- `stmt.ts#emitSwitch`: with no arms emit the default's statements directly (the scrutinee is still evaluated once if it has effects, preserving order); with arms keep today's chain. Keep `break` handling (`stripSwitchBreaks`) correct for the default-only shape.
- `switch-default-only.test.ts`: (1) hand-built TSIR with `cases: []`, `default: [...]` translates to text with no leading `else` and elaborates in real Lean (use the lean-probe support; add to SPAWNING_TESTS) and agrees with Node for a `break`-containing and a `return`-containing default; (2) the same from source if the front end lowers it; (3) a scrutinee with an effect is evaluated exactly once.

## Acceptance criteria
- [x] The tests above pass; mutation: restore the unconditional `else` and (1) fails by name.
- [x] Goldens, corpus `--check` byte-identical (or generators run in D-11 order with a justified digest delta).
- [x] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Any other switch shape.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T12:45Z · impl-T-CHK-22 · in-progress → review
- Did: `packages/translate/src/stmt.ts#emitSwitch`: when no case arm opened an `if` (`arms.length === 0`) the default's statements (breaks stripped by `stripSwitchBreaks`, emitted with the switch as a `break` target) are pushed in place, after the scrutinee's bindings; with arms the chain is unchanged (`else` + padded block). A zero-case switch with no default already emitted only the bindings. Not only synthetic: the front end lowers `switch (x) { default: ... }` to `cases: [], default: [...]` (asserted for all 12 fixture switches). Worse than a parse error: after an `if` with no `else`, the unconditional `else` bound to THAT `if` and elaborated (also in a loop body, where it bound to the loop-test `if`): `if (c) { r = 1 } switch (x) { default: r += 10 }` ran the default only when `c` was false. Row `afterIf` pins it. New `packages/translate/test/switch-default-only.test.ts` (11 tests, SPAWNING) + fixture `fixtures/switch-default-only/{input.ts,tsconfig.json}`: 104 success rows + 3 throwing rows as `#guard`s in real Lean against fresh Node runs for closing/early/`else`-side `break`, `return` default, conditional `return`, empty default, a shadowing `const` in the default, `continue`/`break outer` in a loop, a throwing scrutinee, nested default-only switches, `afterIf`; a hand-built-TSIR module (`cases: []`, conditional `break`, `return`) elaborated in real Lean against the equivalent JS (10 rows); text tests (no dangling `else` by an own oracle `danglingElses`, scrutinee bound once and first, the case-ful chain unchanged). The effect-count test uses a throwing scrutinee and the binding count (a counting scrutinee is refused by the front: interior write TSL-E314). `vitest.config.ts`: SPAWNING_TESTS + the new test.
- Acceptance:
  - `pnpm vitest run packages/translate/test/{stmt,loops,switch-default-only}.test.ts tests/vitest-projects.test.ts` exit 0, 39 passed
  - mutation M1 (restore the unconditional `else`) exit 1, 6 tests fail by name incl. "every row agrees with Node in the real Lean compiler" and "an `if` without `else` before the switch keeps its meaning"
  - `node scripts/gen-corpus-lean.mjs --check` exit 0 (129 byte-identical); `gen-tsir-goldens --check` exit 0 (48); `gen-lean-grids --check` exit 0; `gen-lean-tokens --check` exit 0; `gen-loop-examples --check` exit 0 (nothing moved: no golden/corpus/digest regeneration, no DRT run)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0
  - `node scripts/check-plan.mjs` exit 0 (trackers stale on the branch, by design)
  - `pnpm check` exit 0 (`run-check: all steps passed`), "8910 tests, 0 unexpected failure(s), 3 known failure(s) still failing", exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential). Required: the diff touches `vitest.config.ts`. Load 7.7 at the start, 9 to 15 during the run (14 min 45 s wall).
- Tree: `2aec0da7b0ab40e0b36945efe15b5d806bafeac5` at e85f2f54 (code); base: claim commit 7dcb3a41 (main has since moved; not rebased, the reviewer rebases).
- Baseline-only: yes (3 KNOWN-FAILURE, nothing else).
- Probes: 7 mutations of `emitSwitch`, 7 killed, 0 survivors: M1 unconditional `else` (6 tests), M2 default dropped (4), M3 scrutinee bindings dropped (3), M4 scrutinee bound twice (2), M5 default's breaks kept (3), M6 default before the bindings (2), M7 default block indented (2).
- Regenerated artifacts: unchanged (no corpus, golden, digest or DRT report moved; the corpus has no default-only switch).
- Flakes: none.
- Evidence: commit e85f2f54.
- Deviations: (1) `vitest.config.ts` is edited (one SPAWNING_TESTS line, required by rule (d) of `tests/vitest-projects.test.ts` and named by the task text) but NOT added to `touches`: five open tasks (T-TRK-14, T-TRK-16, T-TRK-29, T-BLT-21, T-PIPE-07) list it, and adding it makes `check-plan` fail V8 (unordered overlap) until a plan decision orders them; the reviewer should note the one-line overlap (a pure addition). `touches` gained the two fixture files. (2) Fixture rows for "scrutinee evaluated exactly once" count bindings in the emitted text instead of a runtime counter (see Did). (3) No CCR, no spec edit (the task has `ccr: null`).
- Open: GAP, not fixed (out of scope: "any other switch shape"), needs filing by a filer on main: a switch WITH case arms and an effectful scrutinee evaluates it more than once. `emitSwitch` binds `subject.bindings` up front, then every arm's test re-emits the scrutinee expression (`eq` with `l: stmt.scrutinee`) with its own bindings; hand-built TSIR `switch (f(x)) { case 1: case 2: }` emits `let f_1 ← f x`, `let f_2 ← f x`, then `let f_3 ← f x` in the second arm (3 calls; JavaScript evaluates once), and compares with `==` (`f_2 == (JsNum.int 1)`). Wrong for a scrutinee with an observable effect or failure order. This task's default-only shape binds once.
- Next: none.

### 2026-10-08T13:05Z · reviewer-T-CHK-22 · review → done
- Verdict: approved. The change is exact: with no case arm the default is the whole switch and runs in place after the scrutinee's bindings; with arms the chain is byte-identical to before. No silent-wrong default-only shape remains.
- Deviation (1) resolved: plan commit b93e444d on `main` (T-PIPE-07 `depends_on` gains T-CHK-22, which orders it before T-TRK-14, T-TRK-16, T-BLT-21, T-TRK-29 and T-PIPE-07 itself; precedent c17ec7e8); `vitest.config.ts` is now in `touches`; `check-plan` exits 0 (V8 clean). Deviation (2) accepted: a counting scrutinee is refused by the front (E314), so the binding count in the text plus a throwing scrutinee is the available evidence. Deviation (3) accepted (`ccr: null`).
- Own probes (Node vs real Lean, 774 `#guard` rows over 9 x values incl. NaN x both flags, through `translate()`; throwaway fixture, not committed): default-only switch after `if` without `else`, after `if/else`, after a nested `if`; in `for`, `while` (labelled `break outer`), `for…of` (`continue`), `do…while`; as the last statement (`return` in the default and `break`); followed by statements and a second default-only switch; `return` in the default; nested to depth 3 with an early `break`; inside a case arm and inside a `default` of a case-ful switch; in a closure; throwing scrutinee (`check(x)`, throws for negative), scrutinee unused/pure, empty default (also `default: break`), as the `else` branch and the `then` branch of an `if` (empty and non-empty), in a `try` body and in a `catch` handler (returning), boolean and string scrutinees, an empty-default switch as the only statement of a closure; default declaring `const`/`let` shadowing outer names (twice, in two sibling switches). All 774 agree except `defaultMiddleFall` (below). Dangling-else oracle on the whole emitted module: none. Refused by the front (correct, not this task's): fallthrough into default (E235), `switch (true)` (E235), labelled block (E236), `try` assigning an outer local (E505).
- Pre-existing gaps found, NOT caused by this diff, filed after the merge: (a) a case-ful switch with an effectful scrutinee evaluates it up to 3 times (`switch (check(x)) { case 1: case 2: default: }` emits `check_88`, `check_89`, `check_90`; compared with `==`); (b) `switch (x) { case 1: …break; default: r += 9; case 2: r += 2; break }` (a non-last `default` that falls through into the next case) is accepted by the front and the default does not fall through in Lean (Node 1011, Lean differs for 14 of 18 rows).
- Mutations: 14 on `emitSwitch` (unconditional `else`; in place when arms<=1; always in place; default breaks kept; scrutinee bindings dropped; default before the bindings; default wrapped in a block; default twice; `flow` for `inner`; in place only without bindings; default dropped; `else` dropped with arms; `if true` wrapper; bindings twice): 13 killed on the first run, 1 survivor (M9: `flow` instead of `inner` for the default, so an unshed `break` inside a `try` in the default would silently be the enclosing loop's `break`). Fixed: new test "a `break` the default cannot shed (inside a `try`) is refused TSL-E506" (commit 113178ee); M9 now killed. 5 test mutations (oracle always empty; Node fact wrong; binding count wrong: killed; guard that ignores the value and removed `afterIf` rows: expected survivors of a test-weakening, the behaviour stays pinned by the text test and by M1).
- Acceptance (rebased tree 113178ee over b93e444d): five `gen-*.mjs --check` exit 0 (nothing moved); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; vitest stmt/loops/switch-default-only/vitest-projects 40 passed; `pnpm check` exit 0, 8940 tests, 0 unexpected failures, exactly 3 KNOWN-FAILURE (evaluate-decision differential), load 3 to 8.
