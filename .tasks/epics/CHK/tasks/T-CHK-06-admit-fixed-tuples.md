---
id: T-CHK-06
title: "Admit fixed tuples: optional, rest and variadic members refused by kind, and every tuple the translator now sees modelled or refused"
phase: CHK
lane: front
status: done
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
  - "packages/translate/src/convert.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "vitest.config.ts"
  - "spec/README.md"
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
- [x] a fixed tuple parameter is mapped to TSIR `tuple`; an optional / rest / variadic member is refused with a message naming it
- [x] a front test that fails before the change; the emitted Lean for a tuple read elaborates and agrees with Node on a few rows
- [x] census of `fixtures/apps` recorded; `pnpm check` exits 0

This task's criteria:
- [x] The front mapping: `pnpm vitest run packages/front/test/tuple-types.test.ts` → all pass (the cases of Instruction 2); on `main` the `(p: [number, string])` case fails with TSL-E115 (recorded in the handoff).
- [x] The translator audit is complete: every row of the Instruction 4 table has a decision recorded in the handoff, and `pnpm vitest run packages/translate/test/tuples.test.ts` → all pass, meaning:
  - every `#guard` holds (Node agreement);
  - every refused position has its located code;
  - the position sweep reports no internal error and no non-elaborating emission.
- [x] No legacy reading remains: `rg -n "0b11|& 0b|elementFlags" packages/front/src/types.ts` → no match; `rg -n "T-CHK-06" packages/front/src` → no match (the T-CHK-03 interim message is gone).
- [x] Re-measured and explained:
  - goldens `--check`, corpus `--check` and census reproduction → byte-identical to the committed regenerated files;
  - every delta against the claim baselines is listed with its reason;
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --report` is in the handoff (the fixtures/apps census).
- [x] DRT clean: `pnpm ts-lean drt --profile pr` → exit 0.
- [x] Spec updated with the CCR: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [x] Paired: T-P0-67 is `done` in the same merge commit, each file has a handoff entry pointing at the other, and `node .tasks/tracker.mjs` shows the ledger row with both `done`.
- [x] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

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

### 2026-10-05T12:55Z · impl-T-CHK-06 · claimed → review
- Did: paired with T-P0-67 (claimed in e55b876a, same owner; its handoff entry points here). `packages/front/src/types.ts#mapTuple` reads the decoded `TupleElementKind` of every member (T-CHK-01): all `required` maps to `{ k: "tuple", elems, readonly: false }`; the FIRST optional/rest/variadic member is refused `TSL-E115` as `tuple with an optional|a rest|a variadic member (member index i)`; kinds the adapter cannot read are refused `tuple whose member kinds cannot be read` (the T-CHK-03 legacy element-wise fallback and its "admitted by T-CHK-06" message are gone). Translator (`packages/translate/src/expr.ts`; `convert.ts` one line): a tuple is the right-nested product (a one-member tuple is its member). Modelled: read at a literal in-range index (`p.1`, `p.2.1`, `p.2.2`, shared `tupleProjection`, also used by `stmt.ts`), `.length` (the arity), tuple literals under a tuple type, and every position that only moves the value (parameter, result, local, record field, list member, option member, loop-carried local, lambda result, thrown value). Everything else a tuple can meet is a located `TSL-E500` (no new code). Front: a tuple-typed REST parameter of a declaration or a lambda is refused `TSL-E230` (deviation 2). Tests: `packages/front/test/tuple-types.test.ts` (+ fixture), `packages/translate/test/tuples.test.ts` (+ fixtures `input.ts` modelled, `refused.ts` refused); five existing front tests that pinned the old over-refusal were updated (deviation 4); T-CHK-03's "a fixed tuple is refused, naming T-CHK-06" case in `types.test.ts` is deleted, its sibling reworded. Spec 005 rev 1.16, 008 rev 1.34, README rev 1.204 (CCR-EL-206; spec checks exit 0).
- Audit decisions (Instruction 4), row by row, each with its test in `tuples.test.ts`:
  1. read `t[k]`, literal in-range `k`: MODELLED (projection); rows over 2-, 3-, 4-tuples, nested tuples, aliases, `const s = p[1]`, inside `?:` and `&&`; `-0` reads member 0. Out of range, negative, fractional, NaN, string literal: refused E500 (unit test).
  2. read `t[i]`, computed: REFUSED E500 (`dynamicIndex`).
  3. `t.length`: MODELLED (the constant `n`; 1-, 2-, 3-tuples, alias). `t?.length`, `t?.[0]`: REFUSED E500 (a tuple behind an option is not read). Any other member (`.foo`, `.map` as a value): REFUSED E500.
  4. tuple literal under a tuple type: MODELLED `(a, b)`, nested, single, in a record field, in a lambda, with an option member (`[c ? a : undefined, "x"]`) and a record member; a spread inside it: REFUSED E500 (`spreadIntoTuple`).
  5. parameter, result, local, record field (types): MODELLED, rows for each; codec round trip is T-VAL-05's (`oracle.test.ts` unchanged, green) and `Box` gets a codec in the fixture module (elaborates).
  6. `for (const x of t)`: DECIDED refused for ANY tuple, homogeneous or not (no list model of a product; the homogeneous one is `homogeneousForOf`, E500 from `iterableList`; the mixed one is refused earlier by the front, E103). Both asserted.
  7. tuple as the receiver of an array method: REFUSED by a translator refusal (E500 "on a tuple receiver") for both a library row (`tupleMap`) and an external (`tupleIncludes`, `.at`, `.join`); the T-BLT-06 form precondition does not apply (the front selects the same rows for a tuple receiver). Added by the audit: `xs.flat()` over tuple elements (flattens the tuples in JavaScript, the row takes `List (List a)`) and `xs.concat(t)` with a tuple argument at the library row: REFUSED E500; the front's own `includes`/`indexOf`/`find(x => x === t)`/`sort()` over tuple elements stay refused E304/E303/E313. `concat(t)` as written in source is the opaque external (elaborates).
  8. `Object.entries(o)` elements: MODELLED as a projection of the pair; `Object.entries` itself has no row, so the pairs come from the opaque external `ext_es_ObjectConstructor_entries` (only under `//@ exact` and an index-signature parameter; otherwise E305/E100/E106): the emitted Lean elaborates (guard: `e.2`, `e.1`) but no Node value can be compared, so the Node rows for pair reads use a list-of-tuples parameter (`listOfPairs`, `pairsToLabels`).
  9. Map: `for (e of m)` REFUSED E500; `m.entries()` REFUSED by the front E118 (MapIterator, recursive type); `[...m]` REFUSED E512 (no Map to array-of-tuples conversion); `Array.from(m)` is the opaque external (elaborates, listed, no value row); `m.get(k)` of a map with tuple values: external, elaborates (`lookupPair`); a tuple as a Set element or Map key: front E304/E113.
  10. `t[0] = v`: stays E314 (front, asserted). The translator's own `placeText` refusal (E500) is asserted on synthetic TSIR.
  11. `const [a, b] = t`: stays E230 (asserted).
  12. `t === u`: stays E303 in the front (asserted); the translator now also refuses `eq` over tuples E500 (defence for the sweep).
  13. a thrown tuple: MODELLED through T-VAL-05's codec; Node rows compare the thrown value's JSON (`pairThrower`: thrown for 101 and 1000, returned for 100, 0, -5, NaN).
  Added by the audit: a tuple passed where an array is declared, `[...t]`, a tuple widened member by member: E512 (no conversion; no tuple-to-tuple conversion exists); `"x" + t`: E500; `{ ...t }`: front E104, translator E500 on synthetic TSIR; `Math.max(...t)`: front E214; recursive tuple type: front E118; a tuple-typed rest parameter: front E230.
