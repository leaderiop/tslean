---
id: T-P2-25
title: "Open records over unknown (Readonly<Record<string, unknown>>): model them or record the permanent refusal, then port RecordUnknownWidening"
phase: P2
lane: translate
status: review
owner: wf54-impl-T-P2-25
claimed_at: 2026-12-13T00:17:29Z
size: M
priority: normal
depends_on: [T-P2-11l]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - "packages/front/test/fixtures/record-unknown-widening-model/**"
  - "packages/front/test/types.test.ts"
  - "packages/translate/src/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - ".plan/reports/P2-proof-port/T-P2-25.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/**"
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P2-25 — `Record<string, unknown>` open bags

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11l](T-P2-11l-proof-port-l.md) (the blocked-theorem table)

## Goal

`apps/record-unknown-widening.ts` (`Resource = Readonly<Record<string, unknown>>`, `Stamped { id; attributes: Readonly<Record<string, unknown>> }`, `stamp`, `resourceIdentity`) is refused entirely with TSL-E106 (`fixtures/golden/tsir/manifest.json`); the generated module is empty, so T-P2-11l could port none of its four legacy theorems (`resourceIdentity_id`, `stamp_id`, `stamp_attributes`, `stamp_concrete_id`). Decide and record (ADR note or human gate if it touches the value model) whether an open record over `unknown` maps to a `TslValue`-valued dictionary (e.g. `JsMap`/`TslValue.object`, with `unknown` a `TslValue` and NO type-based facts about it), or stays refused by design with a sharper code than E106; then extract it and port the four theorems over the emitted definitions, or mark the module a permanent refusal in the report and P2 exit.

**Also owned here (found by T-CHK-03's reviewer, PROTOCOL §6.5):** a checker-typed `Record<string, V>` (an interface field or a parameter; the same on `main` before T-CHK-03) is `TSL-E106` "unresolved mapped type", because the instantiated mapped type carries no properties and `mapObject` does not map it; only the alias declaration `type R = Record<string, V>` maps (from syntax, to `{k: "map"}`). Make the checker-typed positions map to the same TSIR `map` for every mappable `V` (not only `unknown`), with a `types.test.ts` case on a field and a parameter (T-CHK-03 pins the current refusals in "Record<string, number> maps through the mapped-type fact"; update that case).

## Facts to build on

- The legacy theorems are identity/projection facts (`resourceIdentity self = self`, `(stamp id a).id = id`, `(stamp id a).attributes = a`); they are provable by `rfl` once the types exist.
- T-P1-17 finding C1: unknown-typed fields and `Record<string, unknown>` members are refused until an opaque/JSON model exists.
- Tag/brand facts must go through field values, never a record's Lean type.

## Acceptance criteria

- [x] either the four declarations are absent from `refused` and the four theorems are stated over the emitted `stamp`/`resourceIdentity` in `proof/TsLeanProofs/RecordUnknownWidening.lean`, or the refusal is a registered, message-sharpened code with a negative test and the report lists the module as refused by design
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff
- [x] (§6.3 amendment, R2) the verify digest regenerated after the TSIR goldens and the Lean corpus: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`, staleness gate `packages/cli/test/verify.test.ts`; every claims change (`jq '{verdict, steps, summary, register, theorems}'`) justified in the handoff
- [x] (§6.3 amendment) both censuses regenerated: `node --experimental-strip-types scripts/tsl-census.mjs` (check-step 71-census-freshness) and `node scripts/tsl-census.mjs --corpus generality` (check-step 88, `--check`); the deltas explained in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/record-unknown-widening-model.test.ts`, `packages/front/test/fixtures/record-unknown-widening-model/**`, `packages/front/test/types.test.ts`

### 2026-12-12T13:01Z · wf53-impl-T-P2-25 · claimed → todo (claim released, PROTOCOL §3.4 / §11.1)
- Released right after claiming: not eligible under §3 rule 4. T-P0-79 (owner wf52-impl-T-P0-79, `claimed` on main since 2026-12-12T11:45Z, branch `tsl/T-P0-79-unknown-stack-frame` marked blocked on T-P2-31 with no code diff yet) lists `packages/front/src/**` and `packages/translate/src/**`, which contain this task's `packages/front/src/types.ts` and `packages/translate/src/**` (check-plan warned "active touch overlap: T-P0-79 and T-P2-25" at the claim). No work was started; no branch or worktree exists.
- Unblocking condition: T-P0-79 leaves claimed/in-progress/review (done, released, or its touches narrowed by a §6.3 plan amendment so they no longer contain `packages/front/src/types.ts` and the translator files this task changes).

### 2026-12-13T02:50Z · wf54-impl-T-P2-25 · in-progress → review
- Did: decided the open-bag model (report `.plan/reports/P2-proof-port/T-P2-25.md`): a checker-typed `Record<string, V>` (field, parameter, result, `Readonly<…>` of one) maps to the TSIR `map` its alias declaration already mapped to, for every mappable `V` (`types.ts#mapObject`: the TSL-E106 "unresolved mapped type" guard now also requires no index signature, so the instantiated mapped type falls through to the existing string-index branch). Over `unknown` the map's values are the one carrier `TsLean.Unknown` (H-14; the `TslValue` option is withdrawn), and `apps/record-unknown-widening.ts` is **refused by design** of T-P0-45's `unknown` model: `#Stamped`/`#stamp` (a field storing the bag) and `#resourceIdentity` (a parameter passing it through) are TSL-E101 with messages naming the passthrough; `#Resource` is type-only. No new code, no value-model change, no human gate. The four legacy theorems stay blocked; `proof/TsLeanProofs/RecordUnknownWidening.lean` docstring records why.
- Deviation for the reviewer: T-P0-45's Deliverables sketched "`Record<string, unknown>` maps to the object case of the carrier"; never built, and it contradicts this task's "the same TSIR `map` for every mappable `V`" and the alias path; recorded as considered-and-not-taken in the report (T-P0-46 decides if a binding of it should be admitted).
- Filed (plan commit 9164b2982 on main): T-P2-142 (port the four theorems if T-P0-46 admits the passthrough, else drop), T-P2-143 (a read `m[k]`/`m.k`/`m?.[k]` of a Record-sourced `map` emits Lean that does not elaborate, and DRT decodes a `map` to a JS `Map` for a plain-object parameter: pre-existing on the alias spelling, loud not silent, wider after this task; no corpus/census module has such a read).
- touches amended (§6.3, no active overlap; T-P2-121 is `blocked` and lists `callable-object-types.test.ts`, edited here in one test only): the verify digest and both censuses (generators re-run), and the tests that used the old TSL-E106 as a fixture: `call-flows.test.ts` + `fixtures/call-flows/**`, `fixtures/generic-constraint/**` (also swept by `lower-panic.test.ts`), `callable-object-types.test.ts`, `adapter-effect.test.ts`, `packages/translate/test/sourcemap.test.ts`. The T-FLOW-33 unmapped rows now spell their index signature `Readonly<Record<number, X>>` (TSL-E104, still unmapped): same verdicts, same Node witnesses, every `relateUnmapped` read reached by the panic sweep again; a new block pins the string spelling on the mapped path (R1 at `(value)`, `Len` control accepted, and a conservative refusal against a property beside a string index, as for a `{ [k: string]: X }` argument on main).
- Corpus/claims deltas: TSIR manifest only (no module TSIR or Lean changes): `record-unknown-widening#Resource` refused → type-only; `#Stamped`, `#stamp`, `#resourceIdentity`, `schema-struct-widening#Obligation`, `#describeObligation` TSL-E106 → TSL-E101; `field-path-project#projectRec` → TSL-E230, `#project` → TSL-E116 (the next refusal in each body). Lean corpus: 3 source maps' refused lists. Digest claims part: `summary.declarations` 377 → 376, `summary.extractionRefused` 58 → 57 (Resource type-only); verdict, steps, register, theorems unchanged (`jq '{verdict, steps, summary, register, theorems}'` diff on main vs branch). qadi census: TSL-E106 45 → 0 (38 → E101; one each → E108, E213, E214, E401, E402), type-only 257 → 259, extracted 69 unchanged. Generality census: TSL-C3 9.92 % → 10.11 % (one more tempo type-only end to end). DRT pin re-pinned: byte-identical (no rise, no changed count).
- Acceptance:
  - refusal by design: `npx vitest run packages/front/test/record-unknown-widening-model.test.ts` → 7 passed (negative tests: TSL-E101 for `Stamped`, `stamp`, `resourceIdentity`; no TSL-E106 for an open bag; TSL-E104 for `Record<number, V>`, TSL-E106 kept for `Record<never, V>`); report lists the module refused by design
  - `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (110 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean; `pnpm check` → deferred to §9 step 5
  - DRT re-pin: `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` → PASS, `pr.json` copied, byte-identical; check-step 80 → exit 0, "0 rise(s), 0 stale module(s)"; `packages/cli/test/drt-gate.test.ts` → passed (in the cli suite run)
  - digest: `pnpm ts-lean verify --gate --report .tmp/verify-report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass; `packages/cli/test/verify.test.ts` → passed (cli suite)
  - censuses: `node --experimental-strip-types scripts/tsl-census.mjs` and `node scripts/tsl-census.mjs --corpus generality` → exit 0; check-steps 71-census-freshness and 88-census-generality-fresh → exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (681 tasks valid, 1 warning: stale tracker, by design on a branch); generators re-run twice byte-identical (`gen-tsir-goldens`, `gen-corpus-lean`: clean tree); no tracker edits on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty); `git diff --stat main...HEAD`: 23 files, all inside touches.
- Pre-review gate: `npx vitest run packages/front` → 132 files, 8127 passed; `npx vitest run packages/translate packages/cli` → 204 files, 4059 passed; check-steps one at a time (node -e import(...).run()): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr, 88-census-generality-fresh → each exit 0.
- Implementer mutations: (1) drop the new `indexInfos(type).length === 0` conjunct of the TSL-E106 guard → killed by `types.test.ts` "Record<string, number> maps through the mapped-type fact" and 7 tests of `record-unknown-widening-model.test.ts`; (2) delete the TSL-E106 return of the guard → killed by `record-unknown-widening-model.test.ts` "refuses a numeric index signature TSL-E104 and a key-less mapped type TSL-E106" and "never reports the unresolved-mapped-type refusal for an open bag", and `types.test.ts` "refuses an unresolved mapped return".
- Full check: not run (§7: no exception (a)/(b) applies).
- Open: none. Next: T-P2-142 after T-P0-46; T-P2-143.


### 2026-12-13T03:40Z · wf54-rev-T-P2-25 · review → in-progress (changes requested)
- Reviewed (§9 steps 1-4): diff vs Goal/Deliverables, tracker diff empty, touches amendment (no active task lists `packages/front/src/**`; T-P2-121 blocked), report and proof docstring. Re-ran: `npx vitest run` of record-unknown-widening-model, types, call-flows, callable-object-types, adapter-effect, lower-panic (front) and translate sourcemap → 7 files, 846 passed; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning, by design on a branch). The deviations 1-4 are acceptable on their own (H-14 withdraws TslValue; the takesOptLenIdx regression is conservative and pinned).
- Probe at `extractProgram` / `ts-lean extract` + `ts-lean translate` (throwaway fixtures in the worktree's `.tmp/probe`, `.tmp/probe2`), branch vs a clean `main` worktree, found a silent wrong model that this change introduces:
- [ ] **F1 (soundness, blocks approval): a checker-typed Record whose key is not exactly `string` now maps to `map str V`.** `Record<symbol, number>` as a field (`interface Sym { m: Record<symbol, number> }` → typeOnly, field `{k:"map",key:{k:"str"}}`), a parameter and a result (`symF = (m: Record<symbol, number>): Record<symbol, number> => m` → extracted, Lean `def symF (m : (TsLean.JsMap TsLean.JsNum)) : … (TsLean.JsMap TsLean.JsNum)`); the same for `Record<Uppercase<string>, number>` and `Record<\`a${string}\`, number>` (both extracted as `map str num`), and `viaAlias = (m: SR): SR => m` with `type SR = Record<symbol, number>` extracts although the alias itself is refused. On `main` all of these were TSL-E106. The alias spelling refuses them: `type SR = Record<symbol, number>` → TSL-E102 (`symbol`), `type UR = Record<Uppercase<string>, number>` → TSL-E110 (string-mapped type). So the change contradicts the Goal's "the same TSIR `map` its alias declaration maps to", and models symbol keys as string keys (and pattern-keyed records as all-string maps: DRT generates keys outside the TypeScript type, ADR-EL-006). Root cause: `tsapi.ts#indexInfos` reports every non-`Number` key (ESSymbol, template literal, string mapping) as `"string"`, and the relaxed TSL-E106 guard now lets those mapped types reach the index-signature branch of `mapObject`, which trusts `info.key === "string"`. Fix: accept only an index key that is exactly `string` (e.g. report the key kind precisely in `IndexInfo` — string / number / symbol / pattern — or expose the key type and require it to map to plain `str` like the `Record` branch's `isMapKey`), refuse symbol keys TSL-E102 and template / string-mapping keys TSL-E110 as the alias path does; add negative tests (field, parameter, result) for `Record<symbol, V>`, `Record<Uppercase<string>, V>` and `Record<\`a${string}\`, V>` to `record-unknown-widening-model.test.ts`, and record the mutation that drops the new key check with its killing test. `packages/front/src/tsapi.ts` would need a §6.3 touches amendment (checked: no claimed / in-progress / review task lists it or `packages/front/src/**`).
- [ ] **F1b (pre-existing, same root):** on `main` the literal index signature `{ [k: symbol]: number }` already extracts as `map str num` (probe `symLit`). Fix it with the same key check (it is the same branch), or file it as a task if you keep F1 narrower; say which in the handoff.
- [ ] After the fix: re-run the generators (TSIR goldens → Lean corpus → digest) and both censuses and state whether any corpus/census declaration moved (none is expected to use a symbol or pattern-keyed Record), then the pre-review gate as before.
- Mutations: not run (bounced at step 3; the next review runs them on the fixed diff). Cheap gates: check-plan exit 0; typecheck and the full package suites were not re-run for this bounce.

### 2026-12-13T02:35Z · wf54-impl-T-P2-25 · in-progress → review (review findings fixed)
- [x] **F1 fixed** (commits 91d5ebbdc, 36ac1b5be). `tsapi.ts#IndexInfo` gains `keyType` (the signature's declared key type; `key` keeps its "numeric or not" meaning, so `lower/call-flows.ts` is unchanged). `types.ts#mapObject`'s index-signature branch now maps `info.keyType` through `mapType` exactly as the `Record` branch maps the alias spelling's key, and returns `{k:"map", key, value}`: `symbol` → TSL-E102, a string mapping (`Uppercase<string>`) → TSL-E110, same codes and messages as `type SR = Record<symbol, number>` / `type UR = Record<Uppercase<string>, number>`. Probe (`.tmp/probe3`, the reviewer's cases): `Sym` field, `symF`, `viaAlias` → TSL-E102; `Up` field, `upperF` → TSL-E110; `okF`, `roF`, `strLit` unchanged (`map str num`).
- **Deviation (template literal keys):** the finding asked to refuse template-literal keys TSL-E110 "as the alias path does". The alias path does not refuse them: on main and on this branch `type TR = Record<\`a${string}\`, number>` is type-only and maps to `map str num`, because `mapType` maps a template literal to `str` by decision T-P0-74 (types.ts: a claim proven over `str` holds on the pattern's strings; the pattern is a refinement the model drops, as for a standalone `x: \`a${string}\``). Refusing it only on the checker-typed spelling would break the Goal's "the same TSIR `map` its alias declaration maps to" and contradict T-P0-74. So a template key maps to `str` in every spelling (alias, checker-typed `Record`, literal `{ [k: \`a${string}\`]: V }`), and a test pins it. If the reviewer or owner wants pattern-keyed maps refused, that changes T-P0-74's policy for all three spellings and should be a separate task.
- [x] **F1b fixed here** (not filed): `{ [k: symbol]: V }` goes through the same branch and is now TSL-E102 in a field (`SymbolIndexed`) and a parameter (`symbolIndexIn`). On main it extracted as `map str num`.
- Tests (`record-unknown-widening-model.test.ts`, new describe block "an index key that is not string maps as its alias spelling maps it (T-P2-25 F1)", 5 tests; fixture += 15 declarations): alias declarations `SymbolLookup` E102 / `UpperLookup` E110; fields `SymbolKeyed`, `ReadonlySymbolKeyed` E102, `UpperKeyed` E110 (exact messages); parameter `symbolIn`, result `symbolOut` (`(m: Record<string, number>): Record<symbol, number> => m`, so the result type alone refuses), refused-alias parameter `symbolAliasIn` → E102; `upperIn`, `upperOut` → E110; F1b `SymbolIndexed`, `symbolIndexIn` → E102; template `PatternLookup`, `PatternKeyed` (Record, alias and literal index fields), `samePattern` → `map str num`. `npx vitest run packages/front/test/record-unknown-widening-model.test.ts` → 12 passed.
- Implementer mutations: (M1) the key is `{k:"str"}` again, its type unread → killed by 3 tests of the new block (field, parameter/result, F1b); (M2) the key's diagnostic is ignored (`if (isDiagnostic(key) && false)`) → killed by the same 3; (M3) the defensive `isMapKey` guard removed → survives, equivalent on every reachable input: after `number` is refused above and a union key is split into one signature per member, every key that maps is `str` (probed: `string`, `` `a${string}` ``, `` `${number}` `` → `str`; a branded `string & {…}` key → TSL-E108 from `mapType`; `<K extends string> Record<K, V>` → TSL-E122); the guard carries no checker read, so the lower-panic sweep does not track it; (M4, tsapi) `keyType` taken from `info.valueType` → killed by 10 tests (`types.test.ts` and `record-unknown-widening-model.test.ts`). The first version put `typeText(info.keyType)` in the E113 message; `lower-panic.test.ts` flagged it as an uncontained, unreached checker read (2 failures), so 36ac1b5be dropped the read.
- touches amended (§6.3): `packages/front/src/tsapi.ts` (the key type has to come from the adapter). Checked on main: no claimed, in-progress or review task lists it or `packages/front/src/**` (the only other active task, T-P2-64, touches `packages/front/test/mutation-*`).
- Generators re-run after the fix, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0, no diff; `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0, no diff; `pnpm ts-lean verify --gate --report .tmp/verify-report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, digest unchanged; `node --experimental-strip-types scripts/tsl-census.mjs` and `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff. **No corpus, digest or census declaration moved** (no corpus module uses a symbol-, string-mapping- or pattern-keyed Record or index signature). TSIR is unchanged, so the DRT pin is unchanged (check-step 80 below).
- Cheap gates (on 36ac1b5be): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (681 tasks valid, 1 warning: stale tracker, by design on a branch); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed path is inside touches.
- Pre-review gate (on 36ac1b5be, load 10-17): `npx vitest run packages/front` → 132 files, 8132 passed; `npx vitest run packages/translate packages/cli` → 204 files, 4059 passed; check-steps run one at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr (drt PASS), 88-census-generality-fresh → each exit 0.
- `pnpm check` → deferred to §9 step 5. The branch is based on 17495f858; main has 6 newer commits. The reviewer rebases it at step 5.
- Open: the template-literal-key deviation above is for the reviewer to accept or bounce.
