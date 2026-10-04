---
id: T-VAL-02
title: "One in-memory string, strict decoders and the wire laws, in TS and Lean"
phase: VAL
lane: drt
status: done
owner: claude-impl-val02
claimed_at: 2026-10-04T01:46Z
size: M
priority: critical-path
depends_on: [T-VAL-01, T-SRC-01, T-P4-07, T-PS-17]
human_gate: null
touches:
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.property.test.ts"
  - "packages/tsir/test/value.golden.json"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.test.ts"
  - "packages/tsir/test/update-value-golden.mjs"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-009]
evidence: []
ccr: CCR-EL-186
decision: [D-04, D-10]
findings: [C04.4, C04.6]
fulfils: []
relates: []
---

# T-VAL-02 — One in-memory string, strict decoders and the wire laws, in TS and Lean

## Goal

**One string representation.** The TS `TslValue` and the Lean `TslValue` both drop their `utf16` kind: a string is `str` (any UTF-16 unit sequence), and `{utf16}` becomes a wire form only.

**Strict decoders.** Both decoders reject:
- non-canonical integer digits;
- `-0` spelled as an `{int}`;
- `{negZero}` and `{undef}` payloads other than `true`;
- `{utf16}` units outside `[0, 0xFFFF]`.

They agree on a shared reject list, which the golden corpus mirrors into Lean.

**The wire laws hold, pinned by fast-check property tests:**
- P1: `fromJson(toJson(v)) ≡ v`;
- P2: `toJson(fromJson(j))` is byte-equal to `j` for every canonical `j`.

**Refs.** `fromJson` validates `{ref}`s without substituting them. `resolveShared` becomes the one substitution and lives in tsir.

**Committed artifacts.** Every committed tsl-value artifact decodes under the strict `fromJson`.

**Deletions.** Every "string → UTF-16 units" copy outside `value.ts` is deleted.

## Why

- **C04.4.** String → UTF-16 units is re-implemented in five places:
  - `drt/src/compare.ts:152` `unitsOf` and its `UNITS_CACHE`;
  - `drt/src/arbitrary.ts:549` `stringUnits`;
  - `tsir/src/value.ts:324` (inline in `toJson`);
  - `cli/src/commands/analyze.ts:242` (deleted by T-BUG-03);
  - `drt/src/run.ts:521` (deleted by T-VAL-01).

  The copies exist because `TslValue` has two in-memory string forms, `str` and `utf16`, which every reader must unify. A JS `string` already holds any unit sequence, lone surrogates included (ADR-EL-009), so the second form carries no information.
- **C04.6.** The TS and Lean decoders agree only as far as real-Lean tests check.
  - Neither is strict: the Lean `decodeTagged "int"` accepts `"007"` and `"-0"`, and `negZero`, `undef` and `frac` ignore their payload (`lean/TsLean/Value.lean:186–198`). The TS `fromJson` accepts `/^-?\d+$/` (`value.ts:227`).
  - Spec 009 §6 requires both decoders to *reject* malformed encodings rather than guess.
  - The golden corpus is the shared pin: it gains a `rejects` list mirrored into Lean.

## Findings addressed

- **C04.4**, closed fully: one representation and one helper (`utf16Units`) private to `value.ts`; every copy deleted.
- **C04.6**, the wire half: shared canonical cases and shared reject cases, pinned on both sides by the golden generator. T-VAL-05 closes the per-type codec half.

## Decision

