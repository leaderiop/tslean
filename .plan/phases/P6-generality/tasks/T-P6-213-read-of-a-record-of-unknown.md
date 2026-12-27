---
id: T-P6-213
title: "A property read of a `Record<string, unknown>` (`d[k]`, `d.q`) is refused TSL-E101"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-218, T-P6-227, T-P6-254, T-P13-03, T-P6-360, T-P6-361, T-P6-362]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/model-run/expr/plain-objects.ts"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Unknown.lean"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - "packages/drt/test/unknown-carrier.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/test/record-of-unknown-read.test.ts"
  - "packages/front/test/fixtures/record-of-unknown-read/**"
  - "packages/front/test/optional-list-of-unknown.test.ts"
  - "packages/front/test/fixtures/optional-list-of-unknown/refused.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/fixtures/unknown-passthrough-params/refused.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
  - "packages/translate/test/record-of-unknown-read.test.ts"
  - "packages/translate/test/fixtures/record-of-unknown-read/**"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/fixtures/unknown-elements-in-constants/input.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-213 — read of a record of unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
A property of a string-keyed plain object whose values are `unknown` is read as the carrier, absent or not, with no nil and through `?.` at each nil.

## Why
```ts
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(d: Record<string, unknown>, k: string): string { return show(d[k]) }
```
is refused: "an `unknown` value used as the object of an element read" (`d.q`: "of the property read `.q`"). The same read of a `Record<string, number>` is modelled (`TsLean.JsMap.ownGetM`, T-P2-158). `admittedShape` passes the bag through and no read of it is admitted, and the emission gives an option where the carrier holds `undefined` itself.

A constant that does the read is judged by `packages/translate/src/model-run.ts#ownRead`. Since T-P6-220 an own key that holds `undefined` or `null` is a value of `unknown` there; a key the object does not own still fails, as `getDM` does in the emission of today. If this task emits `undefined` for it, that row changes with it (a constant would be refused without need, never wrong).

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `index` and `field` cases, `presentType`
- `packages/translate/src/expr.ts`: `emitPlainObjectRead`, `carrierAt`, the `unknown` arm of the chained field (T-P6-210)
- `packages/front/test/fixtures/optional-list-of-unknown/refused.ts`: the rows that pin the refusal; amend `touches` before you edit them

## Instructions
1. Red first: a computed key, a literal one and a name, with no nil and with each; an absent key, a key present with `undefined`, a key every object inherits (a model failure, as today).
2. Admit the read in the rule that admits a list, and emit it as the carrier, narrowed as an element is. If the spec text of `TSL-E101` ("a read or an update of a map of it") changes, reserve a CCR in the claim. An update stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/record-of-unknown-read.test.ts packages/translate/test/record-of-unknown-read.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T07:30Z · wf184-impl-T-P6-213 · note (todo, not claimed)
- Not claimed after two hours of waiting (the short-wait rule of the wave). `depends_on` gains the tasks that hold files of the draft: T-P6-218 (`unknown-uses.ts`, `unknown-passthrough-params`, the fixture of `unknown-elements-in-constants`), T-P6-227 (`model-run.ts`, `constant-undefined-field.test.ts`), T-P6-254 (`translate/src/types.ts`). `touches` lists the files of the draft.
- The draft is complete but for the steps below: `/home/yopu/.local/state/tslean-drafts/T-P6-213/v2/` (`draft-v2.patch` on the commit in `base.txt`; `spec213.py <CCR>`, run after the rebase; `mut213.py`; `claim-213.sh <directory>` and `overlap.py`). The files beside that directory are the first draft, written before T-P6-215, and are superseded.
- What it does:
  - `d[k]`, `d["q"]`, `d.q`, `d?.q` of a plain object of `unknown` values are the carrier, `undefined` for a key it does not have. The same rule reads `v.k` and `v["k"]` of an `unknown` value narrowed to an object (`v[k]` was admitted). A member that the ES library or a class declares (`v.size` of a claimed `Map`) stays refused.
  - `TsLean.Unknown.getProp` is `undefined` for a key that neither the object nor its prototype chain has, as `JsMap.ownGetM` is: it was a model failure. The proof of `iterative-json-depth-guard` follows.
  - Dropped from the first draft, because T-P6-215 covers it: the names bound to an `unknown` value (`carriedType`), so `stmt.ts` is no longer touched.
- Checked on the draft, not on a claimed branch: the task tests, 13 front and 44 translate files of the neighbourhood, the panic sweep, the DRT carrier test, `lake build TsLeanProofs`; goldens, corpus text and generality census unchanged; over 544 fixture projects no function is lost. 40 mutants: 36 killed; M9, M10, M12 and M16 of `mut213.py` survive (M9 only admits `xs["length"]`, which is T-P6-235; the others change no outcome found).
- Left for the claim: merge `ownRead` with T-P6-227's version (it drops the parameter `fr`), regenerate the corpus report digest (only the hash of the report moves, by the new Lean definition), run `spec213.py`, and run the affected tests again.
- Filed: T-P6-286 (`v?.k` of an `unknown` value that is a nil). A constant that reads a plain object out of the carrier is T-P6-284.

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361, T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/expr/plain-objects.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/plain-object.ts`, `expr/absentable.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/field.ts`, `expr/index-read.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
