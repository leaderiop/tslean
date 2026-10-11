---
id: T-OUT-20
title: "A constant that reads a function declared with `const` after it (`export const H = laterArrow; export const laterArrow = (x) => x + 1`) is emitted although Node throws a ReferenceError at module load"
phase: OUT
lane: translate
status: done
owner: impl-T-OUT-20
claimed_at: 2026-10-11T06:31:57Z
size: S
priority: critical-path
depends_on: [T-OUT-16, T-OUT-18, T-PIPE-07]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.17]
fulfils: []
relates: [T-OUT-18, T-OUT-16, T-OUT-15]
---

# T-OUT-20 — A constant that reads a `const` function declared after it

> **Filed 2026-10-10 under PROTOCOL §6.5** from T-OUT-18 (`[impl-out18]`). Soundness: Lean accepts a module that Node refuses to load. Pre-existing on `main`; T-OUT-18 closed the constant half, T-OUT-15 the through-a-call half.

## Goal
A module constant whose initialiser READS (no call) an arrow `const` function declared after it, directly (`export const H = laterArrow`) or at load through a call argument, is a located refusal (`TSL-E502`, same dead-zone detail as T-OUT-18), because JavaScript throws a `ReferenceError` when the module loads. A hoisted `function` declaration read above its declaration stays accepted (valid JavaScript).

## Why
- Reproduced on the T-OUT-18 branch (verified 2026-10-10: front + `translate` + Node): `export const H: (x: number) => number = laterArrow; export const laterArrow = (x: number): number => x + 1` -> Node: `ReferenceError: Cannot access 'laterArrow' before initialization`; `translate` emits both (`H:ok laterArrow:ok`). Control, `export const H = hoisted; export function hoisted(...) {...}`: Node loads, emitted.
- T-OUT-18's `deadZoneBlocker` (`funs.ts`) flags only a later declaration of kind `constant`: the TSIR gives an arrow `const` the kind `function`, indistinguishable from a hoisted `function` declaration (finding C10.13), and T-OUT-18 must leave the hoisted case to T-OUT-16. The CALL of a later function is already refused by `evaluationBlocker` (T-OUT-15); the pure-term READ (`H = laterArrow`, no bindings, so `evaluationBlocker` never runs) is not.

## Findings addressed
- **C10.17**: closed by Deliverables.

## Decision
- **D-05:** after T-OUT-16 lands the `hoisted` fact on `TsirFunction`, extend `deadZoneBlocker` so that a later declaration of kind `function` with `hoisted` false is a hit like a later constant. Where else it must be applied (the `evaluationBlocker` `declared after` rule, which T-OUT-16 relaxes for hoisted ones) is the implementer's, recorded in the handoff.

## Read first
- `packages/translate/src/funs.ts#deadZoneBlocker` (T-OUT-18: the `decl.kind === "constant"` test) and `#evaluationBlocker`; the T-OUT-16 handoff (the `hoisted` field); T-OUT-18 handoff.

## Deliverables
1. The rule: a later non-hoisted function read at load is a dead-zone hit.
2. Tests in `constant-calls-function.test.ts` + fixtures, Node vs real Lean: the pure read, the read as a `map` argument, the hoisted control (emitted, Node loads), the declaration-order control.

## Instructions
1. Reproduce. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; the five `scripts/gen-*.mjs --check`; `pnpm check` once. Extend the registered test file.

## Tests replaced (deleted / moved)
- **New at the interface:** the rows above. **Kept:** the T-OUT-18 rows.

## Acceptance criteria
- [x] The refused shapes fail to load in Node and are `TSL-E502`; the hoisted control agrees with Node — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] Corpus and TSIR goldens byte-identical or each change justified.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The `hoisted` field itself (T-OUT-16); model failures (T-OUT-17).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T09:20Z · impl-T-OUT-20 · in-progress → review
- Did: **No `funs.ts` change was needed.** T-OUT-16 (commit fc964318, CCR-EL-230) already extended `deadZoneBlocker`'s `reach` with `decl.kind === "function" && decl.node.hoisted !== true && decl.node.span.start > constant.span.start`, and `evaluationBlocker`'s `declared after` rule already exempts only `hoisted === true` functions. This task therefore delivers Deliverable 2 (the tests that were missing: T-OUT-16 pinned only the call-through-function shape and the hoisted `dead-deferred` read) and verifies Deliverable 1 by mutation. New fixtures under `packages/translate/test/fixtures/constant-calls-function/`: `dead-arrow-read` (the pure read `H = laterArrow`, the repro), `dead-arrow-argument` (`[1,2].map(laterArrow)`), `dead-arrow-expression` (function expression bound to a `const`), `dead-arrow-record`, `dead-arrow-declarators` (one statement, left to right), `dead-arrow-through-function` (a function returns the later arrow, named in the detail `reached through \`pick\``), `dead-arrow-stored` (coverage-limit pin), `dead-function-ok` (controls). New describe block in `constant-calls-function.test.ts`: Node fails to load each refused fixture (status 3, ReferenceError naming the arrow); the constant is `TSL-E502` with the dead-zone detail, located at the reading constant, no `def`, the rest emitted; the hoisted control (hoisted `function` read and returned above its place, arrow declared before, stored lambda reading a later arrow) loads in Node, is fully emitted, and **real Lean** computes Node's values (`FROM_HOISTED`, `VIA_HOISTED_RETURN`, `FROM_EARLY`, `AFTER`); a wrong-value control is rejected by the same probe; the declaration-order control (same arrow before: emitted, after: refused). `TS_REJECTED` gained the five direct-read fixtures (the type-valid door pin test passes: TS2448 rejects exactly those; `dead-arrow-through-function` and `dead-function-ok` are type-valid).
- D-05 "where else": `evaluationBlocker`'s `declared after` rule (already hoisted-aware via T-OUT-16) is the only other site and is also covered; it is reached only for constants with bindings. Its non-hoisted rule reads by reference, not position, so a constant WITH bindings that merely stores a lambda naming a later arrow (`C = { n: total(1), f: (x) => laterArrow(x) }`, Node loads) is refused `TSL-E502` (over-cautious, sound); pinned by the `dead-arrow-stored` test as a coverage limit, not a defect claim. Not filed as a gap (it is conservative; no unsound case found).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts` -> exit 0, 60 passed (the new describe adds 6 hazard rows, the hoisted-load row, the Lean control, the wrong-value control, the order control and the coverage pin)
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> ok; `node scripts/check-extract-callers.mjs` -> ok; `node scripts/check-plan.mjs` -> exit 0 (514 tasks)
  - five `scripts/gen-*.mjs --check` (corpus-lean, lean-grids, lean-tokens, loop-examples, tsir-goldens) -> exit 0 each; no source changed, so goldens, corpus and digest are byte-identical (D-11 regeneration not needed)
  - `pnpm check` (worktree, one run, TMPDIR in worktree) -> exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE evaluate-decision lines. Load average at start 11.7, disk 55 GiB free.