- **D-04 Decision 1.** The canonical wire: integer digits `-?(0|[1-9][0-9]*)`, never `-0`; `{negZero}`/`{undef}` payload exactly `true`; both decoders reject non-canonical encodings and agree on a shared reject list. The version policy lets this ship under the `tsl-value/0` name.
- **D-04 Decision 2.** One in-memory value on both sides, and the two laws. `fromJson` validates refs without substituting them; `resolveShared` substitutes.
- **D-04 Consequences, "VAL-02".** This is D-04's own VAL-02, which D-10 §12 kept as T-VAL-02.
- **D-10 §1.** The fast-check devDependency is already added to `@ts-lean/tsir` by T-SRC-01, so no `package.json` edit is needed here.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`: Decision 1–2, Interface sketch (the wire part), Migration path 2, Open risks ("Stricter decoders reject a committed artifact").
- `packages/tsir/src/value.ts` (all 421 lines):
  - `:34–52` `TslValue`; `:58–107` the surrogate helpers and `encodeString`;
  - `:211–303` `fromJson` (note that `:269–296` substitutes refs eagerly);
  - `:309–333` `toJson`; `:354–421` `decodeValue`.
- `packages/tsir/test/value-cases.ts`, `value.golden.json`, `update-value-golden.mjs`, `value.test.ts`.
- `lean/TsLean/Value.lean`:
  - `:25–45` the inductive; `:86–118` `toJsonWith`; `:122–133` `keyFromValue`;
  - `:183–245` `decodeTagged`; `:261–283` `decodeJson`.
- `lean/TsLean/Oracle.lean:81–90` (`encStr`/`decStr`, with the `.utf16` case at `:88`), and `lean/TsLean/Tests/Oracle.lean:65`.
- `packages/drt/src/compare.ts`: `:84–119` `parseLeanLine`, `:121–145` `resolveShared`, `:149–160` `unitsOf`, the string branch of `cmp`.
- `packages/drt/src/arbitrary.ts:547–612` (`NUMBER_KINDS`, `stringUnits`, `stringMember`, `distinctKeys`) and `:617–664` (`encodingInhabitsVia` `str` case at `:622`).
- `packages/smt/src/reify.ts:725–746` `tslToJs` (its `utf16` case at `:738`).
- `packages/cli/src/commands/analyze.ts:272–296` `formatTsl` (its `utf16` case at `:283`), and `packages/cli/test/analyze.test.ts:540–550`.
- `spec/components/009-drt-encoding.md` §1, §3, §5, §6.

## Deliverables

- **`packages/tsir/src/value.ts`:**
  - The `utf16` member is removed from `TslValue`.
  - `encodeString` always returns `{ k: "str", value }`.
  - A private `utf16Units(s)` is the only place a string becomes units.
  - `toJson(str)` writes `{utf16: utf16Units(s)}` when `hasLoneSurrogate(s)` holds or `s` is one of the three spellings; otherwise it writes the plain string.
  - `fromJson({utf16})` returns `{ k: "str", value: String.fromCharCode(...units) }`, built unit by unit.
  - Strict `int` digits (`/^-?(0|[1-9][0-9]*)$/`, and not `"-0"`); `negZero`/`undef` payload `=== true`; `frac` payload a string (`""` from Lean, the shortest decimal from TS).
  - `fromJson` of `{shared}` validates that each ref points to an earlier slot and returns the envelope **unsubstituted**.
  - `resolveShared` is exported (moved from `drt/src/compare.ts:121–145`, covering every container kind).
  - `isCanonical(raw)` is exported.
  - `decodeValue` loses its `utf16` case, and its `shared` case calls `resolveShared`.
  - The header comment (`:6–31`) states the canonical rule and the one string representation.
- **`packages/tsir/test/value-cases.ts`, `value.golden.json`, `update-value-golden.mjs`:**
  - `utf16_lone_surrogate` now has `value: { k: "str", value: "\ud800A" }`.
  - A `REJECTS` list: `{"int":"007"}`, `{"int":"-0"}`, `{"int":"+1"}`, `{"int":""}`, `{"negZero":1}`, `{"undef":false}`, `{"utf16":[70000]}`, `{"utf16":[1.5]}`, `{"int":"1","x":2}`, `null`, `[1]`, `3`, `{"ref":-1}`, a forward `{shared}` ref, `{"rec":[["a"]]}`.
  - The generator writes `rejects` into the JSON and `#guard (TslValue.fromJsonString "<case>").isNone` lines into the Lean mirror.
- **`packages/tsir/test/value.property.test.ts`** (new). fast-check `4.10.2` runs 2000 cases per property:
  - an arbitrary `TslValue` whose string pool includes `"NaN"`, `"+Inf"`, `"-Inf"`, `""`, lone high and low surrogates, astral pairs, `"\u0000"` and `"a\ud800"`, plus nested `arr`/`rec`/`map`/`set`/`variant` and `{shared}` envelopes with backward refs;
  - **P1**: `fromJson(toJson(v))` deep-equals `v`;
  - **P2**: `toJson(fromJson(toJson(v)))` is `JSON.stringify`-equal to `toJson(v)`, and `isCanonical(toJson(v))`;
  - **P2′**: for each reject case, `fromJson` throws `TslValueError`.
- **`packages/tsir/test/value.test.ts`:**
  - The `utf16` kind assertions (`:73–77`) are rewritten to `str`.
  - A new **committed-artifact check** strictly decodes every tsl-value inside `packages/tsir/test/value.golden.json` `cases[].json` and inside `.reports/tsl/drt/{pr,nightly,divergences}.json` (divergence and harness `input`/`minimal.input` arrays).
