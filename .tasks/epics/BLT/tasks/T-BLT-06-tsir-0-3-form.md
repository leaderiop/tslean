---
id: T-BLT-06
title: "tsir/0.3: libCall.form records the selected call form, and 0.2 documents read losslessly"
phase: BLT
lane: front
status: claimed
owner: impl-T-BLT-06
claimed_at: 2026-10-05T08:58Z
size: M
priority: normal
depends_on: [T-BLT-05, T-FLOW-03]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/fixtures/tsir-0.2/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/adapters/effect.ts"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
kpis: []
adrs: [ADR-EL-004, ADR-EL-005]
evidence: []
ccr: CCR-EL-203
decision: [D-03, D-10, D-11]
findings: [C03.6]
fulfils: []
relates: []
---

# T-BLT-06 — tsir/0.3: libCall.form records the selected call form, and 0.2 documents read losslessly

## Goal
- **New field.** `tsir/0.3` adds `libCall.form: FormId | null`. The front writes it wherever it builds a `libCall`: the form `selectForm` chose for an ES model, and `null` for a `pkg:` adapter model.
- **Decoder checks.** The decoder validates, on every `tsir/0.3` document, that an ES `libCall` has a `form` belonging to its row, with the argument count within the form's bounds, and that a `pkg:` `libCall` has `form: null`.
- **Reading older documents.** A `tsir/0.2`, `tsir/0.1` or `tsir/0` document still decodes: each `lib:es` `libCall`'s form is derived with `selectForm` over its TSIR types.
- **Goldens.** They differ from `main` only by the added `form` keys and the manifest's version, and a test proves that stripping `form` and re-deriving it gives the recorded form for every golden call.
- **Spec.** Spec 005 §5/§7/§8, 014 §6.3 and 015 §2–§4 name the forms.

This is the **only** TSIR version bump in the programme (D-10 §5).

## Why
**C03.6.** The front decides the call shape (`selectForm` since T-BLT-03) and the translator re-derives the same decision from TSIR types (`libRow`, `translate/src/expr.ts:195-212`). Each derivation may drift, so the arity check exists twice.

D-03 "Decide once, record the decision" puts the decision into the contract. It is then:
- visible in the goldens;
- validated at the TSIR boundary, so an impossible `libCall` is refused there;
- read, not re-derived, by the translator and SMT (T-BLT-07).

## Findings addressed
- **C03.6 (contract half):** the selected form becomes a TSIR field. The translator half, which reads it instead of re-deriving, is T-BLT-07.

## Decision
- **D-03 §6.**
  - "`libCall` gains `form: FormId | null`. It is `null` exactly when `model` is a `pkg:` id."
  - "The decoder validates that `form` belongs to `builtinRow(builtinRef(model)).forms` and that the argument count is within the form's bounds."
  - "A `tsir/0.2` document reads losslessly. The decoder derives each `lib:es` `libCall`'s form with `selectForm` over its TSIR types, with no checker facts. A 0.2 `libCall` that no form accepts … fails decoding with a message naming the call."
- **D-10 §5.**
  - `tsir/0.3` is the only schema change, and decoders accept `[tsir/0.3, tsir/0.2, tsir/0.1, tsir/0]`.
  - Goldens diff only by `form` keys, checked by a script (here: `form-migration.test.ts` plus the strip-and-compare acceptance command).
  - Spec 005 changes under one CCR, in the order FLOW-03 → **BLT-06** → CHK-06.
  - A task that needs another schema change stops under PROTOCOL §10.
- **ADR-EL-004:** a schema change is a new minor with a lossless read of older documents. **ADR-EL-005:** `model` stays origin-exact; `form` is added beside it.

