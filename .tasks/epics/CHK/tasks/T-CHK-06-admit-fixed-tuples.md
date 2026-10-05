---
id: T-CHK-06
title: "Admit fixed tuples: optional, rest and variadic members refused by kind, and every tuple the translator now sees modelled or refused"
phase: CHK
lane: front
status: claimed
owner: impl-T-CHK-06
claimed_at: 2026-10-05T10:06:29Z
size: L
priority: critical-path
depends_on: [T-CHK-03, T-BLT-06, T-VAL-05, T-FLOW-05, T-P2-55]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/types.ts"
  - "packages/front/test/tuple-types.test.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/fixtures/tuple-types/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/tuples/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-206
decision: [D-09, D-10, D-11]
findings: [C09.2]
fulfils: [T-P0-67]
relates: []
---

# T-CHK-06 — Admit fixed tuples: optional, rest and variadic members refused by kind, and every tuple the translator now sees modelled or refused

## Goal
`mapTuple` maps a **fixed** tuple (every member `required`, as `adapter.tupleElements` decodes it from `ElementFlags`) to TSIR `tuple`. It refuses exactly the tuples with an `optional`, `rest` or `variadic` member, with `TSL-E115` naming the member's kind.

Every path by which a tuple-typed value newly reaches the translator is then either **modelled faithfully**, agreeing with Node on sample rows, or **refused** with a located translator code:
- element reads;
- tuple literals;
- `.length`;
- iteration;
- `Object.entries` pairs and `Map` entries;
- tuples in records, results and parameters.

The census, goldens and corpus are re-measured with every delta explained. This delivers T-P0-67's full acceptance (paired claim and merge, D-01 §3).

## Why
- **C09.2, the T-P0-67 half:** `mapTuple` refuses a member when `(flag & 0b11) !== 0`, commenting "rest (bit 0) and variadic (bit 1)". In `ElementFlags`, bit 0 is **Required** and bit 1 is **Optional** (Rest = 4, Variadic = 8). So every fixed tuple is refused as "rest or variadic" (`TSL-E115`), and the TSIR `tuple` type is effectively unreachable. That includes `(p: readonly [number, string]) => p[0]` and the lib's `readonly [string, V]` (the `Map` constructor's entries). T-CHK-03 already decodes by the enum; this task admits.
- **Why `critical-path`:** admitting tuples opens the translator to a type it has barely seen. An unaudited path is a silent mistranslation (a product read as a `List`). D-10 §7: "Admitting tuples before the translator is audited would open a soundness window on `main`", which is why this task follows T-OUT-01 (through T-FLOW-05) and the codec (T-VAL-05).
- **T-BLT-07/T-BLT-08 depend on this task.** `Map.new:entries` needs tuple-typed entries.

## Findings addressed
- **C09.2:** the `ElementFlags` misread, closed with its consequences audited.

## Decision
- **D-09 "T-P0-67 is absorbed by CHK":** the full acceptance, not only the decode:
  - a fixed tuple parameter maps to TSIR `tuple`;
  - optional/rest/variadic members are refused, naming the kind;
  - every fixed tuple that newly reaches the translator is modelled faithfully or refused;
  - Lean agrees with Node on sample rows;
  - the census is re-measured.
- **D-10 §7:** the split of D-09's CHK-02; this task owns T-P0-67 (`fulfils`). The order on `types.ts` is … → CHK-03 → **CHK-06**. On the goldens: … → BLT-06 → **CHK-06** → FLOW-11 → SRC-04. On the census: … → BLT-05 → **CHK-06** → FLOW-11 → SRC-04.
- **D-10 §6, the translator column:** … → T-VAL-05 → **T-CHK-06** → T-BLT-07 → T-FLOW-06 → …
- **D-10 §5:** "T-CHK-06 uses the existing `tuple` type". There is no TSIR schema change; spec 005 changes only where it documents which tuples reach TSIR.
- **D-01 §3 `fulfils`:** the claim commit also sets T-P0-67 to `claimed`, with the same owner. The reviewer re-runs T-P0-67's acceptance, and the merge sets both `done`, with a handoff entry in each.