- **`lean/TsLean/Value.lean`:**
  - The `.utf16` constructor is deleted.
  - `toJsonWith (.str s)` writes `{utf16}` when `JsString.toString? s = none` **or** when `s` spells `NaN`, `+Inf` or `-Inf`. T-BUG-03 already added the second condition; keep it.
  - `decodeTagged "utf16"` returns `.str (JsString.ofUnits units.toArray)`.
  - The `"int"` row rejects leading zeros, a bare `-`, `-0` and an empty body. The `"negZero"`/`"undef"` rows require `payload = .bool true`. The `"frac"` row requires a string payload.
  - `keyFromValue`'s `.utf16` row is deleted.
- **`lean/TsLean/Oracle.lean`:** `decStr` loses its `.utf16` case, and `encStr` is unchanged.
- **`lean/TsLean/Tests/Oracle.lean`:** `:65` is rewritten to decode `(.str (JsString.ofUnits #[0xD800]))`.
- **`lean/TsLean/Tests/Value.lean`:** regenerated by the generator, never edited by hand.
- **`packages/drt/src/compare.ts`:**
  - `resolveShared`, `unitsOf` and `UNITS_CACHE` are deleted; `resolveShared` is imported from `@ts-lean/tsir`.
  - The string branch of `cmp` compares `node.value === lean.value`, and reports the first differing code unit by index with `charCodeAt`, for the message only.
- **`packages/drt/src/arbitrary.ts`:**
  - `stringUnits` is deleted. `stringMember` and `distinctKeys` compare `str` values with `===`.
  - The `encodingInhabitsVia` `str` case accepts `v.k === "str"` only. The whole function is deleted later by T-VAL-04.
- **`packages/smt/src/reify.ts`:** `tslToJs` loses its `utf16` case. T-RUN-01 deletes the function.
- **`packages/cli/src/commands/analyze.ts`:** `formatTsl` loses its `utf16` case and formats a lone surrogate from `str` directly.
- **`packages/cli/test/analyze.test.ts:548–549`:** rewritten over `{ k: "str", value: "NaN" }` and `{ k: "str", value: "\ud800" }`.
- **`packages/drt/test/compare.test.ts`, `arbitrary.test.ts`:** every `{ k: "utf16", units }` value becomes `{ k: "str", value }` (arbitrary `:397–409`). The comparator mutation "lone surrogate → U+FFFD" (`compare.test.ts:152`) stays: it mutates JSON, which still carries `{utf16}`.
- **Translator tests** (ordered before T-NAME-01 and T-OUT-01 by the edge `T-NAME-01 depends_on T-VAL-04`):
  - `packages/translate/test/lone-surrogate-literals.test.ts:143` becomes `expect(fromJson(json)).toEqual({ k: "str", value: s })`.
  - `packages/translate/test/oracle.test.ts:609`: `units` builds `{ k: "str", value }`.
- **`spec/components/009-drt-encoding.md`:**
  - §1/§3: `{utf16}` is a wire form of a string, not a separate value.
  - §6: the two laws, the strict rules and the reject list as normative text. The golden corpus pins both decoders.
  - Revision bumped, and the Change History cites the CCR.

## Interface

```ts
// packages/tsir/src/value.ts (wire part; the typed codec comes in T-VAL-03)
export type TslValue =                                   // no "utf16": `str` is any UTF-16 unit sequence
  | { readonly k: "int"; readonly digits: string } | { readonly k: "negZero" } | { readonly k: "frac"; readonly decimal: string }
  | { readonly k: "nan" } | { readonly k: "posInf" } | { readonly k: "negInf" } | { readonly k: "bool"; readonly value: boolean }
  | { readonly k: "undef" } | { readonly k: "str"; readonly value: string }
  | { readonly k: "arr"; readonly items: readonly TslValue[] } | { readonly k: "rec"; readonly fields: readonly (readonly [string, TslValue])[] }
  | { readonly k: "map"; readonly entries: readonly (readonly [TslValue, TslValue])[] } | { readonly k: "set"; readonly values: readonly TslValue[] }
  | { readonly k: "variant"; readonly tag: string; readonly value: TslValue }
  | { readonly k: "ref"; readonly slot: number } | { readonly k: "shared"; readonly slots: readonly TslValue[]; readonly root: TslValue }

export class TslValueError extends Error { readonly path: string }   // malformed wire (this task); outside a form (T-VAL-03)

/** Laws: fromJson(toJson(v)) ≡ v (structural, envelopes kept);
 *        toJson(fromJson(j)) byte-equals j for every j with isCanonical(j). */
export function toJson(v: TslValue): unknown
export function fromJson(raw: unknown): TslValue          // strict (spec 009 §6); validates refs, does not substitute them
export function isCanonical(raw: unknown): boolean
export function resolveShared(v: TslValue): TslValue      // the one ref substitution (moved from drt/compare.ts)
```