- Position sweep (Instruction 5c): `tuples.test.ts` has one host per path of `positions.ts`'s `fieldPositions` (61 paths; the test fails when the sets differ). 55 paths hold a WELL-TYPED tuple probe: 41 emit and all 41 elaborate together in one Lean file; 14 are refused with a located code (E500 x13, E512 x1). 6 paths cannot hold a tuple (a tuple is not an index and not a number): listed with the reason, not run.
- Acceptance:
  - `pnpm vitest run packages/front/test/tuple-types.test.ts` on the claim state (before mapTuple): exit 1, 12 of 13 failed, e.g. `(p: [number, string]) => p[0]` gave TSL-E115 "tuple types are admitted by T-CHK-06 (members: required, required)"; after: exit 0, 15 passed.
  - `pnpm vitest run packages/translate/test/tuples.test.ts`: exit 0, 13 passed (real `lean`: more than 300 `#guard`s of the modelled rows, plus 6 thrown-tuple rows, the 41-function sweep file and the refused-module file all elaborate; three control rows fail as they must).
  - `rg -n "0b11|& 0b|elementFlags" packages/front/src/types.ts` exit 1 (no match); `rg -n "T-CHK-06" packages/front/src` exit 1 (no match).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `--report` identical to the claim-state report (below); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (129 byte-identical); `node scripts/tsl-census.mjs` exit 0, `qadi.json` byte-identical (`cmp`) to the claim-state run in a clean worktree at e55b876a and to the committed file.
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (verdict pass); the digest file did not change (empty claims-part diff, empty `git diff`). `pnpm ts-lean drt --profile pr` exit 0 (PASS, 16 603 cases; `divergences.json` only differs in its `profile` field, restored).
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0.
  - `pnpm check` (the diff touches `vitest.config.ts`): exit 0 on tree b23667a2 (the final code tree), exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), 237 files passed, 1 failed (the known differential), 7714 tests passed, 3 failed (the three known).