## Read first
- `.plan/phases/P0-front-end/tasks/T-P0-67-tuple-element-flags.md`: its acceptance criteria, reproduced verbatim below.
- `packages/front/src/types.ts#mapTuple`, as T-CHK-03 left it, and `adapter.tupleElements` (T-CHK-01).
- **Translator:**
  - `packages/translate/src/types.ts:74` (`tuple` → right-nested `A × B`);
  - `packages/translate/src/expr.ts`:
    - the `field` case with `length` (`:657-690` on 87316129);
    - the `index` case and `emitIndex` (`:695`, `:1147`);
    - the `array` literal case (`:798`);
    - the `:1036` type walk;
  - `packages/translate/src/stmt.ts` (`forOf` emission, and the tuple-projection helper at `:519-523`);
  - `packages/translate/src/oracle.ts` / Lean codecs (T-VAL-05 renders tuple codecs from forms).
  
  Everything as T-OUT-01/T-FLOW-05/T-VAL-05 left it.
- **Front positions where tuple values arise:**
  - array literals contextually typed as tuples;
  - `Object.entries`/`Object.fromEntries`;
  - `Map#entries`/iteration/`Array.from(m)`/spread of a `Map`;
  - destructuring (refused today, `TSL-E230`; keep it so).
- `packages/tsir/test/support/positions.ts` (the position tables for the sweep) and `packages/translate/test/array-index-callbacks.test.ts` (the Node-vs-Lean pattern).
- `.plan/CONVENTIONS.md` §5 (translator refusal code block) and `spec/components/008-tsl-diagnostics.md`.