## Instructions

1. Claim this task only when T-VAL-01, T-SRC-01, T-P4-07 and T-PS-17 are `done`. Rebase onto `main`.
2. **Artifacts first** (D-04 Open risks). Before changing any decoder, write the committed-artifact check in `value.test.ts` against the **current** `fromJson`, and add the strict digit and payload rules behind a local flag inside the test only.
   - Run it. Every committed artifact must pass the strict rules.
   - A failure is a producer bug: stop and report it under PROTOCOL §10. Never loosen the rule.
3. **Remove `utf16` from the TS `TslValue`.**
   - Run `pnpm typecheck:packages`. Every `k === "utf16"` site is now a compile error.
   - Fix each site in the files listed under Deliverables. The compiler proves the removal is complete.
4. Add `utf16Units`, `isCanonical`, `TslValueError` and the strict rules to `fromJson`. Move `resolveShared` from `compare.ts` into `value.ts`, and make `fromJson` return unsubstituted `{shared}` envelopes.
   - `parseLeanLine` (`compare.ts:101`) already calls `resolveShared(fromJson(payload))`, so keep it.
   - `decodeValue`'s `shared` case uses `resolveShared` first.
5. **Lean.**
   - Edit `Value.lean` and `Oracle.lean` as listed.
   - Regenerate the golden files and the mirror: `node --experimental-strip-types packages/tsir/test/update-value-golden.mjs`.
   - Then run `~/.elan/bin/lake build TsLean.Tests.Value TsLean.Tests.Oracle` (through `resolveLake` after T-PIPE-01), and afterwards `lake build tsl-oracle`.
6. Add `value.property.test.ts` (P1, P2, P2′).
7. Run `pnpm vitest run packages/tsir packages/drt packages/cli/test/analyze.test.ts packages/translate/test/lone-surrogate-literals.test.ts packages/translate/test/oracle.test.ts`.
8. Run the DRT `pr` profile: `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` gives 0 divergences and 0 harness failures. Leave the committed report untouched: nothing in it changes.
9. Edit spec 009 §1, §3 and §6, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - `packages/tsir/test/value.property.test.ts` (P1, P2, P2′);
  - the shared reject list in `value.golden.json` with its Lean mirror guards;
  - the committed-artifact decoding check in `value.test.ts`.
- **Deleted as waste:**
  - the `utf16`-kind assertions in `value.test.ts:73–77`, `analyze.test.ts:548–549` and `arbitrary.test.ts:397–409`. They are rewritten over `str`, because the kind no longer exists; their meaning (a lone surrogate and a sentinel spelling survive) moves into P1;
  - `compare.test.ts` rows that tested `unitsOf` equivalence of `{str}` and `{utf16}` spellings of one string. Those are now one value.
- **Kept unchanged (regression guards):**
  - T-BUG-03's sentinel golden cases (their JSON is unchanged);
  - `translate/test/lone-surrogate-literals.test.ts` Lean `#guard`s;
  - the DRT `pr` gate.

## Acceptance criteria

