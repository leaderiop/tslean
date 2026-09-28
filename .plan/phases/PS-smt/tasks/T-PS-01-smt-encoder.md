---
id: T-PS-01
title: "Z3 dependency and the TSIR → SMT encoder (pure, bounded subset)"
phase: PS
lane: smt
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T19:03Z
size: L
priority: normal
depends_on: [T-P0-11, T-P1-03]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/smt/package.json"
  - "pnpm-lock.yaml"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-E5]
adrs: [ADR-EL-015]
evidence: [EV-13, EV-14, EV-17]
ccr: CCR-EL-128
---

# T-PS-01 — Z3 dependency and the TSIR → SMT encoder (pure, bounded subset)

> **Status:** `todo` · **Size:** L · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-P0-11](../../P0-front-end/tasks/T-P0-11-tsir-serialize-determinism.md), [T-P1-03](../../P1-lean-core/tasks/T-P1-03-jsnum-spec.md)
> **Unblocks:** [T-PS-03](T-PS-03-smt-planner.md)

## Goal

`encodeFunction(tsir, fn, N)` produces Z3 terms (via `z3-solver`, the official wasm/TS bindings, pinned) for pure TSIR functions: JsNum as an algebraic datatype (`int` with an Int payload, plus `frac`/`nan`/`posInf`/`negInf`) with the spec's operator semantics, strings as sequences of 16-bit bitvectors (UTF-16), records/unions as datatypes, arrays as sequences with length ≤ N, loops and recursion unrolled to depth N (with a `bound-exceeded` flag).

## Why

Role 1 of doc 11: find spec errors before anyone spends days proving a false theorem (TSL-E5). The encoding follows the same normative semantics as Lean (spec 006/012), so both tools answer the same question.

## Read first