## Deliverables
- **`packages/front/src/types.ts#mapTuple`:**
  - all members `required` → `{ k: "tuple", elems, readonly: false }` (`readonly` as today; see Pitfalls);
  - any `optional`/`rest`/`variadic` member → `TSL-E115` "tuple with an optional member" / "…a rest member" / "…a variadic member" (the first offending member's kind, plus its index);
  - kinds undecodable → `TSL-E115` "tuple whose member kinds cannot be read". This replaces T-CHK-03's legacy element-wise fallback, since an unaudited reading is not admitted.
- **`packages/front/test/tuple-types.test.ts` and `packages/front/test/fixtures/tuple-types/{tsconfig.json,input.ts}`:** front mapping tests (Instruction 3).
- **`packages/translate/src/expr.ts` / `stmt.ts`:** each position of the audit table (Instruction 4) is either modelled (the Lean for a tuple is a right-nested product) or refused with a **located** translator code. Any new code is registered in `spec/components/008-tsl-diagnostics.md` (append-only).
- **`packages/translate/test/tuples.test.ts` and `packages/translate/test/fixtures/tuples/{tsconfig.json,input.ts}`:**
  - the Node-vs-Lean rows for every modelled position;
  - a refusal assertion for every refused one;
  - the position sweep over synthetic TSIR.
- **Regenerated, each delta listed in the handoff:**
  - `fixtures/golden/tsir/**` (`node --experimental-strip-types scripts/gen-tsir-goldens.mjs`; `manifest.json` is the fixtures/apps census);
  - `lean/TsLeanCorpus/**` (`node --experimental-strip-types scripts/gen-corpus-lean.mjs`);
  - `.reports/tsl/census/qadi.json` (`node scripts/tsl-census.mjs`).
- **`spec/components/005-tsir-v0.md`:** where it documents `tuple` reachability, it now reads "fixed tuples are mapped; optional/rest/variadic members are refused (TSL-E115)". The Change History carries the CCR reserved at claim.

## Interface
No new API. Behavioural contract:
```text
source tuple type            → TSIR
[A, B] / readonly [A, B]     → { k: "tuple", elems: [A', B'], readonly: false }
[A, B?] / [A, ...B[]] / [...T] → refused TSL-E115, naming optional / rest / variadic (and the member index)
```

## Instructions
1. **Claim, paired with T-P0-67** (D-01 §3). In one commit, under the lock:
   - this task and `.plan/phases/P0-front-end/tasks/T-P0-67-tuple-element-flags.md` both become `claimed` with the same owner;
   - reserve a CCR;
   - regenerate both trackers.
   
   Record the baselines: goldens report (`node --experimental-strip-types scripts/gen-tsir-goldens.mjs --report`), census (T-SRC-02 Instruction 1), and the list of `TSL-E115` occurrences in census and goldens.
2. **Write the failing front tests first.** `tuple-types.test.ts` on the fixture:
   - `(p: [number, string]) => p[0]` and `(p: readonly [number, string]) => p[0]` map `p` to TSIR `tuple` (fails on `main`: TSL-E115);
   - `[number, string?]`, `[number, ...string[]]` and a generic variadic `[...T]` (instantiated) are refused TSL-E115, naming `optional`, `rest` and `variadic` respectively;
   - a `Map<string, number>`'s `entries()` element type maps to `tuple [str, num]`.
3. **Implement `mapTuple`** per Deliverables, until the front tests pass.
4. **The translator audit.** For each position below, extract a fixture function that puts a tuple there, translate it, and decide:
   - **Modelled:** the emitted Lean elaborates, and a Node-vs-Lean row agrees.
   - **Refused:** a located translator refusal whose message names the position.

   | # | Position | Expected outcome |
   |---|---|---|
   | 1 | read `t[k]` with a literal in-range `k` | modelled: the projection of the right-nested product (`.1`, `.2.1`, …) |
   | 2 | read `t[i]` with a non-literal `i` | refused (heterogeneous element type) |
   | 3 | `t.length` | modelled: the constant `n` |
   | 4 | a tuple literal `[a, b]` where the contextual type is a tuple | modelled: `(a, b)`. A spread inside it is refused. |
   | 5 | a tuple parameter, result, local, and record field (types) | modelled (Lean `×`); the oracle codec round-trips (T-VAL-05) |
   | 6 | `for (const x of t)` over a tuple | refused, unless every element type is identical (then modelled as its `List`); decide and test both |
   | 7 | a tuple as the receiver of an array method (`t.map`, `t.includes`, …) | refused. The call form's precondition (T-BLT-06) or a translator refusal; name which. |
   | 8 | `Object.entries(o)` elements (`[string, V]`) read by `e[0]`/`e[1]` | modelled (positions 1 and 5) |
   | 9 | `for (const e of m)` / `m.entries()` / `[...m]` / `Array.from(m)` over a `Map` | modelled where T-BLT rows exist, else refused. Each case is listed. |
   | 10 | an interior write `t[0] = v` | stays refused TSL-E314 (R-InteriorAssignment); assert it |
   | 11 | destructuring `const [a, b] = t` | stays refused TSL-E230; assert it |
   | 12 | `t === u` on tuples | stays refused TSL-E303 (identity on non-primitives); assert it |
   | 13 | a thrown tuple | modelled through T-VAL-05's thrown-value codec; assert it |

   Any position not in the table that the sweep (Instruction 5) finds is added to it with a decision. Nothing tuple-typed may reach the emitter without a row.
5. **Tests** in `tuples.test.ts`:
   - (a) Node-vs-Lean rows for every modelled position. Import the fixture module, compute each expected value in Node, emit `#guard`s, and run `lean` from `support/lean-probe.ts`. Use at least three rows per position (empty, typical, boundary: `-0`/`NaN` members where numeric, a lone-surrogate string member).
   - (b) One assertion per refused position (code and message).
   - (c) The **tuple position sweep**: for every position of `packages/tsir/test/support/positions.ts`'s expression tables, a tuple-typed probe placed there is translated. The result is a successful emission that elaborates, or a located refusal, never an internal error and never an emission that fails to elaborate.
6. **Regenerate** the goldens, the corpus and the census. For every delta against the baselines, write one line in the handoff: declaration, old outcome, new outcome, and why (it newly extracts because its tuple is fixed, or it is refused with a new code at audit row N). Then run `pnpm ts-lean drt --profile pr` → exit 0. A newly extracted corpus function with tuple parameters must be "run", not "not run". If the DRT generator cannot produce tuples, record it as a residual finding for VAL-06 and name the function.
7. **Spec:** update spec 005 (reachability of `tuple`) and spec 008 (any new code), each with the CCR in its Change History.
8. **The corpus report digest.** If the corpus or extraction outcomes changed, `packages/cli/test/verify.test.ts` requires the regenerated digest (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`). It is in `touches`: a regenerated artifact (D-11), so it needs no ordering against the other tasks that regenerate it (T-CLAIM-02, T-VAL-05, …). Regenerate it after the TSIR and Lean generators and run the claims comparison (Acceptance, D-11 R3); the reviewer regenerates it again after rebasing (D-11 R4).
9. **T-P0-67's own acceptance** (reproduced below). Tick each item in both task files. Then `pnpm check` and hand off, with entries in both files.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/front/test/tuple-types.test.ts`;
  - `packages/translate/test/tuples.test.ts` (Node-vs-Lean, refusals, position sweep).
- **Deleted:** T-CHK-03's `types.test.ts` case "a fixed tuple is refused, naming T-CHK-06 …". It is waste once `tuple-types.test.ts` pins the admitted behaviour.
- **Kept unchanged (regression guards):**
  - `packages/translate/test/oracle.test.ts` (tuple codec);
  - `throw-values.test.ts`;
  - the TSL-E230, E303 and E314 refusal tests in front;
  - `pnpm ts-lean drt`.

## Acceptance criteria
T-P0-67's criteria, verbatim:
- [ ] a fixed tuple parameter is mapped to TSIR `tuple`; an optional / rest / variadic member is refused with a message naming it
- [ ] a front test that fails before the change; the emitted Lean for a tuple read elaborates and agrees with Node on a few rows
- [ ] census of `fixtures/apps` recorded; `pnpm check` exits 0

This task's criteria:
- [ ] The front mapping: `pnpm vitest run packages/front/test/tuple-types.test.ts` → all pass (the cases of Instruction 2); on `main` the `(p: [number, string])` case fails with TSL-E115 (recorded in the handoff).
- [ ] The translator audit is complete: every row of the Instruction 4 table has a decision recorded in the handoff, and `pnpm vitest run packages/translate/test/tuples.test.ts` → all pass, meaning:
  - every `#guard` holds (Node agreement);
  - every refused position has its located code;
  - the position sweep reports no internal error and no non-elaborating emission.
- [ ] No legacy reading remains: `rg -n "0b11|& 0b|elementFlags" packages/front/src/types.ts` → no match; `rg -n "T-CHK-06" packages/front/src` → no match (the T-CHK-03 interim message is gone).
- [ ] Re-measured and explained:
  - goldens `--check`, corpus `--check` and census reproduction → byte-identical to the committed regenerated files;
  - every delta against the claim baselines is listed with its reason;
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --report` is in the handoff (the fixtures/apps census).
- [ ] DRT clean: `pnpm ts-lean drt --profile pr` → exit 0.
- [ ] Spec updated with the CCR: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] Paired: T-P0-67 is `done` in the same merge commit, each file has a handoff entry pointing at the other, and `node .tasks/tracker.mjs` shows the ledger row with both `done`.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **A tuple is a product in Lean and an array in JavaScript.** A `List` operation applied to a product does not elaborate, but a projection with the wrong index does elaborate and is a silent mistranslation. Every modelled read needs a Node row that tells positions apart (distinct element values).
- **`readonly`:** TSIR `tuple.readonly` stays `false`, as `mapTuple` emits today. The translator and exactness ignore it (`exact.ts#typeKey`), writes are refused (TSL-E314), and the adapter's `tupleElements` does not expose the handle's `readonly` bit. If a reviewer wants it recorded, that needs an adapter query: file it as a finding, don't hand-read the handle.
- **The lone-surrogate and `-0` members** go through T-VAL-05's codecs. The Node rows must include them, or the codec path for tuple elements is untested.
- **Census staleness (T-P0-64):** compare against the claim-point run, not the committed file.
- **Refusing is always allowed; admitting needs evidence.** When in doubt about a position, refuse it with a located code and record it. Never ship an emission the sweep has not seen elaborate.

## Out of scope
- `Map.new:entries` and other constructor forms: T-BLT-08 (it depends on this task).
- DRT generator changes for tuples: T-VAL-06. If tuples are unsupported there, record a residual, don't fix it here.
- Recording `readonly` on TSIR tuples: a new finding if wanted, not this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