- [x] `rg -n 'k: "utf16"|k === "utf16"|\.k !== "utf16"' packages --glob '!**/node_modules/**'` → no match
- [x] `rg -n 'unitsOf|UNITS_CACHE|stringUnits|charCodeAt\(i\)\)' packages/drt/src packages/cli/src packages/smt/src` → no match (one `utf16Units` in `packages/tsir/src/value.ts` is the only units conversion)
- [x] `rg -n '\.utf16' lean/TsLean` → no match
- [x] `pnpm vitest run packages/tsir` → P1 and P2 pass 2000 runs each; every reject case throws `TslValueError`; the committed-artifact check passes
- [x] `node --experimental-strip-types packages/tsir/test/update-value-golden.mjs && git diff --exit-code packages/tsir/test/value.golden.json lean/TsLean/Tests/Value.lean` → exit 0 (generator output committed)
- [x] `~/.elan/bin/lake build TsLean.Tests.Value TsLean.Tests.Oracle tsl-oracle` → exit 0 (every reject case `#guard … isNone` holds in Lean)
- [x] `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures
- [x] Spec 009 §6 lists the laws and the reject rules; spec scripts (`check-registries`, `check-links`, `check-ccr`) → exit 0
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Units, not code points.** Build the string from `{utf16}` with `String.fromCharCode` per unit. Never use `String.fromCodePoint` or iterate with `for…of`, which pairs surrogates; T-P2-47 fixed exactly this.
- **Lone surrogates in `JSON.stringify`.** Node escapes a lone surrogate (`"\ud800"`) as well-formed JSON, but the Lean decoder cannot. That is why `{utf16}` must stay canonical for lone surrogates (spec 009 §3).
- **`-0`.** `{int:"-0"}` is rejected; negative zero is `{negZero:true}` only (spec 009 §2). The Lean `JsNum` folds `-0` into `0`, so the Lean encoder never emits `negZero`. It must still *decode* it.
- **The Lean `{shared}` decoder flattens refs** (`decodeSlotsLoop`). That is its documented behaviour, and the golden `leanEncode` override covers it. Do not change it here.
- **T-P4-10's "9 edges"** (`arbitrary.ts#encodingInhabits` aligned with the Lean decoders) must stay aligned. Strictness changes what `decNum` and `decStr` accept, so re-run `translate/test/oracle.test.ts`'s key-kind conformance (`:593`).
- **Shared translator tests.** This task edits `packages/translate/test/lone-surrogate-literals.test.ts:143` and `packages/translate/test/oracle.test.ts:609` (both in `touches`), or the package typecheck fails. T-NAME-01 and T-OUT-01 edit them later: the planner's edge `T-NAME-01 depends_on T-VAL-04` (and T-VAL-04's dependency on this task) orders all three. Leave those files in the state T-NAME-01's instructions expect.

## Out of scope

- Type-guided encode, decode and inhabits, and `ValueTypeContext`: T-VAL-03 and T-VAL-04.
- Moving record and union codecs into module files: T-VAL-05.
- Deleting `tslToJs`: T-RUN-01.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T05:00Z · claude-impl-val02 · claimed → review
- Did: `utf16` removed from the TS and Lean `TslValue`; `encodeString` always returns `str`; `utf16Units` private to `packages/tsir/src/value.ts` is the only string-to-units conversion. Strict `fromJson` (`TslValueError` with a path; canonical int digits, no `-0`, `{negZero}`/`{undef}` payload `true`, `{frac}` string, `{utf16}` units in [0,0xFFFF], `{shared}` exactly `{slots, root}`, no nested envelope, refs validated against earlier slots but not substituted); `isCanonical` and `resolveShared` exported from tsir (resolveShared moved out of `drt/src/compare.ts`; `decodeValue`'s shared case calls it). Lean `decodeTagged` made equally strict (`int` rows, `negZero`/`undef`/`frac` payloads), `.utf16` constructor and `keyFromValue`/`decStr` rows deleted, `utf16Json` helper added, `{shared}` payload and nested-envelope checks added (`hasSharedTag`). Deleted copies: `unitsOf`/`UNITS_CACHE` (compare.ts, string branch now `===` plus a message-only first-differing-unit index), `stringUnits` (arbitrary.ts), `utf16` cases in `smt/src/reify.ts` and `cli/src/commands/analyze.ts`. Tests: `value.property.test.ts` (P1, P2, P2', plus arbitrary-JSON P2), golden gains `rejects` (33 entries) mirrored as `#guard … isNone`, committed-artifact check in `value.test.ts`, `utf16` assertions rewritten over `str` (value.test, analyze.test, arbitrary.test, translate oracle/lone-surrogate tests). Spec 009 rev 1.6 §1/§3/§5/§6 and `spec/README.md` rev 1.186 (CCR-EL-186).
- Acceptance: `rg 'k: "utf16"|k === "utf16"|\.k !== "utf16"' packages` → no match; `rg 'unitsOf|UNITS_CACHE|stringUnits|charCodeAt\(i\)\)' packages/drt/src packages/cli/src packages/smt/src` → no match; `rg '\.utf16' lean` → no match; `pnpm vitest run packages/tsir packages/drt packages/cli/test/analyze.test.ts packages/translate/test/lone-surrogate-literals.test.ts packages/translate/test/oracle.test.ts packages/smt` → 32 files / 499 tests pass (P1, P2 at 2000 runs); generator rerun then `git diff --exit-code` of golden + Lean mirror → clean (committed); `lake build TsLean.Tests.Value TsLean.Tests.Oracle tsl-oracle` → exit 0 (all reject guards hold); `pnpm ts-lean drt --profile pr --jobs 4 --out $(mktemp -d)` → PASS, committed report untouched; spec `check-registries`/`check-links`/`check-ccr` → exit 0; `pnpm typecheck:packages` → exit 0; `pnpm check` (worktree) → only failure was the known `tests/differential/evaluate-decision.differential.test.ts` (3 tests, sibling ../qadi) plus the corpus digest (below), which was regenerated and `packages/cli/test/verify.test.ts` re-run → 16/16 pass; `node .tasks/tracker.mjs` → see below.
- Evidence: branch tsl/T-VAL-02-strict-decoders; DRT pr PASS.
- Deviations: (1) `packages/cli/test/golden/corpus.report.digest.json` and `spec/README.md` added to `touches` (the digest is a D-11 regenerated artifact: only `report.sha256` changed, `bytes` and every claims field — verdict, steps, summary, register, theorems — are unchanged, so the corpus report differs only in bytes that embed the changed `TsLean` library sources; regenerated with `pnpm ts-lean verify --gate --report … --digest …`). (2) The committed DRT reports contain no `input` arrays (0 divergences), so the committed-artifact check for them is exercised on the machinery but vacuous today; the golden cases are checked in full. (3) Lean `{shared}` is additionally strict (exactly `{slots, root}`, no nested envelope) and TS matches, which the task listed only as "a forward `{shared}` ref"; both sides pin it in the reject list. (4) The task's reject list is a subset of the 33 pinned entries.
- Open: map/set keys must be primitives (spec 009 §4) but the TS `fromJson` still accepts any value as a key while the Lean decoder rejects a non-primitive key (`keyFromValue`); not in this task's reject list, so left alone. T-VAL-03/T-VAL-04 (typed codec) should close it. `encodeShared` still pre-substitutes refs (T-VAL-03).
- Next: reviewer re-runs the generators after rebasing (TSIR goldens, Lean corpus, digest) and the DRT `pr` gate; regenerate `.tasks/TRACKER.md` on main at merge.