- Deltas against the claim baselines: NONE. Goldens report (diff empty), census (`cmp` equal), Lean corpus and digest (byte-identical). `TSL-E115` occurrences at the claim point: 0 in the census `qadi.json`, 0 in the goldens report (fixtures/apps), so no declaration changed outcome and no corpus function with a tuple parameter was newly extracted (nothing to run or not run in the DRT). The goldens report (`gen-tsir-goldens.mjs --report`, 47 rows, unchanged) is the fixtures/apps census: 22 files "all declarations extracted", the others refused with E400/E101/E103/E106/E108/E118/E122/E208/E107/E110/E313 (no E115).
- Tree: b23667a2d7eab04c9091d97220f31755a1681881 (code commit 62e8989f); base: e55b876a (claim) on main e265c240 at worktree creation (main has moved; the reviewer rebases and regenerates, D-11 R4).
- Baseline-only: no. The task adds behaviour and tests (PROTOCOL §7).
- Probes (mutations; run `tuples.test.ts` + `tuple-types.test.ts`): 26 mutants, all KILLED (two after adding a test, see below). mapTuple: admit unless rest, offender index 0 missed (`> 0`), unreadable kinds admitted (killed by the stubbed-adapter test; the `lower-panic` contained-panic sweep does NOT kill it because `certain` refuses on a panic itself, so the typed-miss branch is only reachable by stubbing); rest-tuple parameter refusal off (declaration, lambda). Translator: projection `.1`/non-last swapped, depth off by one, `length` + 1, literal members reversed, fractional / upper-bound / negative index not refused, libCall / extCall tuple-receiver guards off, `eq` guard off, `flat` guard off, `concat` guard off, spreadUpdate / spreadMerge / `_tag` / non-`length` member / optional-chain guards off, `declaredIndexKeepsOption` tuple exception off (Lean guard fails: the `let` keeps an Option), tuple-read dispatch off, `isMonadic` tuple branch off, spread-in-literal guard off. Two mutants (`_tag` guard, non-`length` member) first survived; the test "a member a tuple does not have, and a `_tag` test of a tuple, are refused" was added and both are killed.
- Regenerated artifacts: unchanged (goldens, corpus, digest, census). Claims-part diff of the digest: empty.
- Flakes: none seen. Load 10-18 during the runs.
- Evidence: commit 62e8989f; `/private/tmp/.../scratchpad/chk06/` (claim-state goldens report and `qadi.json`, mutation log).
- Deviations:
  1. Files edited outside `touches`: `vitest.config.ts` (one line, `tuples.test.ts` in `SPAWNING_TESTS`, rule (d)); `packages/front/src/lower/{context,expr,module}.ts` (deviation 2); `packages/translate/src/convert.ts` (one line, `declaredIndexKeepsOption`); `packages/front/test/{adapter-effect,block-lambda,call-flows,lower-panic,ownership-exact}.test.ts` and `fixtures/panic/schemas.ts` (covered by T-P0-67's `packages/front/test/**`); `spec/README.md` (the CCR cell, §8). I did NOT add them to the front matter: `vitest.config.ts` overlaps open T-FLOW-19 and `lower/module.ts` overlaps open T-CHK-19, and V8 would then fail step 10 on main until the plan orders them. Accepted pending the planner: order T-CHK-19 and T-FLOW-19 after this task (the edits are a one-line append and three small guards; rebase conflicts are trivial).
  2. A tuple-typed REST parameter (`(...a: [number, string]) => …`, declaration or lambda) is refused `TSL-E230` in the front. Before this task the type mapper refused it by accident (every fixed tuple was E115); admitting tuples would have turned it into one tuple-typed parameter, and a call passes the members as separate arguments (DRT would drive it with one array). Callers of a refused function are E217. Array-typed rest parameters are untouched (pre-existing, see Open).
  3. Empty tuple `[]` stays refused (`tuple without element types`, E115): the branch existed; the product of zero members has no Lean type here (`leanType` prints `Unit` for a hand-built one). Not modelled, listed.
  4. Five front tests pinned the old behaviour and were updated: `adapter-effect` (`Effect.all` over a tuple: `allRow` now extracts), `block-lambda` (title only; still refused), `call-flows` (`mapFromMap`: "parameter type tuple", the target is now the whole tuple), `ownership-exact` x2 (`Object.entries` over the result and `Object.fromEntries`: E115 became E305, the exactness refusal that was behind it), `lower-panic` (`useTup` is now extracted; `useOptTup` added so a refused tuple stays under the panic sweep).
- Open (gaps; a filer files them on main):
  1. `packages/tsir/src/flows.ts` `placeType`: an index PLACE into a heterogeneous tuple with a non-literal index is `internal(...)` (an internal error from `translate()`); unreachable from source (TypeScript rejects it, the front refuses E314) but it is the one internal error a synthetic TSIR can still reach; needs a tsir change (out of touches).
  2. Rest parameters typed by an ARRAY (`...xs: number[]`) are extracted as a function of one list parameter and their callers refused E512 (checked: `callRestArray`); DRT would call them with one array argument. Pre-existing, found while auditing the tuple rest case.
  3. Emitter, not tuple-specific, seen on synthetic TSIR: a `switch` with only a `default` clause emits a dangling `else`; a pure expression statement as the whole body of an `if` branch with an `else` also leaves a body that ends in a `let`. Not reproduced from TypeScript source; worth a probe.
  4. `describeType` (`packages/front/src/ownership/exact.ts`) prints `tuple` for a tuple: the T-P3-15 messages now say "into its parameter type tuple at `[].[]`" where they named the member type before (`Len`). Cosmetic; a `[string, Len]` rendering needs a one-case edit outside `touches`.
  5. T-VAL-05's `throw-values` fixture/test still say "a tuple is refused by the front end until T-CHK-06" (comments, and a hand-built TSIR test of the tuple codec); they are accurate no longer. `pairThrower` here is the source-level row.
  6. No tuple-to-tuple conversion (a tuple widened member by member is E512) and no model of `Object.entries`/`Array.from(map)`/`Map#entries` values: T-BLT-07/T-BLT-08 can build on the tuple type; the translator audit table above is their precondition list.
  7. DRT: `arbitrary.ts` already generates tuples; no corpus function takes one, so no residual for VAL-06.
  8. `tsl-census.mjs` (run twice: claim-state worktree and this branch) rewrote the per-file cache entries `../qadi/node_modules/.cache/tsl-census/*.json` (42 files modified within the hour); nothing else under `../qadi` (its `git status` is unchanged: `.agents/`, `.reports/`, `LLMS.md` untracked before).
- Next: T-BLT-07/T-BLT-08 (the `Map` constructor's entries) start from "a tuple type is mapped; the entries of a Map are an array-of-tuples conversion with no model" (E512 today); after rebasing, regenerate goldens, corpus, digest in D-11 order and run DRT pr then nightly last.

### 2026-10-05T13:45Z · reviewer-T-CHK-06 · review → in-progress (CHANGES REQUESTED)
- Verdict: **changes requested** (one source-reachable soundness-bar defect, two untested load-bearing guards, one low item). No merge. The branch was rebased onto main 779dbe60 by the reviewer (one conflict, `spec/README.md`: kept both Change History entries, this task is now revision 1.205 above T-CLAIM-02's 1.204; the code commit is now 124e5a09, the old 62e8989f is superseded); the `touches` amendment and the T-CHK-19 ordering edge are committed by the reviewer (below). Re-run on the rebased tree: goldens, corpus and `verify --gate` regenerated in D-11 order, no file changed, claims part of the digest identical to main; `check-plan` exit 0, spec checks exit 0.
- Re-run (real exit codes; all on the pre-rebase tree 8c4eac97 unless marked): `pnpm vitest run packages/front/test/tuple-types.test.ts` 0 (15 passed); `pnpm vitest run packages/translate/test/tuples.test.ts` 0 (13 passed); `rg` legacy-reading checks 1 and 1 (no match, as required); `gen-tsir-goldens --check` 0 (48), `gen-corpus-lean --check` 0 (129), `gen-loop-examples --check` 0, `gen-lean-grids --check` 0, `gen-lean-tokens --check` 0; `gen-tsir-goldens --report` diff against clean main = empty (47 rows, no E115); `node scripts/tsl-census.mjs` 0 on the branch and on a clean main worktree, `cmp` of the two `qadi.json` = identical, and identical to the committed file; `pnpm ts-lean verify --gate ...` 0 (verdict pass, digest unchanged); `pnpm vitest run packages/cli/test/verify.test.ts` 0 (13 passed); `pnpm ts-lean drt --profile pr` 0 (PASS, 16603 cases; `divergences.json` `profile` field restored); spec checks 0; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `pnpm vitest run packages/front packages/translate packages/tsir tests/vitest-projects.test.ts` 0 (139 files, 6369 passed). The full `pnpm check` was NOT run (not an approve; PROTOCOL §9 step 5). DRT nightly not run (no approve).
- `../qadi` writes: the census rewrote exactly the 42 per-file cache entries `../qadi/node_modules/.cache/tsl-census/*.json` (twice: branch run and clean-main run); nothing else; `git status` of `../qadi` identical before and after (known T-TRK-16).
- Independent probes (~300 TypeScript functions in 6 throwaway fixtures, since removed; ~950 Node-vs-Lean `#guard` rows in the real compiler): types (optional, rest, leading rest, variadic, named, named-optional, alias, generic alias, `Parameters<>`, `ReturnType<>`, spread-normalised `[...[A, B]]`, union and intersection of tuples, `as const`, empty tuple, void/undefined/bigint/literal members, nested, one-member): all admitted shapes are right and every other is refused by kind. Translator rows that PASSED against Node: literal reads (including `0x1`, `1e0`, nested, alias, left- and right-nested products), `.length`, literals under tuple/alias/union contexts (`c ? [1,"a"] : undefined`, `?? [9,"z"]`), reassigned and loop-carried tuples, lists of tuples through map/filter/concat/spread/sort/reduce/find/every, tuple members that are options/records/arrays, throw order of `[thr(a), thr(b)]`, ternary tuple reads, switch/while/do/labelled loops, ONE-MEMBER-TUPLE truthiness, `!`, `||`, `&&`, `??`, `=== undefined`, `typeof` (a one-member tuple is its member in Lean: all agree with Node), `Object.entries`/Map rows as listed. Refused (located, not silent): computed/const/string/sum/cast index, `t?.[k]`, `r?.pair[k]`, `r?.pair.length`, spread calls `g(...t)`, `Object.is`, `typeof t` as a string, `Array.isArray`, `${t}`, `toString`, `slice`, `as number[]`, rest-parameter tuples in every spelling (declaration, `const f = (...a: P)`, function expression, local, lambda, `Parameters<>` alias, readonly, one-member, optional, nested lambda): all E230/E115/E232/E214.
- Findings (the checklist for the next round; each needs a test that fails first):
  - [x] **F1 (blocking, source-reachable, "never an emission that fails to elaborate", Pitfalls: "never ship an emission the sweep has not seen elaborate"): a NARROWED read of an optional tuple member emits ill-typed Lean.** `export function f(r: [number | undefined, string]): number { return r[0] === undefined ? -2 : r[0] }`, `if (r[1] !== undefined) { return r[1] }` (r: `[string, number | undefined]`), `if (r[1] === undefined) return 0; return r[1].length` (string member), `... return r[1].a` (record member), `... return r[1][0]` (tuple member), `[number | undefined]` (one member: `p[0] === undefined ? -2 : p[0]`), and `const k = r[1]` after the guard are all extracted and emitted, and Lean rejects them (`Application type mismatch ... Option JsNum but is expected JsNum`; `Invalid field a ... Option.a`). The array and record analogues elaborate (`xs[0] === undefined ? -2 : xs[0]` and `r.x === undefined ? -2 : r.x` unwrap with `.getDM (NARROW_FAIL)`: `emitIndex` `unwrap`, and the `field` case's `isOptionFieldOf ... && !isOptionType(expr.type)`), but `emitTupleRead` ignores the node's narrowed type: it returns the raw projection whose Lean type is `Option α` while the node says `α`. Fix: in `emitTupleRead`, when the member type (looking through aliases) is an option and `expr.type` is neither option nor nil, bind the projection through `.getDM (NARROW_FAIL)` like the field case (and make `isMonadic`'s tuple branch return true in exactly that case), or refuse E500; then add fixture functions and Node rows for each shape above (including the one-member form and a nested `p[1][0]` after a guard), a sweep host, and a `#guard` that `r[0] === undefined` and `NaN`/`-0` members agree. Repro files are in the reviewer's scratchpad (`.tmp/probes/` of the worktree, untracked).
  - [x] **F2 (soundness, untested guard): `expr.obj.type.k === "option"` in the `field` tuple case.** Mutant "remove it" SURVIVES the whole suite and then `r?.pair.length` (r: `{ pair: [number, string] } | undefined`), `r?.a.pair.length` and `r?.[0]?.pair.length` are extracted and EMITTED as the constant arity, a silent wrong value when `r` is undefined (JavaScript: `undefined`; Lean: 2). The current code refuses them; nothing pins it. Add the three functions to `refused.ts`/`REFUSALS` (translator E500, "of an optional tuple"), plus `r?.pair[0]`.
  - [x] **F3 (untested ordering): evaluation order of the members of a tuple literal.** Mutant "reverse the member bindings in `emitTupleLiteral`" SURVIVES; it is killed by `[thr(a), thr(b)]` rows where both throw different values and by `[c ? thr(a) : 0, c ? 0 : thr(a)]` (Node throws the first member's value). Add both as modelled rows with thrown-JSON comparison (the `thrownGuards` pattern).
  - [x] **F4 (low; synthetic TSIR only, the front never emits alias decls): alias awareness is inconsistent.** `emitIndex`/`tupleOf`/`receiverTuple` look through aliases, but `isMonadic`'s tuple branch and `convert.ts#declaredIndexKeepsOption` test `arr.type.k === "tuple"`. A `ref` to an `alias` of a tuple: `let s = t[1]` emits `let s := t.2` then `s.getDM` (does not elaborate). Make both alias-aware (they need the declaration table; if that is not reachable from `declaredIndexKeepsOption`, say so and keep the sweep's note), or refuse an alias-typed tuple read, and add a synthetic case to the sweep.
  - [x] **F5 (plan hygiene, done by the reviewer, PROTOCOL §6.3): `touches` amended** with `packages/translate/src/convert.ts`, `packages/front/src/lower/{context,expr,module}.ts`, `vitest.config.ts`, `spec/README.md` (the front tests are covered by T-P0-67's `packages/front/test/**`). Experiment on a clean main worktree: V8 reports exactly one unordered overlap, with T-CHK-19 on `packages/front/src/lower/module.ts` (T-FLOW-19 is merged, so `vitest.config.ts` no longer conflicts; `convert.ts`, `context.ts`, `expr.ts` have no open overlap; `spec/README.md` is append-only). The fix is the ordering edge `T-CHK-19.depends_on += T-CHK-06` (T-CHK-19 is `todo`, it already depends on T-P0-67, and this task precedes it), committed in `.tasks/epics/CHK/tasks/T-CHK-19-external-rest-exactness.md`. `node scripts/check-plan.mjs` exits 0 after the amendment (only the pre-existing T-CHK-06/T-P0-67 active-overlap warning remains).
- Mutations by the reviewer (30, run on `tuple-types.test.ts` + `tuples.test.ts`): 24 KILLED (mapTuple admit-unless-rest, offender index first/last, wrong kind phrase, wrong index in the message; projection depth off by one; upper bound `>`; fractional guard; `.length - 1`; option-unwrap in `receiverTuple`; lambda and declaration rest-tuple refusals off; flat guard; optional-chain read guard; spreadUpdate guard; tuple-literal dispatch off; alias-blind read dispatch; empty bindings; `declaredIndexKeepsOption` exception off; concat guard; `_tag`/non-length member guard; `stmt.ts` projection index reversed (killed by `loops.test.ts`, not by the tuple tests)). SURVIVORS: M08 (`Object.is(k,-0) ? 0 : k`: equivalent, `".2".repeat(-0) === ""`), M09 (tuple-literal arity check: a mismatched literal cannot come from TypeScript), M12 (`isMonadic` tuple branch returns false: no observable difference in about 950 rows and the suite: equivalent), M13/M14 (the two sides of the `eq` tuple guard: both sides of a valid `===` are tuples, so either guard suffices), M27 (a no-op), and the two REAL survivors F2 (`field` guard for an option receiver) and F3 (member evaluation order).
- Audit table (13 rows) decisions: all accepted. Row 6 refusing every `for…of` over a tuple (even homogeneous) is within the task text ("decide and test both"); row 8/9 positions that fall to an opaque external (`Object.entries`, `Array.from(map)`, `concat(t)`) elaborate and are listed; row 12's E303 is the front's, the translator's own guard is defence only. Row 1 needs F1's narrowing case.
- Gaps (a filer files them; the implementer's 7 CONFIRMED unless noted): (1) `placeType` internal on a synthetic non-literal tuple index: not re-run (code path in `tsir/src/flows.ts`, reachable only from synthetic TSIR); (2) array-typed rest parameters extracted as one list parameter: confirmed (`restArr` extracted and emitted, callers refused); (3) default-only switch dangling `else`: not re-run; (4) `describeType` prints `tuple` in `ownership/exact.ts`: confirmed by reading; (5) T-VAL-05's `throw-values` fixture comment and test still say a tuple is refused until T-CHK-06: confirmed (`fixtures/throw-values/input.ts:71`, `throw-values.test.ts:187`); (6) no tuple-to-tuple conversion, no model of `Object.entries`/`Array.from(map)`/`Map#entries` values: confirmed; (7) DRT `arbitrary.ts`: consistent with the zero-delta census. NEW: (8) a function TYPE with a tuple rest parameter (`(cb: (...a: [number, string]) => number)`, `type Cb = (...args: [number]) => number`, `(a: number, ...r: [string, boolean])`) maps to a function type of ONE tuple parameter and its holder is extracted and emitted (`passCb`: `((JsNum × JsString) → ...)`); every call, assignment of a function or lambda to it is refused (E512/E213/E212/E230), so no silent path was found, but the type is mismodelled and E230 covers only parameter declarations; needs a front rule on the signature mapping; (9) PRE-EXISTING on main (reproduced on a clean main worktree): a function returning or typed `[]` (`export function emptyLit(): [] { return [] }`) makes the checker panic and `extractProgram` THROWS for the whole program, instead of refusing the declaration; (10) the `filter`/`flatMap`/`reverse` rows over tuple elements fall to opaque externals whose callbacks return the tuple, which elaborate but cannot be evaluated; same as arrays (no action unless T-BLT-07 wants rows).
- Open: the next review repeats steps 1-4 on the new diff, runs the finding-specific tests and mutations (F1-F4, and mutants "remove the F1 narrowing", "remove the F2 guard", "reverse member bindings"), then the full `pnpm check` once on the final tree, regenerating goldens, corpus, digest after the rebase (D-11 order) and DRT pr then nightly last.
- Tree: see the commit that carries this entry; base main 779dbe60.

### 2026-10-05T14:20Z · impl-T-CHK-06 · in-progress → review (round 2: F1-F4 fixed, gap 8 fixed, gaps 9/10 confirmed/left)
- Did (all findings, no scope-down; checklist F1-F4 above ticked):
  - **F1** `emitTupleRead` unwraps a narrowed read of an optional member: new `tupleReadNarrows(expr, decls)` (`packages/translate/src/types.ts`, alias-aware on the tuple AND the member) is true when the member (through aliases) is an option and the node's type is neither option nor nil; the read is then bound through `.getDM (NARROW_FAIL)` (`let tup_some_N ← r.1.getDM …`), exactly like the array `idx_some` and record-field `*_some` cases; `isMonadic`'s tuple branch returns true in exactly that case. An un-narrowed read (`const k = r[0]`, `return p[0]` at an optional type) keeps the `Option`. Fixture functions (input.ts): `narrowOptFirst`, `narrowOptSecond`, `narrowOptString` (`.length`), `narrowOptRecord` (`.x + .y`), `narrowOptTuple` (`r[1][0]` after a guard), `narrowOptSingle` (ONE-member `[number | undefined]`), `narrowOptConst` (`const k = r[1]` after the guard), `narrowOptNested` (`r[1][0] === undefined ? … : r[1][0]`), `narrowOptKept` (un-narrowed `const k = r[0]`), `narrowOptEq`; Node rows (tuples.test.ts ROWS) include `undefined`, `NaN`, `-0`, infinities, `""`, an astral and a lone-surrogate string, and `r[0] === undefined` itself. Sweep: a synthetic host set `NARROW_HOSTS` (narrow first member, string member `.length`, one-member, `let k`, alias-of-tuple, alias-of-member, kept option, `let` of an alias-typed read, alias read) is emitted and elaborated in the real Lean compiler, with per-function checks for `.getDM` / its absence.
  - **F2** four refusal rows in `refused.ts` + `REFUSALS` (translator E500, "of an optional tuple"): `r?.pair.length`, `r?.a.pair.length`, `r?.[0]?.pair.length`, `r?.pair[0]`.
  - **F3** `orderBoth` (`[throwNum(a), throwNum(b)]`), `orderCond` (`[c ? throwNum(a) : 0, throwNum(b)]`), `orderLater` (`[c ? 0 : throwNum(a), throwNum(b)]`), `orderTriple` as modelled rows compared by thrown JSON in the real Lean compiler (`throwingGuards`; each function must throw at least two distinct values over its rows, so a reversal cannot hide). Note: the reviewer's second row (`[c ? thr(a) : 0, c ? 0 : thr(a)]`) throws the same value `a` in either order, so it cannot kill the reversal; the rows above use two different thrown values.
  - **F4** `isMonadic(expr, decls?)` and `declaredIndexKeepsOption(init, decls?)` now look through aliases (shared `tupleOfType`; `stmt.ts` passes `declsOf(ctx)`). Synthetic test (`isMonadic and declaredIndexKeepsOption look through aliases`) plus `aliasLet` / `aliasRead` elaborated in Lean. With no table (the default, used only by tests) an alias is opaque, as before. Note `isMonadic` has no caller in `src` (only tests), so it is a contract pinned by the test, not an emission path.
  - **Gap 8** a function TYPE with a tuple-typed rest parameter is refused `TSL-E230` in the front: `mapSignature` (`packages/front/src/types.ts`) refuses when `shape.rest` and the last parameter maps to a tuple (`(...a: [A, B]) => R`, an alias of one, `(a: number, ...r: [string, boolean])`); `TSL-E230` added to the type mapper's code table with the registry's own title and hint. Tests in `tuple-types.test.ts` (+ fixture): the three refusals, and controls (array-typed rest and a plain tuple parameter of a function type map as before). Spec 008 rev 1.34 text and the `TSL-E230` row now name it (no new code, no new revision).
- Gap 9 CONFIRMED (pre-existing, not fixed): `export function emptyLit(): [] { return [] }` (also `const e: [] = []` in a body) makes `extractProgram` THROW (`Error: the checker panicked on a query whose answer the lowering needs`, from `certain` at `packages/front/src/tsapi.ts:283`, called by `scanAnyTypedValues`'s `walk` at `packages/front/src/trust.ts:72`, the `adapter.typeAt(node)` query on the `[]` expression node), so the whole program (every module, sibling declarations included) is lost instead of the one declaration being refused. A PARAMETER typed `[]` is fine (refused E115 `tuple without element types`; sibling extracted). Fix belongs in the trust scan (`trust.ts` walk: contain/skip the panicking node like the import-clause skip beside it) or in the checker query; a filer should file it against the front (trust scan), with the two repros.
- Gap 10 left as the reviewer said (no action). Gaps 1-7 of the first entry unchanged. `../qadi`: the census (branch run and a clean-main worktree run) rewrote only the 42 cache entries `../qadi/node_modules/.cache/tsl-census/*.json` (known T-TRK-16); `git status` of `../qadi` identical before and after.
- Acceptance (real exit codes, unpiped): `pnpm typecheck:packages` 0; `pnpm vitest run packages/front/test/tuple-types.test.ts` 0 (17 passed); `pnpm vitest run packages/translate/test/tuples.test.ts` 0 (16 passed, real `lean`); `gen-tsir-goldens --check` 0, `gen-corpus-lean --check` 0, `gen-loop-examples --check` 0, `gen-lean-grids --check` 0, `gen-lean-tokens --check` 0 (nothing moved, so nothing regenerated); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` 0 (digest unchanged); `pnpm ts-lean drt --profile pr` 0 (PASS, 16 603 cases; `divergences.json` profile field restored, nightly not run: nothing moved); spec checks 0; `node scripts/tsl-census.mjs` 0 on the branch and on a clean detached worktree at main 779dbe60, `cmp` of the two `qadi.json` = identical (exit 0); `pnpm check` exit 0 on the final code tree: exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), 237 files passed, 1 failed (the known differential), 7757 tests passed, 3 failed (the three known).
- Mutations (12, run on `tuples.test.ts` + `tuple-types.test.ts`), ALL KILLED: M1 no F1 narrowing in `emitTupleRead` (4 tests); M2 `isMonadic` ignores narrowing; M3 remove the `expr.obj.type.k === "option"` guard in the tuple `.length` case (killed by the new refusal rows; before this round it survived); M4 reverse the member bindings of `emitTupleLiteral` (killed by the `order*` Lean rows; survived before); M5 `isMonadic` alias-blind; M6 `declaredIndexKeepsOption` alias-blind; M7 `tupleReadNarrows` does not resolve the member's alias; M8 `tupleReadNarrows` does not resolve the tuple's alias; M9 narrow regardless of the node's type (always unwrap); M10 front function-type rest refusal off; M11 front refuses every tuple-typed function-type parameter (killed by the controls); M12 the unwrap reads the wrong member.
- Deviations: (1) the reviewer's F3 second row cannot discriminate (same thrown value either way), replaced by `[c ? throwNum(a) : 0, throwNum(b)]`-style rows with distinct values; (2) `TSL-E230` was added to the type mapper's code table (types.ts) because a TYPE refusal goes through `typeDiagnostic`; (3) `declaredIndexKeepsOption`/`isMonadic` got an optional declaration-table parameter (default: empty), `convert.ts`'s signature is the only API change; (4) the spec 008 row and rev 1.34 text were extended in place (no new revision: same unmerged task).
- Tree: see the commit carrying this entry; base main 779dbe60; the round-1 code commit is 124e5a09.
- Next: review round 2: repeat the finding-specific tests and mutants M1-M12; DRT nightly last if reports move (they did not).

### 2026-10-05T14:15Z · reviewer-2-T-CHK-06 · review → done (APPROVED, merged with T-P0-67)
- Verdict: **approve**. F1-F4 and gap 8 verified fixed with my own probes and mutations; no blocking defect. Rebased onto main 207888c7 (plan-only commits since 779dbe60; no spec conflict, README stays 1.205); the implementer's round-2 commit is 15024bd6 after the rebase (db671e9f before); I added one commit (9a6ef317: rows `narrowOptNilRead`/`narrowOptNilResult`, below).
- Independent probes (throwaway, removed): ~110 TypeScript functions (`zr2`) with a TSIR-driven generic encoder and ~2265 Node-vs-real-Lean `#guard` rows, all elaborating and agreeing: number/string/boolean/record/tuple/one-member/nested optional members, `=== undefined`, `!== undefined`, `typeof`, `typeof === "undefined"`, `!(x === undefined)`, `== null` refused E200 by the front, `null` members, `?:`, `&&`, `||`, `??`, truthiness, else-branches, `while`, `switch` (E235), `try`, `throw`, `const k = r[1]` after a guard, aliased tuple local, readonly tuples, nested `r[0][0]`, tuples inside records, lists of tuples through `map`/`filter`/`for`. Narrowing killed by assignment (`r = [...]` after a guard): the front/translator refuses it E512 (no tuple-to-tuple conversion), a call between guard and read cannot mutate a tuple (writes are E314). Function-type tuple rest (gap 8): 28 spellings (alias, generic alias E122, generic parameter E122, optional-then-rest E115, rest-after-rest E115, readonly, one-member, mixed leading parameter, named members, union E103, optional, holder interface, record field, array of cb, `this`, call signature, constructor type E107, nested callback) all refused E230/E122/E115/E103/E107; array-typed rest and optional-parameter function types still map.
- F1: PASS (all shapes above). NEW non-blocking observation: a read narrowed to `undefined` and then USED where a value is encoded or typed `Unit` (`if (r[0] === undefined) { throw r[0] }`, `return r[0]` at result `undefined`) emits ill-typed Lean (`Option` where `Unit` is expected). The identical failure exists on main for a plain local (`if (x === undefined) throw x`), a record field and an array element, so it is a pre-existing class, not a tuple regression; comparisons of such a read (`u === undefined`) elaborate and agree. Gap to file (below).
- F2: the four refusal rows pass; F3: `order*` rows throw distinct values in the real compiler; F4: alias-aware `isMonadic`/`declaredIndexKeepsOption`/`tupleReadNarrows` with synthetic coverage.
- Mutations (17 own, on tuples.test.ts + tuple-types.test.ts): KILLED 14 (no narrowing unwrap; `isMonadic` ignores narrowing; narrow when the node is an option; member alias unresolved; unwrap the wrong member; F2 option-receiver guard on `.length` removed; F2 `t?.[k]` guard removed; F3 member bindings reversed; `isMonadic` alias-blind; `declaredIndexKeepsOption` alias-blind; `stmt.ts` not passing declarations; front rest refusal off; last-parameter check moved; `rest` ignored; refuse any tuple parameter of a function type, the last killed by the controls). SURVIVORS 3: (a) `tupleReadNarrows` also unwrapping a nil-typed read, a REAL survivor: killed after I added `narrowOptNilRead`/`narrowOptNilResult` (commit 9a6ef317); (b) node-type alias not resolved (`unaliased(expr.type)`): equivalent, the front never emits alias-typed nodes; (c) dropping the `expr.optionalChain` half of the `.length` guard: equivalent, an optional chain over a non-option tuple reads the constant arity correctly (the object cannot be nullish).
- Commands (real exit codes, unpiped, on the rebased tree): `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (clean main + task files, V8 satisfied; the T-CHK-19 ordering edge present); `gen-tsir-goldens --check` 0, `gen-corpus-lean --check` 0, `gen-loop-examples --check` 0, `gen-lean-grids --check` 0, `gen-lean-tokens --check` 0; goldens then corpus regenerated (nothing changed); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` 0, digest unchanged, claims-part `jq` diff against `main` empty; `gen-tsir-goldens --report` diff against a clean main worktree empty; `node scripts/tsl-census.mjs` 0 on the branch and on a clean main worktree, `cmp` of the two `qadi.json` 0 (identical, and the committed file is unchanged); spec `check-registries`/`check-links`/`check-ccr` 0; `rg` legacy checks exit 1 (no match); `pnpm vitest run packages/cli/test/verify.test.ts packages/front packages/translate packages/tsir tests/vitest-projects.test.ts` 0 (140 files, 6402 passed); `pnpm ts-lean drt --profile pr` 0 (PASS, 16 603 cases), then `--profile nightly` 0 (PASS, 1 000 070 cases; the tracked `divergences.json` is clean afterwards); `pnpm check` 0 on this tree (before this docs-only commit): exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), 237 files passed, 1 failed (the known one), 7757 tests passed, 3 failed. baseline-only: no.
- `../qadi` writes: the census (branch and a clean main worktree) rewrote only the per-file cache entries `../qadi/node_modules/.cache/tsl-census/*.json` (known T-TRK-16); `git status` of `../qadi` identical before and after.
- Gaps to file (a filer files them on main): (1) NEW: an expression narrowed to `undefined` (a local, record field, array element or tuple member read in the else branch of a guard) used where an encoder or a `Unit` is required (`throw x`, `return x` at result `undefined`) emits `Option` where `Unit` is expected (does not elaborate); pre-existing on main; (2) the implementer's gaps 1-7 and gap 9 (checker panic on `[]` in a return type or local) and gap 10 stand as recorded in round 1/2 (gap 8 is fixed here); (3) `a12`/`a13`-style reassignment of a tuple parameter after a narrowing is refused E512 (no tuple-to-tuple conversion between `[undefined, string]` and `[number | undefined, string]`): a tuple member widening conversion, for T-BLT-07/08 or a CHK follow-up; (4) function types with optional parameters or array rest parameters map as before (not tuple related).
