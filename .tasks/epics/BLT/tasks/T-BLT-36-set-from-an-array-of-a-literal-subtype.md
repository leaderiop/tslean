---
id: T-BLT-36
title: "Set.new:array accepts an array whose element type is a literal subtype with the same Lean carrier (new Set<string>(Lit[]), new Set<Lit>(readonly 'a'[]), new Set<Lit3>(Lit[]))"
phase: BLT
lane: front
status: blocked
owner: wf5-impl-T-BLT-36
claimed_at: "2026-11-29T19:59:56Z"
size: S
priority: normal
depends_on: [T-BLT-24, T-BLT-25, T-BLT-31]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms-constructors.test.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
  - "packages/front/test/fixtures/collection-constructor-refusals/**"
  - "packages/front/src/lower/expr.ts"   # §6.3 amendment (T-BLT-36): typeResolverOf, the front's only TypeResolver, must supply enumerates so forms.ts can tell a string enum from a record; was held by T-FLOW-23 (now done)
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.45]
fulfils: []
relates: [T-BLT-24, T-BLT-25]
---

# T-BLT-36 — Set.new:array accepts an array of a literal subtype with the same Lean carrier

> **Filed 2026-11-29 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf2-hygiene]`) from the T-BLT-24 merge (c3676f89, `Set.new:array element compare`). **Checked first (V8/V10):** `packages/tsir/src/builtins/forms.ts` is in the `touches` of T-BLT-25 (`claimed`, wf2-impl-T-BLT-25) and T-BLT-31 (`todo`, which already depends on T-BLT-24 and T-BLT-25), so this task depends on both and comes last on that file; neither depends on this task, so no cycle. No open task touches `packages/tsir/test/builtins-forms-constructors.test.ts` or the front `collection-constructor-refusals` test and fixture (T-BLT-24, done, created them). T-BLT-EXIT depends on this task.

## Goal
`new Set<string>(xs)` with `xs: readonly Lit[]` (`type Lit = "a" | "b"`), `new Set<Lit>(ys)` with `ys: readonly "a"[]`, and `new Set<Lit3>(zs)` with `zs: Lit[]` translate (as `main` before T-BLT-24 did, and Lean elaborated them) instead of being refused `TSL-E205`; an array whose element type has a **different** Lean carrier stays refused.

## Why
T-BLT-24 (C03.23) made `Set.new:array` require `sameType(source.elem, result.elem)` (`packages/tsir/src/builtins/forms.ts`, the `"Set.new:array"` row, `accepts`). A string-literal union is emitted as `abbrev Lit := TsLean.JsString`, so `List Lit` and `List JsString` are the same Lean type and the element values flow unchanged: main's Lean elaborated these programs. The exact compare refuses them `TSL-E205` ("new Set: a mismatched element type: the array's element type differs from the constructed Set's"); T-BLT-24 pinned `setStringFromLits` in `packages/front/test/collection-constructor-refusals.test.ts` as refused. A loud refusal of valid TypeScript (coverage), not a silent wrong translation; hence `normal`.

## Findings addressed
- C03.45 (new): closed in full.

## Decision
- D-03: the catalogue row decides the form (`accepts` over TSIR types). The relaxation is a TSIR-type predicate in `forms.ts`, not a translator special case.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `"Set.new:array"` and `"Set.new:copy"` rows, `sameType`, `setConstructorRejection`.
- How the translator spells a literal union (`abbrev ... := TsLean.JsString`) and a string enum (its own carrier, if any) in `packages/translate/src/` (types emission) — the predicate must follow the carrier, not TypeScript assignability.
- `packages/front/test/collection-constructor-refusals.test.ts` and its fixture; `packages/tsir/test/builtins-forms-constructors.test.ts`.
- T-BLT-25's merged diff (it edits `forms.ts` first).

## Deliverables
1. `forms.ts`: `Set.new:array` accepts when the array element type equals the Set's element type **or** both are string-carried (string, a string literal, a union of string literals, an alias of these) with the same Lean carrier; everything else keeps `setConstructorRejection`. Decide in the handoff whether `Set.new:copy` (`new Set<string>(s)` with `s: ReadonlySet<Lit>`) gets the same rule (same carrier argument) and, if not, why.
2. Front test and fixture: `setStringFromLits` moves from the refused list to a translated case; add `new Set<Lit>(readonly "a"[])` and `new Set<Lit3>(Lit[])`; keep `setOptionalFromNums` refused (a different carrier: `Option`).
3. tsir test: the predicate's accept/refuse table (literal subtype accepted; `number | undefined` from `number`, number from string-literal, a non-string-carried enum refused).

## Acceptance criteria
- [ ] The three programs translate and the emitted Lean elaborates (a translate/Lean probe or the front test's Lean check), recorded in the handoff.
- [ ] `setOptionalFromNums` and every other T-BLT-24 refusal stay refused with the same reasons.
- [ ] `pnpm vitest run packages/front/test/collection-constructor-refusals.test.ts packages/tsir/test/builtins-forms-constructors.test.ts` → exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- TypeScript assignability is not the criterion: a numeric enum or a branded type may be assignable and carried differently. Compare Lean carriers.
- Do not re-open C03.23's soundness intent: the element of the constructed Set must be the array's element value unchanged in Lean.

## Out of scope
- Map constructor forms (T-BLT-25).
- Literal subtypes in other collection forms; file them if found.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T20:25Z · wf5-impl-T-BLT-36 · in-progress → blocked
- **Blocker:** T-FLOW-23 (`claimed`, wf5-impl-T-FLOW-23, in progress on `tsl/T-FLOW-23-type-assertion`) holds `packages/front/src/lower/expr.ts` (§3.4, §11.1). That file holds `typeResolverOf`, the ONLY `TypeResolver` the front's `selectForm` and `constructorRefusalReason` receive. The plan's `touches` miss it.
- **Why the front resolver must change (§10 evidence):** `TypeResolver` exposes `resolve` (an enum, record or union ref resolves to itself) and `declares` (true for record, union AND enum). With only these, `forms.ts` cannot tell a string-literal union / string enum (`abbrev … := TsLean.JsString`) from a record or a union of records. `new Set<R2>(r1s)` is valid TS with two record refs carried differently, so TS assignability cannot stand in (Pitfalls). The decl kind has to come from the resolver.
- **Did (on this branch):**
  - `packages/tsir/src/builtins/forms.ts`: `TypeResolver.enumerates?` is optional, and absent means no ref is taken to be an enum (conservative, like `declares`). `declResolver` implements it (an `enum` decl, aliases followed). `stringCarried` is true for `str`, a string `lit` and an enum ref, aliases followed. `sameSetElement` = `sameType` or both string-carried. `Set.new:array` and `Set.new:copy` both use it. Refusal reasons are unchanged (`setConstructorRejection`).
  - **`Set.new:copy` decision: same rule.** Same carrier argument: `TsLean.JsSet` is unparameterised (`JsKey`s), and `JsSet.copy` is the identity. `new Set<string>(s)` with `s: ReadonlySet<Lit>` is the same value.
  - `packages/tsir/test/builtins-forms-constructors.test.ts`: the accept/refuse table runs over `declResolver` and covers both forms.
    - Accepted: Lit→string, 'a'→Lit, Lit→Lit3, Lit3→Lit, 'a'→string, 'b'→'a', string enum→string, alias→alias, alias of 'a'→Lit, the exact compare.
    - Refused with the same reasons: number→number|undefined, Lit→string|undefined, 'a'→number, number→string, 1→Lit, boolean→string, record→string, union→Lit, an unknown id, Lit[]→Lit.
    - A resolver without `enumerates` (identity) still refuses a ref into `Set<string>`.
    - The old row "a string literal array into `Set<string>` is refused" is replaced: it is now accepted (no resolver fact needed).
  - Front fixture and test: `setStringFromLits` moves to a translated case. Added `setLitFromOneLit` (`new Set<Lit>(readonly "a"[])`), `setLit3FromLits` (`new Set<Lit3>(Lit[])`), `setStringFromDirs` (a string `enum`) and `setStringFromLitSet` (`Set.new:copy`). `setOptionalFromNums` and every other T-BLT-24 refusal are kept. **These 5 new front cases are red on this branch** until the expr.ts line below lands.
- **Probe (temporary, uncommitted edit of `typeResolverOf`, reverted with `git checkout`):** add `enumerates: (type) => { const resolved = unaliased(type, decls); return resolved.k === "ref" && decls.get(resolved.decl)?.k === "enum" }` beside `declares` (4 lines).
  - With it, `pnpm vitest run packages/front/test/collection-constructor-refusals.test.ts` → 14/14 passed. T-BLT-24's refusals keep the same codes and reasons.
  - Probe project `.tmp/probe36` (the three task programs, plus string enum, Set copy and `new Set<string>(lits).has(k)`):
    - `ts-lean extract` → 9 declarations, 0 refused.
    - `ts-lean translate --namespace Probe36` → 9 translated, 0 refused. Emits `TsLean.JsSet.ofValues (_root_.List.map TsLean.JsKey.str xs)` and `JsSet.copy s`.
    - `lean -o` of `Shapes`, `External` and `Src/Input` against the worktree `.lake` → exit 0 each.
  - With it: `gen-tsir-goldens --check` → 49 byte-identical; `gen-corpus-lean --check` → 132 byte-identical. vitest over `packages/tsir/test` plus 10 front/translate files on Set constructors and forms → 36 files, 2084 passed (load 15.3).
- **Cheap gates on the branch (committed state):**
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → ok
  - `node scripts/check-plan.mjs` → exit 0, 525 tasks valid (stale-tracker warnings only)
  - `gen-tsir-goldens --check` → 49 byte-identical
  - `gen-corpus-lean --check` → 132 byte-identical
  - `pnpm vitest run packages/tsir/test/builtins-forms-constructors.test.ts packages/tsir/test/builtins-forms.test.ts packages/tsir/test/schema.test.ts packages/tsir/test/expr-codec-forms.test.ts` → 89 passed
- **Mutations (implementation), all killed by the tsir test:**
  - any `lit` is string-carried → 1 failed
  - `enumerates` = any declared id → 3 failed
  - `Set.new:copy` back to `sameType` → 9 failed
  - `str` not string-carried → 4 failed
- **Acceptance:**
  - [ ] three programs translate and elaborate: proven by the probe only; the committed front needs the expr.ts line.
  - [x] T-BLT-24 refusals keep their reasons (front test, refused rows untouched, green on the branch).
  - [ ] the two vitest files exit 0: the tsir file passes, the front file is 5 red until unblocked.
  - [x] `node scripts/check-plan.mjs` exits 0.
- **Unblocking condition / proposed correction:** after T-FLOW-23 is `done`, a plan commit adds `packages/front/src/lower/expr.ts` to this task's `touches`. V8 then also needs an order against the `todo` tasks that touch expr.ts (T-CHK-42, T-CHK-45, T-CHK-47): for example, they depend on T-BLT-36. Then rebase this branch onto main and add the 4-line `enumerates` to `typeResolverOf` (exactly the probe). The 5 front cases go green, and the task can move to review. `packages/front/src/throws.ts` `programTypeResolver` needs no change: it feeds only `libCallThrows`, which reads the recorded form, not types.
- **Open:** number and boolean literal subtypes (`new Set<number>(readonly 1[])`) share the `JsNum`/`Bool` carrier too but stay refused. The Deliverable restricts the rule to string-carried types. They are a candidate for a follow-up task, not filed.