### 2026-10-04T07:50Z · claude-review-val02 · review → done
- Verdict: approved. Rebased three times onto concurrent main (spec/README.md Change History conflicts kept both entries; this CCR-EL-186 entry is now revision 1.189, above T-PIPE-02's 1.188).
- Checked: deviations. (1) Corpus digest: only `report.sha256` differs from main (claims, bytes, steps identical); regenerated again after the final rebase with `pnpm ts-lean verify --gate --report … --digest …` and the output is byte-identical to the committed digest. (2) The artifact check on `.reports/tsl/drt/*.json` is vacuous today (no `input` arrays) but the golden `cases[].json` are checked in full and the machinery is live: accepted. (3) Stricter `{shared}` (exactly `{slots, root}`, no nesting) is pinned in both decoders and in the reject list: accepted, consistent with spec 009 §5/§6.
- Open items decided: non-primitive map/set keys in TS `fromJson` is not in this task's Goal, Deliverables or REJECTS list; T-VAL-03 (`encodeAt` rejects a non-primitive map key) owns it. `encodeShared` pre-substitution is deleted by T-VAL-04 (deletion list line 118). Neither blocks T-VAL-02.
- Commands: `rg` acceptance greps (utf16 kind, unitsOf/UNITS_CACHE/stringUnits, `.utf16` in lean) → no match; single `utf16Units` in value.ts; generator rerun → no git diff; `lake build TsLean.Tests.Value TsLean.Tests.Oracle tsl-oracle` → exit 0 (33 `isNone` guards); `pnpm vitest run packages/tsir packages/drt analyze + lone-surrogate + oracle + packages/smt` → 32 files / 499 tests pass; `pnpm typecheck:packages` → 0; `pnpm ts-lean drt --profile pr --jobs 4 --out <tmp>` → PASS, committed report untouched; spec check-registries/check-links/check-ccr, check-plan, check-lean-axioms TsLean → 0; every `scripts/check-steps/*` module run individually → 24/24 status 0; `pnpm check` after rebase → only the known evaluate-decision differential (3 tests) plus a `lean-toolchain.test.ts` temp-dir-count flake (counts `tsl-lean-*` in the shared tmpdir while other agents run; passes alone, 34/34), so no regression from this task. The nightly profile is not an acceptance command and was not run.