**Typing note.** The TypeScript field is `readonly form?: FormId | null` in this task. Hand-built test nodes in `packages/translate/test/**` (behind T-OUT-01's migration), `packages/smt/test/**` (behind in-flight T-PS-17) and several front tests are not ordered before this task, so a required field would break their typecheck, and this task may not edit them (D-01 V8/V10).

Every node that is **produced** (the front) or **decoded** (the 0.3 validator, the 0.2 migration) carries the field, so the document contract is exactly D-03's. T-BLT-07, which is ordered after all those tests' owners, makes the field required and deletes the derivation fallback in `libCallForm`.

## Read first
- `.tasks/decisions/D-03-builtin-rows.md` §6, and "Consequences" BLT-05 (= this task, D-10 §12).
- `packages/tsir/src/version.ts` (all), and `packages/tsir/src/schema.ts:130-171` (the `libCall`/`extCall` members and `ExprMetaFields`) and `:249-271` (`decodeTsirProgram`, `decodeTsirModule`).
- `packages/tsir/test/version.test.ts` (the accepted-range assertions at `:47-52`, and the golden manifest's version at `:26`); `packages/tsir/test/schema.test.ts`.
- `spec/components/005-tsir-v0.md` §5, §6 (expressions), §7 (models) and §8 (§8.1 version history, §8.2 accepted range). The 0.1 → 0.2 entry is the pattern to copy.
- `packages/front/src/lower/expr.ts` `lowerCall` after T-BLT-05; `packages/front/src/lower/gen.ts` (it builds the block-owner `libCall`); `packages/front/src/adapters/effect.ts` (port-op `libCall`, on 87316129 around `:853`).
- `packages/tsir/src/builtins/forms.ts` (`selectForm`, `libCallThrows`, T-BLT-01).
- `scripts/gen-tsir-goldens.mjs` (`--check` compares byte for byte).

## Deliverables
- **`packages/tsir/src/version.ts`.**
  - `SCHEMA_VERSION = "tsir/0.3"`.
  - `TSIR_0_2 = "tsir/0.2"`, with a doc comment: "a 0.2 document reads losslessly: each `lib:es` libCall's form is derived by `selectForm`".
  - `ACCEPTED_SCHEMA_VERSIONS = [SCHEMA_VERSION, TSIR_0_2, TSIR_0_1, TSIR_0]`.
- **`packages/tsir/src/schema.ts`.**
  - The `libCall` member gains `readonly form?: FormId | null`, and the Schema struct gains `form: Schema.optionalKey(Schema.NullOr(FormIdSchema))`, where `FormIdSchema` is a `Schema.Literals` over the `FormId` union exported by `forms.ts`.
  - `decodeTsirProgram` and `decodeTsirModule` run `validateForms(document, version)` after the strict decode. For `tsir/0.3`, each `libCall` must have `form` present: an ES model with a form of its row and within the bounds, a `pkg:` model with `null`; otherwise it throws with the call's span and model.
  - For older versions, the same function **sets** `form` on every ES `libCall` through `selectForm(row, formCallOf(expr), resolver)` (resolver over the document's type declarations, `decls.ts`) and `null` on `pkg:` calls. A call no form accepts throws with its span.
- **`packages/tsir/src/builtins/forms.ts`.**
  - `libCallForm(expr, types): FormId | null`: returns `expr.form` when present, else derives it (the only derivation path, shared with the 0.2 migration; T-BLT-07 deletes the derivation branch).
  - `libCallThrows` now reads `libCallForm`.
  - Export the `FormId` literal list as data (`FORM_IDS`) for the schema.
- **`packages/front/src/lower/expr.ts`, `lower/gen.ts`, `adapters/effect.ts`:** every `libCall` they build carries `form`, the selected `FormId` for ES models and `null` for `pkg:` models.
- **`fixtures/golden/tsir/**`:** regenerated as `tsir/0.3`.
- **`packages/tsir/test/fixtures/tsir-0.2/`:** 2–3 golden modules with libCalls, copied from `main` before the bump (for example `apps__evaluator-kernels.tsir.json` and a module with `sort`, `reduce` and `Set#has` calls), plus the original `manifest.json` version.
- **`packages/tsir/test/form-migration.test.ts`:** see "Tests replaced".
- **Spec (one CCR, reserved at claim):**
  - `005-tsir-v0.md`: §6 documents `libCall.form` and its validation; §7 names the catalogue (`@ts-lean/tsir/builtins`) as the vocabulary of `libCall.model`/`form`; §8.1 adds the 0.3 entry; §8.2 adds the accepted range with the derivation rule.
  - `014-jsarray-semantics.md` §6.3 and `015-jscollections-semantics.md` §2–§4: each row names its `FormId`s.

## Interface
```ts
// packages/tsir/src/schema.ts (tsir/0.3)
| ({ readonly k: "libCall"; readonly model: LibModelId; readonly form?: FormId | null /* required from T-BLT-07 */;
     readonly receiver: TsirExpr | null; readonly args: ReadonlyArray<TsirExpr> } & ExprMeta)
export function decodeTsirProgram(data: unknown): TsirProgram   // 0.3: validates forms; ≤0.2: derives them (lossless)
export function decodeTsirModule(schemaVersion: unknown, data: unknown): TsirModule

// packages/tsir/src/builtins/forms.ts
export const FORM_IDS: readonly FormId[]
export function libCallForm(expr: Extract<TsirExpr, { k: "libCall" }>, types: TypeResolver): FormId | null
```
Error modes:
- A 0.3 document whose ES `libCall` has no form, a foreign form or an out-of-bounds argument count throws `ts-lean/tsir: libCall <model> at <file:line>: …`.
- A ≤0.2 document with an ES `libCall` no form accepts throws the same way, naming the call. D-03 §6 records these as constructor shapes that were never translatable.

## Instructions
1. **Claim.** Re-read `version.ts`. If anything but `tsir/0.2` is current, another schema change landed, against D-10 §5: stop under PROTOCOL §10.

   Confirm T-BLT-05 and T-FLOW-03 are merged. Spec 005 already carries FLOW-03's "Flow positions" section; append yours after it.

   Copy the 0.2 fixture modules from `main` into `packages/tsir/test/fixtures/tsir-0.2/` **before** regenerating anything.
2. **Version and schema.** Make the changes above, then `validateForms`. `schema.ts` may import `builtins/forms.ts` and `builtins/catalogue.ts` at runtime, since both are in `@ts-lean/tsir`. `builtins/*` imports schema **types only**, so there is no runtime cycle; check with `node --experimental-strip-types -e "import('@ts-lean/tsir')"`.
3. **Producers.**
   - `lowerCall` passes the selected form into the `libCall` it builds.
   - `lower/gen.ts` and the Effect adapter write `form: null` on `pkg:` calls.
   - Run `pnpm vitest run packages/front`.
4. **Goldens.**
   - Run `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`.
   - Check the diff with the strip-and-compare command in Acceptance. Only `form` keys and the manifest's `schemaVersion` (plus any content hashes) may differ.
   - Run `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`. It must be byte-identical: the translator ignores `form` until T-BLT-07.
5. **`form-migration.test.ts`.**
   - **(a)** Each 0.2 fixture decodes, and every ES `libCall` gets the form that the same module's current 0.3 golden records.
   - **(b)** For every current golden, stripping every `form` key and decoding as `tsir/0.2` re-derives exactly the recorded forms. This proves the checker-free `selectForm` agrees with the front's checker-assisted selection on every corpus call.
   - **(c)** A 0.3 module with a `libCall` missing `form`, with a foreign `FormId`, or with too many arguments fails to decode with a message naming the model.
   - **(d)** A 0.2 document with `new Map(m)` as a `libCall` fails to decode, naming the call.
6. **`version.test.ts`, `schema.test.ts`.**
   - Update the accepted-range assertions (`["tsir/0.3", "tsir/0.2", "tsir/0.1", "tsir/0"]`).
   - Add a schema case for `form: null` on a `pkg:` model and a rejection for a `pkg:` model with a form.
   - `packages/tsir/test/sample.tsir.json` stays a 0.2 document and must still decode: it is a free migration fixture. Don't regenerate it.
7. **Spec** (CCR): 005, 014 and 015 as in "Deliverables". Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
8. `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/tsir/test/form-migration.test.ts`: (a)–(d) above;
  - the new cases in `schema.test.ts`.
- **Deleted:** none. The translator's re-derivation and its row test go in T-BLT-07.
- **Kept unchanged (regression guards):**
  - `packages/tsir/test/sample.tsir.json`, now a migration input;
  - every front, translate, drt and smt suite. Consumers that decode goldens (translate corpus tests, drt, smt) must pass untouched.

## Acceptance criteria
- [ ] Version: `pnpm vitest run packages/tsir/test/version.test.ts packages/tsir/test/schema.test.ts packages/tsir/test/form-migration.test.ts` → pass.
- [ ] Only `form` keys differ: this prints nothing.

  ```sh
  for f in fixtures/golden/tsir/*.tsir.json; do
    git show main:"$f" > /tmp/old.json 2>/dev/null || continue
    node -e 'const fs=require("fs");const s=v=>Array.isArray(v)?v.map(s):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).filter(([k])=>k!=="form").map(([k,x])=>[k,s(x)])):v;const a=s(JSON.parse(fs.readFileSync("/tmp/old.json","utf8")));const b=s(JSON.parse(fs.readFileSync(process.argv[1],"utf8")));if(JSON.stringify(a)!==JSON.stringify(b))console.log("DIFF",process.argv[1])' "$f"
  done
  ```

  `git diff main -- fixtures/golden/tsir/manifest.json` shows only `schemaVersion` (and hashes, if the manifest records any).
- [ ] Every `libCall` in the goldens carries `form` (an ES model with a `FormId`, a `pkg:` model with `null`), asserted by `form-migration.test.ts` (b) over every golden module.
- [ ] Goldens and corpus stable: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0.
- [ ] Decoders across packages: `pnpm vitest run packages/translate packages/drt packages/smt packages/cli` → pass with no test edits.
- [ ] One bump only: `rg -n '"tsir/0\.[3-9]"' packages/*/src` → matches only `packages/tsir/src/version.ts`.
- [ ] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Checker facts are absent in migration.** `selectForm` without `CallShapeFacts` must reach the same form the front chose with them. Migration test (b) proves it over the whole corpus; if it fails, the fix belongs in `selectForm`'s TSIR-level rules, never in a special case in the decoder.
- **Strict decode.** `STRICT_PARSE_OPTIONS` refuses unknown keys. A 0.2 document never has `form`, and a 0.3 document always does. Add the key as `optionalKey`, and enforce presence per version in `validateForms`, not in the struct.
- **Schema-bump collisions (D-03 "Open risks", D-10 §5).** If FLOW, CHK-06 or any other task believes it needs a schema field, it is a new superseding decision and a separate `0.4` after this task, never folded in here.
- **Effect.** `pkg:` libCalls carry `form: null`, and no Effect name enters the catalogue or `FORM_IDS` (ADR-EL-016).
- **Corpus unchanged.** If `gen-corpus-lean.mjs --check` differs, the translator read something new, which is a bug: it must ignore `form` until T-BLT-07.

## Out of scope
- The translator and SMT reading `form` (`FACADE`), deleting `libRow`/`LIB_CALL_TABLE`, making the TS field required: T-BLT-07.
- New forms (constructor copy/entries): T-BLT-08.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
