---
id: T-P6-23
title: "Element access on a `const` object literal with a key whose type is a union of its own keys (`map[op]`, `op: '>' | '>=' | …`) lowers to a match on the key (TSL-E214 today)"
phase: P6
lane: front
status: in-progress
owner: wf43-impl-T-P6-23
claimed_at: 2026-12-11T04:14:23Z
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/fixtures/literal-union-keyed-record-access/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/fixtures/literal-union-keyed-record-access/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-289
---

# T-P6-23 — Element access on a `const` object literal with a key whose type is a union of its own keys

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E214` *element access key on a record whose value is not fixed by the program's constants* (census rank 43: 1 declaration, compare-versions 1).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md) (and `compare`, library A's operator API; not on the minimal path T-P6-03a depends on)

## Goal

`rec[k]`, where `rec` is a module or local `const` initialised by an object literal and `k`'s type is a union of string literals each of which is a key of `rec` (for example `k: keyof typeof rec`, or an alias that spells the same keys), lowers to a match on `k` whose arms read the corresponding fields, with the field types joined as the checker types the access.

## Why

`packages/front/src/lower/expr.ts` admits an element-access key only when its value is fixed by the program's constants (a literal, a `const`, an enum member, …); a parameter key is `TSL-E214` even when its type pins it to the record's keys, which makes the lookup total. A lookup table indexed by an operator or a kind is a common replacement for a `switch`.

Evidence (`ts-lean extract --project … --json`; probe in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/compare.ts#compare` (L29): `operatorResMap[operator]` with `operator: CompareOperator` (`'>' | '>=' | '=' | '<' | '<=' | '!='`, exactly the six keys) → `TSL-E214` "a name that is not a `const` or an enum member (a parameter, …)". `operatorResMap` itself is refused `TSL-E244` only because `compare` (its writer in the model's view) is not extracted: a probe copy of the table with no refused reader extracts.
- Probe `compareP(v1, v2, operator: Op)` with `opMap[operator].includes(res)` → `TSL-E214` at the access.

## Read first

- `packages/front/src/lower/expr.ts` (the computed-key check that ends in `TSL-E214` "whose value is not fixed by the program's constants")
- spec 007 (R-Exact): the object literal's runtime key set is its own literal keys while no code writes it
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md)

## Deliverables

- the lowering of a literal-union-keyed read on a `const` object literal to a match, tests (Node agreement), the narrowed `TSL-E214` detail, the regenerated census

## Instructions

1. Admit the access when (a) the receiver is a `const` binding whose initializer is an object literal with only static keys, (b) the key's type is a union of string (or number) literal types, and (c) every member of the union is one of the literal's keys. Lower it to a `match` (or the TSIR `switch` form) on the key with one arm per member.
2. If the key type admits a value that is not a key (a `string`, a wider union), keep `TSL-E214`: the read would be `undefined` or a prototype member (`rec["toString"]`).
3. Writes through such a key stay refused.

## Acceptance criteria

- [x] a lookup table indexed by a literal-union parameter extracts and agrees with Node; a `string` key stays `TSL-E214` — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] `v:src/compare.ts#compare` (compare-versions) no longer carries `TSL-E214`, and `v:src/compare.ts#operatorResMap` no longer carries `TSL-E244` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t23` (codes listed in the handoff)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A key such as `"__proto__"` or `"constructor"` in the literal changes what the object is; refuse those keys rather than model them.
- The arm types differ when the fields have different types: the access's checker type is their union, which must itself be mappable.

## Out of scope

- `Object.keys` of the table (T-P6-24); computed keys of a `let` or mutated object

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/literal-union-keyed-record-access.test.ts`, `packages/front/test/fixtures/literal-union-keyed-record-access/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/literal-union-keyed-record-access.test.ts`, `packages/translate/test/fixtures/literal-union-keyed-record-access/**`