- Tree: see `git rev-parse HEAD^{tree}` of the branch tip; base 6a085dc1 (main after T-OUT-16)
- Baseline-only: yes (only the 3 known evaluate-decision failures)
- Probes: 15 mutations of `packages/translate/src/funs.ts`, 14 KILLED, 1 SURVIVED as equivalent. M1 function kind never a hit (the T-OUT-18 state): killed by late-function and dead-arrow-read. M2 hoisted ignored, M3 hoisted inverted, M4 `=== false`, M6 earlier-is-a-hit, M7 function hit needs `deep`, M8 constant half dropped, M9 cross-module exemption off, M10 call args not walked, M11 pure-term path skipped, M13 var read always shallow, M14 code E500, M15 function bodies not followed: all KILLED. M12 (`evaluationBlocker` exempts every function): first SURVIVED, killed after adding the `dead-arrow-stored` pin. M5 (`>=` on the function's start) SURVIVED, equivalent: a function's span cannot start where the constant's does (a declarator has its own span; `dead-arrow-declarators` shows `laterArrow` starts at 170, `C` at 106). Script: scratchpad/mut20.py.
- Regenerated artifacts: unchanged (no `src` change)
- Flakes: none
- Evidence: branch tsl/T-OUT-20-constant-reads-later-const-function
- Deviations: (1) Deliverable 1 had already landed under T-OUT-16; this task is test-only, `touches` unchanged (`funs.ts` listed, not modified). (2) Fixture provenance rows: these fixtures live under `packages/translate/test/fixtures`, which `fixtures/README.md` does not index (existing `dead-*` have none); none added.
- Open: none
- Next: reviewer re-runs the vitest file, the mutations, and one full check on the rebased tree.

### 2026-10-11T10:00Z · reviewer-T-OUT-20 · review → done
- Verdict: approved. Test-only outcome satisfies every deliverable: Deliverable 1 (the rule) is on main since T-OUT-16 (deadZoneBlocker `reach` function half + hoisted-aware `declared after` rule in evaluationBlocker), verified by mutation; Deliverable 2 rows (pure read, `map` argument, hoisted control with real Lean, declaration-order control) all present.
- Own Node-vs-translator probes (about 50 shapes, each module loaded in a fresh Node): the reported unsound case `export const H = laterArrow` is `TSL-E502` and Node throws a ReferenceError. Also refused `TSL-E502` with Node throwing: nested object, nested array, deep object-in-array, conditional (taken and untaken branch, conservative), spread, non-null, `?.` member, function expression (anonymous and named), non-exported arrow, `export default laterArrow` order, two-hop (`other = laterArrow`, both refused), `.map(laterArrow)`, `.map(y => laterArrow(y))`, a hoisted function that calls or returns the later arrow. Refused by other codes before reaching the dead-zone rule, never emitted: tagged template (E104/E206), template literal (E500), `typeof` (E500), `??` (E512), comma, `as unknown`, destructuring, `&&`, empty-array conditional (E116), generic arrow (E122), async arrow (E123), `let` (E231), class and `new` of a later class (E213/E121), cross-module cycle (E511). Accepted and Node loads: hoisted function read above its place, `export default function` read above, arrow declared before, literal `true ? f : laterArrow`, lambda stored (not called) naming a later arrow, a function body naming a later arrow that no constant calls, cross-module import. No unsound acceptance found.
- Mutations (own, beyond the implementer's 15): 17 of `funs.ts` (R1 to R17), 16 KILLED, R7 (type declarations not skipped in `reach`) SURVIVED as equivalent (a type id does not start with `v:`, and `reach` returns first on that test). Control: with the function half removed (R2, equal to the T-OUT-18 state) 7 tests fail; the unmutated tree passes 60 of 60.
- Checks: rebased on main 29319c9d; five `scripts/gen-*.mjs --check` exit 0; no tracker edit on the branch; one full `pnpm check` on the rebased tree under load 20 to 36: exactly the 3 KNOWN-FAILURE evaluate-decision lines, plus one load-only unexpected failure in an untouched file, `packages/cli/test/analyze-lean-replay.test.ts` (`--root` lake test, `unavailable`), which passes alone (33 of 33) at load 8 (PROTOCOL 11.10). Not a clean exit 0 of the full gate; stated plainly.
- Gaps filed: none (the `dead-arrow-stored` over-caution is sound and pinned).