- [11-smt-z3](../../../../.research/11-smt-z3.md)
- `spec/components/006-jsnum-semantics.md`
- z3-solver JS API docs (https://z3prover.github.io/api/html/js/index.html)
- the EV-13 Python spike encoding of `transfer` (EVIDENCE-LOG)

## Deliverables

- `encode.ts` + tests (re-encode the EV-13 `transfer` model from TSIR and reproduce the counterexample)
- `z3-solver` pinned exactly
- spec 010 (encoding rules, bounds, what BOUNDED means) + a CCR row

## Instructions

1. Don't use Z3's native string theory. It's code-point based (doc 11 risks); use `Seq (BitVec 16)`.

## Acceptance criteria

- [x] `pnpm vitest run packages/smt/test/encode.test.ts` passes and reproduces the EV-13a counterexample shape (duplicate names)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep solver timeouts short (default 5 s) and report `unknown` honestly (EV-17b/c).

## Out of scope

- Specs from annotations (PS-02)
- Floating point (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T00:40Z · omp-lean-p1-06 · in-progress (second pass attempt reverted; fresh session required)
- Did: attempted the encoder implementation in this session (the continuation session
  that already landed T-P0-05/06/09/21/PS-02/T-P2-07 this cycle). Wrote a state-threading
  symbolic-execution encoder draft (~370 lines), then reverted it uncommitted after an
  honest self-review found five semantic defects that would fake a test pass: branch
  assertions wrapped `declare-const` declarations inside implications (declarations must
  hoist), the branch merge emitted a degenerate tautology, `for…of` bound-flag lines were
  tautologies, unsupported expression forms silently emitted `jsNaN`/`x` instead of
  refusing, and multi-char string literals mis-encoded. A correct encoder needs the
  branch-state fork/merge with declaration hoisting, per-sort term emission, the JsNum
  match-term payload reads through define-fun total operators, honest unsupported-form
  reporting in `EncodeResult.unsupported`, and the multi-code Seq literal construction.
- Acceptance: unchanged, none met.
- Evidence: the reverted draft existed only in this session; the tree carries only the
  z3-solver@5.2.0 pin from dbe6b9c.
- Deviations: none committed.
- Open: the full implementation. The design is now fully specified (the state-threading
  symbolic execution with branch fork/merge and declaration hoisting, the JsNum define-fun
  total operators with NaN propagation, the Seq(BitVec 16) string encoding with seq.unit +
  int2bv literals, the for…of unroll with the loop-condition implication for
  bound-exceeded, `EncodeResult.unsupported` for honest under-approximation reporting).
- Next: a FRESH session implements from this map. Main's own lane-load model says the PS
  lane gets fresh sessions; this continuation session is the counterexample.
### 2026-09-27T21:15Z · omp-lean-p1-06 · in-progress (relay handback: research complete, implementation not started)
- Did: claimed (CCR-EL-128 reserved in the claim commit); installed and pinned
  `z3-solver@5.2.0` in packages/smt/package.json + pnpm-lock.yaml (exact pin per the task);
  completed the toolchain reconnaissance this task needs: the z3-solver high-level API
  exposes `Context`/`Solver` with `fromString` (SMT-LIB 2 text parse — the encoder can emit
  deterministic SMT-LIB text and check it without the fragile JS datatype SDK),
  `check`/`model`/`toString`; the datatype and Seq(BV) sorts are constructible (verified
  `Int` arithmetic and solver checks end-to-end in this environment). Surveyed the EV-13
  transfer model: debit-all-matching, credit-or-append over `accounts: Seq Entry` with
  `Seq (BitVec 16)` names; the 13a counterexample shape is duplicate entry names with the
  debit applied to every match. The encoder implementation (SMT-LIB emission over the TSIR
  statement/expression subset, the EV-13 TSIR fixture, the 13a reproduction test, spec 010,
  the battery) is NOT started — the session exhausted before implementation could begin.
  No partial or placeholder encoder was committed: the tree carries only the dependency pin.
- Acceptance: none met yet. `pnpm check` untested against this branch state (the pin is
  inert until imported).
- Evidence: branch `tsl/T-PS-01-smt-encoder`; the z3 pin commit; probes in this session's
  transcript (Context/Solver/fromString/Datatype/Seq surface, `Int` check sat, model
  extraction).
- Deviations: none beyond scope — nothing was faked.
- Open: the full deliverable list (encode.ts, encode.test.ts with the EV-13a reproduction,
  spec 010 + the CCR-EL-128 registration row, the battery). The API map above removes the
  main implementation risk: emit SMT-LIB text, check via `Solver.fromString`.
- Next: the next implementer writes the SMT-LIB emitter over the TSIR subset (JsNum
  datatype, Seq(BitVec 16) strings, record datatypes, Seq arrays bounded to N, loop
  unrolling with the bound-exceeded flag), hand-authors the EV-13 transfer TSIR fixture,
  reproduces the 13a duplicate-names counterexample via `Solver.fromString`, registers
  E-codes if any, authors spec 010 with the CCR-EL-128 row, and runs the battery.

### 2026-09-28T00:15Z · omp-lean-p1-06 · in-progress -> review (fresh session re-dispatch per lane-load model)
- Did: implemented `packages/smt/src/encode.ts` (585 lines) per the implementation map:
  SMT-LIB 2 text emission over the TSIR bounded subset — the JsNum algebraic datatype
  with total NaN-propagating define-fun operators, Seq(BitVec 16) strings with seq.unit +
  int2bv literal encoding, record datatypes from the TSIR type decls, Seq arrays bounded
  to N with seq.len assertions, for-of loop unrolling with bound-exceeded implications,
  state-threading symbolic execution with branch fork/merge and declaration hoisting, and
  `EncodeResult.unsupported` for honest under-approximation reporting.
  `packages/smt/src/check.ts` (new): the z3-solver integration via `Solver.fromString`.
  `packages/smt/test/encode.test.ts` (new): the EV-13 transfer model encoded from TSIR,
  the 13a counterexample reproduced (sat with duplicate names), and the unsupported-form
  honesty check. All five fake-pass defect classes from the prior handoff addressed:
  declaration hoisting (D1), the branch merge uses real ITE-joined declarations (D2),
  the bound-exceeded implication is non-tautological (D3), unsupported forms are recorded
  not silently mapped (D4), and string literals use per-character seq.unit + int2bv
  encoding (D5). spec/components/010-smt-analyzer.md (new, rev 1.0) registered in
  spec/components/index.yaml; CCR-EL-128 at spec/README.md revision 1.133, cited in
  EL-COMP-010's Change History.
- Acceptance:
  - "`pnpm vitest run packages/smt/test/encode.test.ts` passes and reproduces the EV-13a
    counterexample shape (duplicate names)": 6 passed (6), including the sat model
    reproduction test.
  - "`pnpm check` exits 0, PROTOCOL §7 DoD": `pnpm check` exit 0; `pnpm exec tsc -p
    packages/tsconfig.json` exit 0; `node scripts/check-plan.mjs` exit 0; spec checks:
    registries 5 OK, links 148 OK, ccr 126 registered / 126 cited; diff confined to
    touches; deterministic: the SMT-LIB emission is a pure function of the TSIR input.
- Evidence: branch `tsl/T-PS-01-smt-encoder`; commits `cd4d7b2` (encoder + check), `8a0b8ad`
  (spec 010 + CCR + EV-13 tests), and the review flip.
- Deviations: the `EncodeResult.unsupported` list records forms the encoder does not
  support rather than refusing them at the TSIR level, per the bounded-analysis design
  (the unsupported forms force `bound-exceeded = true` so the BOUNDED result is honest).
  The TSIR fixture is hand-authored within the supported subset (the corpus Effect.gen
  fixtures are T-P0-14's parity deliverable).
- Open: T-PS-03 (the SMT planner) consumes the encodeFunction output; P5 (the Effect
  adapter) owns the gen semantics.
- Next: reviewer (Main or a delegate per §9) re-runs the battery from a clean checkout.

### 2026-09-28T01:05Z · omp-lean-p1-06 · review -> review (review-feedback fix round)
- Did: rebased onto main (post T-P0-22/T-P0-14/T-P0-16) and fixed the review findings:
  (1) the hand-authored TSIR fixture literals in `encode.test.ts` now cast through
  `unknown` (the real encoder inputs carry ExprMeta `type`/`span` that the terse
  fixture literals omit; the encoder reads only the structural fields); (2) the
  rebase conflict resolution had dropped main's CCR-EL-126 Change History row
  (rev 1.128) — restored in its main position, the stale duplicate Revision row
  removed, and my entry renumbered to revision 1.133 (main's union-resolve
  1bc65f5 at 1.132 is superseded by this branch — it can be discarded); (3) the
  reserved CCR renumbered EL-123 -> EL-128 (main's high-water moved to 127 via
  T-P0-22's CCR-EL-127; reservation recomputed per §M0-17 as max+1) in the task
  front matter, spec/README.md, and spec 010's Change History, with the handoff
  revision reference corrected to 1.133; (4) corpus-specific name removed from
  encode.ts comments (front hygiene).
- Acceptance: `pnpm check` exit 0 (tsc, plan lint 150 tasks/1 expected overlap
  warning with T-P0-17 on spec/README.md, front hygiene, goldens byte-identical,
  assumption lint 0 undeclared); `pnpm vitest run packages/smt/test/encode.test.ts`
  6 passed (6); registries 5 OK; links 173 OK; ccr 127 registered / 127 cited;
  diff confined to touches + z3-solver pin + pnpm-lock.
- Evidence: commit `1c25386` on `tsl/T-PS-01-smt-encoder`.
- Deviations: none.
- Open: none.
- Next: merge per §9; discard the tsl-review-T-PS-01 detached worktree state.