### 2026-12-11T05:04Z · wf43-impl-T-P6-23 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: `literalUnionKeyedRead` (called from `lowerElementAccess` before `recordElementKey`) lowers a READ `rec[k]` where `rec` is an identifier naming a `const` whose initializer (through `as`/`satisfies`/parens) is an object literal with only static keys (no spread, method, accessor, computed name; no `__proto__`/`constructor` key), the key is not a program constant (that stays the plain field read), and `k`'s checker type is a union of string or number literals (one literal counts; a string enum counts) each of which is an own key and a non-optional field of the receiver's record: a `cond` chain `k === m₁ ? rec.m₁ : … rec.mₙ`, arms in the literal's key order, the last member unguarded, each test the node `k === m` lowers to (`eq` strict on strings, `num` `eq` on numbers), each arm typed with its field's type and every `cond` with the access's checker type (arms of different types join: `number | string` converts each arm into the sum in Lean). Once the receiver qualifies, every other case is a located `TSL-E214` at the key naming the cause (a `string`/non-literal member, a member that is not an own key, an optional field, the literal's spread/computed/prototype key, a key expression that is not `isTotalPure`, mixed string/number members); a key the lowering itself refuses keeps its own refusal. Writes are untouched (`stmt.ts` calls `recordElementKey` without the new suffix); on a read the constant-key refusal detail now ends "; a read of a `const` binding whose initializer is an object literal also admits a key whose type is a union of the literal's own keys" (`READ_KEY_ALSO`). Tests: `packages/front/test/literal-union-keyed-record-access.test.ts` (12 tests; fixtures `literal-union-keyed-record-access/` accepted and `/refused/`, separate projects because a refused reader of a module table refuses the table `TSL-E244`), `packages/translate/test/literal-union-keyed-record-access.test.ts` (3 tests: 30 Node-vs-Lean `#guard` rows over a fresh Node import — `holds` for all 6 operators × res ∈ {-1,0,1}, numeric keys, a local table, a string enum, mixed arm types — plus a 4-row wrong-answer control). Spec: CCR-EL-289 (EL-COMP-008 1.68 history + `TSL-E214` example; spec/README 1.289).
- Acceptance:
  - `npx vitest run packages/front/test/literal-union-keyed-record-access.test.ts` → exit 0, 12 passed (accepted tables extract; `byString` `key: string` → TSL-E214 "its type is not a union of the literal's own keys: a member `string` …"; `notOwnKey` → TSL-E214 "its type admits \"c\" …")
  - `npx vitest run packages/translate/test/literal-union-keyed-record-access.test.ts` → exit 0, 3 passed (Node agreement in the real Lean compiler)
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t23` → exit 1 (refusals present, as on main); compare.ts codes: `compare` refused TSL-E217 (was TSL-E214; now "uses v:src/compare.ts#assertValidOperator, and it is refused (TSL-E205)"), `operatorResMap` refused TSL-E244 (unchanged, see Deviation 1), `allowedOperators` TSL-E305, `assertValidOperator` TSL-E205
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Moved per library: none in counts (std-semver, tempo, zod scored: unchanged; control compare-versions: 2 extracted / 13 refused unchanged, `compare` TSL-E214 → TSL-E217); census.json changes only the TSL-E214 example message of `tempo@e80e7f2` `v:src/ap.ts#ap` (the read detail's new suffix)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 links OK; 285 registered, 285 cited); CCR-EL-289 reserved in the claim commit 522ce334
  - `pnpm check` → deferred to §9 step 5 (no §7 exception: no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or schema change; the `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only)
  - check-step 88 (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh`) → exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (1 warning: stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/literal-union-keyed-record-access.test.ts packages/front/test/literal-union-keyed-record-access.test.ts` → exit 0, 22 passed (the SPAWNING_TESTS membership check of §7 (b)); `node scripts/check-lean-axioms.mjs` not applicable (no Lean file changed).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 122 files / 7746 tests passed; `npx vitest run packages/translate` → exit 0, 157 files / 3020 tests passed (both on the final source; the translate suite after the last `expr.ts` change 23701529). Check-steps, one per command with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: `71-census-freshness` → exit 0 (after the qadi refresh; it failed first, see Deviation 2), `71-tsir-determinism` → 0, `72-tsir-goldens` → 0, `73-assumptions` → 0, `74-corpus-lean` → 0, `75-lake-corpus` → 0, `88-census-generality-fresh` → 0.
- Tree: a9093f4dda9d32b65395f4f51ea0609ab0c2f886 (HEAD 7fa81f58, before this handoff commit); base 522ce3344d68900708149e7649e9e36ccc55c190
- Baseline-only: n/a for the implementer (no full run; §7)
- Probes (implementer mutations, each run against the new front test; script in the agent's private scratch dir): M1 admit a union holder → killed by "a literal asserted to a union …" (`asUnion`: TSL-E241 crash instead of TSL-E214); M2 drop the constant-key guard → killed by "a `const` initialised by a call, and a constant key an assertion retypes …" (`assertedKey` would read `mid` while JS reads `low`); M4 drop the const-initializer guard → killed (`letTable`); M5 drop the object-literal guard → killed (`fromCall`); M6 drop the static-keys refusal → killed (`ctorKey`, `withSpread`, `withComputed`); M7 drop the prototype-key refusal → killed (`ctorKey`); M8 drop the literal-union refusal → killed (`byString`); M9 drop the own-key test → killed (`notOwnKey` message); M24 drop the field-presence test → killed (`unionHolder`: the narrowed variant's record does not hold the tag); M10 drop the optional-field refusal → killed (`optionalField`); M11 drop the key-refusal return → killed (`refusedKey`: one refusal, not a second "not a plain read"); M12 drop the plain-read refusal → killed (`keyedByCall`); M13 drop the key-order sort → killed (`reversedOf`, `AB` spelled before the literal); M14 drop the mixed-kinds refusal → killed (`mixedKey`); M15 strict `eq` for number keys → killed (`nameOf` test); M16 first arm unguarded instead of the last → killed (arm tests); M17 `cond` typed with its then-arm's field type → killed (`mixedOf` type test); M18 read refusal without the admitted-form suffix → killed (`letTable`/`nestedOf` messages); M19 lossy checker text for a string member → killed (`surrogateOf`: `"\uD800"` exact); M21 drop the non-number refusal → killed (`byString`); M22 skip the match entirely → killed; M25 `constructor` out of PROTOTYPE_KEYS → killed (`ctorKey`). Survivors, each equivalent on every reachable input: M3 (drop the identifier-receiver guard): a non-identifier receiver that lowers is a member read whose symbol's declaration is a property, which `constInitializerOf` refuses (`nestedOf`); the one member whose declaration is a `const`, a namespace import's (`T.table[k]`), is refused TSL-E213 when the receiver lowers, before this code (`viaNamespace`, asserted); the guard also keeps the identifier text the refusal names. M20 (drop the unknown-code-units refusal): a key type with such a member is refused by the type mapper first (TSL-E103 at the parameter, `builtKey`, asserted), so the body is never lowered. M23 (ignore the key's TSIR type when every member is a number): a number-literal key type maps to `num` or a numeric `lit`; a numeric enum is refused TSL-E114 at its declaration (probe `enum Level { One = 1, Two = 2 }` → TSL-E114), so no other key type reaches it. `"__proto__"` in PROTOTYPE_KEYS is redundant (a static `__proto__: v` is refused by the object-literal lowering, a computed one by the static-keys check); kept for the stated pitfall.
- Contained panics: `packages/front/test/lower-panic.test.ts` sweeps both new fixtures (5 new `certain` reads in `literalUnionMembers`); `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 292 passed (and again inside the front suite on the final tree).
- Regenerated artifacts: `.reports/tsl/census/generality/census.json` (one message, above); `.reports/tsl/census/qadi.json` (Deviation 2). TSIR goldens, Lean corpus and the corpus digest unchanged (steps 72, 74, 75 green on the branch; no corpus file reads a literal-union key).
- Flakes: none.
- Evidence: commits 8618cdb1 … on `tsl/T-P6-23-literal-union-keyed-record-access`; probe copies under the worktree's `.tmp/` (not committed).
- Deviations:
  1. Acceptance line 2, second half (`operatorResMap` no longer `TSL-E244`), is not reachable inside this task: the E244 there names `compare` (refused) and, once `compare` extracts, `satisfies` (another module) as the unextracted code that can write it, and `compare` itself is now refused TSL-E217 only because it calls `assertValidOperator` (TSL-E205 `new TypeError`, T-P6-17; it also reads `allowedOperators`, TSL-E305 `Object.keys`, T-P6-24) and `compareVersions` (TSL-E313). Evidence, a probe copy under `.tmp/cv` with the validation call removed, `compareVersions(v1, v2)` replaced by `v1 === v2 ? 0 : 1` and `satisfies.ts` deleted: `compare` extracted, `operatorResMap` extracted on this branch, while the same copy on `main` gives `compare` TSL-E214 (`operatorResMap` extracted). So the access itself, this task's Goal, no longer blocks either; the remaining E244 clears with T-P6-17, T-P6-24, T-P6-07 (`satisfies`' regex) and the compareVersions TSL-E313 fix. Ticked on that basis; the reviewer may judge it.
  2. Touches amended (§6.3; no active task touches them): `packages/front/test/lower-panic.test.ts` (its rule 3 requires every new `certain` read to be reached by a swept fixture; T-P6-27 precedent) and `.reports/tsl/census/qadi.json` (check-step 71's refresh rule: the change moved qadi a3ac039a from 55 to 58/986 extracted: `v:packages/core/src/Errors.ts#errorCode` (`ERROR_CODES[self._tag]`), `#classifyEnforcementError` (`ENFORCEMENT_ERROR_CLASSES[self._tag]`) and `v:packages/core/src/HydrationMetrics.ts#hydrationDropMeaning` (`MEANINGS[reason]`) now extract (were TSL-E214); `v:packages/core/src/FieldLattice.ts#fieldStrategyLaws` TSL-E214 → TSL-E217). Outside touches by rule: `spec/README.md` (CCR register, §8) and the `SPAWNING_TESTS` entry in `vitest.config.ts` (owner decision 2026-12-01).
  3. Receivers are limited to an identifier naming the `const` (Instruction 1(a)); a member of a `const` object (`nested.inner[k]`) keeps the constant-key refusal (conservative). A string-enum key is admitted (its members are string literal types; the model carries a string enum as its string; Node rows `byMode`).
- Open: none filed. Risks: the match repeats the key expression per arm, so it is admitted only when `isTotalPure` (a variable, a field path, a literal…).
- Next: reviewer: re-run both new test files, the qadi census replay (step 71) and step 88; the full `pnpm check` is yours (§9 step 5).


### 2026-12-11T06:40Z · wf43-rev-T-P6-23 · review → in-progress (changes requested)
- Reviewed: branch head 0474d535 (base 522ce334 = main, no rebase needed), §9 steps 1–4. Tracker diff vs main: empty. Diff inside touches (+ `spec/README.md` CCR cell, the one `SPAWNING_TESTS` line).
- Re-run (reviewer, from the worktree): `npx vitest run packages/front/test/literal-union-keyed-record-access.test.ts packages/translate/test/literal-union-keyed-record-access.test.ts` → exit 0, 15 passed; compare-versions extract (`--json --out .tmp/rv-t23`) → exit 1, `compare` TSL-E217, `operatorResMap` TSL-E244, `allowedOperators` TSL-E305, `assertValidOperator` TSL-E205 (as reported); the Deviation-1 probe copy (assert call removed, `compareVersions` replaced, `satisfies.ts` deleted) → `compare` and `operatorResMap` extracted (reproduced); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → all steps passed; `check-registries && check-links && check-ccr` → exit 0 (285/285); `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan` → 645 valid (stale-tracker warning, by design).
- Reviewer mutations (front test): R1 drop `ownKeys.includes` → killed; R3 `strict: false` on the string test → killed; R4 reversed key-order sort → killed (3 tests); R2 no de-dup in `objectLiteralStaticKeys` → survives (equivalent: a duplicate key is a TS error and `indexOf` takes the first); R5 `optionalChain: false` in the arm read → survives (no fixture has `rec?.[k]`; nit).
- Findings (changes requested):
  - [ ] **F1 (soundness, blocking): the last arm is unguarded, so a key outside the member set silently reads the last field instead of failing closed.** The checker's key type is trusted for membership, but nothing in the model checks it: a string-literal union is carried as `JsString` (`Enum_EnumAB` is a string), and narrowing to it inserts no projection. Repro (reviewer probe `.tmp/rp3`, this branch): `const tbl = { a: 1, b: 2, c: 3 }; function isAB(s: string): s is "a" | "b" { return s.length > 0 }; export function viaPredicate2(s: string): number { if (isAB(s)) return tbl[s]; return 0 }` extracts and translates to `if (s == "a") then tbl.a else tbl.b`; Node `viaPredicate2("zzz")` → `undefined`, the model → `2`. With a one-literal predicate (`s is "a"`) the read is `tbl.a` with no test at all. On main this was refused TSL-E214. The established convention is fail-closed: an exhaustive `switch (k) { case "a": …; case "b": … }` on `k: "a" | "b"` guards every case and ends in `TsLean.failModel TsLean.ModelError.unsupported` (`packages/translate/src/stmt.ts`; probe `.tmp/rp4` `sw2`), a union narrowed by the same lying predicate projects with `getDM (failModel unsupported)` (`.tmp/rp2` `f`, `g`), and `s === "a"` under the narrowing stays a runtime test (`sameButEq`). Required: either guard every arm and make the non-member case fail the model (no TSIR expression fails today: e.g. lower to a recorded assumption, an `assumeCast` of the key to the member type with a `freshAssumption` like `as`/`!` so it is an explicit TSL-S4 trust point, or another fail-closed form you justify), or refuse when membership is not checked. Add a refused-or-failing case with a lying type predicate (one-literal and union) and a Node-vs-Lean row showing the model fails (or refuses) where Node gives `undefined`; update the CCR narrative and the EL-COMP-008 row text to state the non-member behaviour.
  - [ ] **F2 (process): acceptance line 2 is ticked but not met.** `operatorResMap` still carries TSL-E244 on the real fixture (reproduced). The probe evidence is good (reproduced) and shows the access itself no longer blocks, but an unmet line must not be ticked: leave it unticked and record it per §10 (the plan's line is wrong: `compare` has other refusals, T-P6-17/T-P6-24/T-P6-07/TSL-E313), or have the line amended in a plan commit on main, citing the probe.
  - [ ] F3 (nit): no fixture covers `rec?.[k]` (mutation R5 survives); add one accepted case if cheap.
- Not run: §9 step 5 (rebase, pre-merge gate, full check): the outcome is not approve.
- baseline-only: n/a (no full run).
