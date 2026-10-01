---
id: T-BUG-03
title: "Canonical tsl-value/0: strings spelled NaN, +Inf or -Inf encode as {utf16} in TS and Lean and round-trip"
phase: BUG
lane: drt
status: done
owner: claude-impl-bug03
claimed_at: 2026-10-01T04:00:00Z
size: S
priority: critical-path
depends_on: [T-BUG-02]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.golden.json"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.test.ts"
  - "packages/tsir/test/update-value-golden.mjs"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/drt/test/compare.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-181
decision: [D-01, D-04, D-10]
findings: [B3, C04.1]
fulfils: [T-P4-12]
relates: []
---

# T-BUG-03 — Canonical tsl-value/0: strings spelled NaN, +Inf or -Inf encode as {utf16} in TS and Lean and round-trip

## Goal
Both encoders write the three sentinel-spelled strings as `{utf16}`, and `fromJson(toJson(v))` gives the string back in TS and in Lean. The golden corpus pins both sides, and spec 009 states the canonical rule and the version policy. A DRT case with a `"NaN"` string parameter compares without error, and `analyze`'s `unambiguous` workaround is deleted. This delivers T-P4-12's acceptance verbatim.

## Why
- **B3.** Spec 009 §1 gives one JSON form two meanings. `toJson` writes the string `"NaN"` as the bare JSON string `"NaN"` (`packages/tsir/src/value.ts:305-319`, `case "str"`), and `fromJson` reads that back as the number NaN (`:212-215`).
- **The Lean side has the same collision.** `toJsonWith (.str s)` prints the plain string (`lean/TsLean/Value.lean:86-101`), and `decodeJson` reads `"NaN"` as `.nan` (`:261-271`).
- **Effects (T-P4-12 "Why"):**
  - A Lean `String` result `"NaN"` comes back as the number, which gives a spurious divergence.
  - A string can compare equal to a NaN number, which is a missed mistranslation (TSL-S3).
  - The `ts-lean analyze` report patches around it with `unambiguous` (`packages/cli/src/commands/analyze.ts:232-250`, used at `:224`). DRT and the comparator patch around it too (`drt/src/run.ts:511-531`, `drt/src/compare.ts:197-250,299`). Those two files are held by in-flight T-P4-07, so T-VAL-01 deletes them.
- **Why the order.** D-10 §3 gives T-P4-12 to this task (`fulfils`). D-04's VAL-01 is split: the wire change and the `analyze` workaround land here in wave 0, and the DRT workarounds go in T-VAL-01. The dependency on T-BUG-02 only serialises the shared `analyze.ts`.

## Findings addressed
- **B3, fully:** both encoders are canonical and round-trip, and both decoders already read `{utf16}` as the exact string (spec 009 §3).
- **C04.1, partly:** this task deletes the `analyze` workaround (`unambiguous`). T-VAL-01 deletes DRT's `unambiguousJson`, the comparator's `retype` and its ambiguity guard, once T-P4-07 has landed.

## Decision
- **D-04 "Decision" 1 (binding):**
  - A string whose units spell exactly `NaN`, `+Inf` or `-Inf`, or that holds a lone surrogate, is canonically `{utf16:[units]}`. Every other string is a plain JSON string.
  - The **version policy** is written into spec 009: a revision that only changes which of two already-valid encodings is canonical keeps the name `tsl-value/0`. Anything that makes an emitted encoding decode differently is `tsl-value/1` and needs an ADR-EL-014 amendment.
  - No version bump and no human gate.
- **D-04 "Consequences", VAL-01 bullets, as split by D-10 §3:**
  - This task changes the encoders only (the decoders already accept `{utf16}`, so old and new artifacts both read).
  - It adds golden cases for the three strings: bare, inside `{rec}`, inside `{arr}`, and as a map key.
  - It regenerates the golden file and the Lean mirror through `update-value-golden.mjs`.
  - It deletes `unambiguous`. T-P4-12's acceptance criteria are copied verbatim below.
- **Not here:** merging `utf16` and `str` into one in-memory kind is D-04 Decision 2 = T-VAL-02. Until then, decoding `{utf16:[78,97,78]}` still yields `{ k: "utf16", … }` in TS and `.utf16 …` in Lean, which is the same string by spec 009 §3.

## Read first
- `spec/components/009-drt-encoding.md` §1, §3, §6 and §8.4 (lines 24-106 and 233-244).
- `packages/tsir/src/value.ts:76-110` (`hasLoneSurrogate`, `encodeString`), `:210-230` (`fromJson`) and `:300-330` (`toJson`).
- `lean/TsLean/Value.lean:83-106` (`toJsonWith`) and `:255-275` (`decodeJson`); `lean/TsLean/Oracle.lean:81-89` (`encStr`, `decStr`, which already accepts `.utf16`).
- `packages/tsir/test/value-cases.ts` (the `GoldenCase` shape and `renderLeanMirror`), `packages/tsir/test/value.test.ts:23-48`.
- `packages/cli/src/commands/analyze.ts:210-275` (`showValue`, `unambiguous`, `shownJson`); `packages/cli/test/analyze.test.ts:505-550`.
- `packages/drt/src/compare.ts:150-320` (how `unitsOf` compares a `utf16` Lean answer with a Node `str`).
- `.plan/phases/P4-drt/tasks/T-P4-12-sentinel-string-encoding.md` (the fulfilled task).

## Deliverables
- **`packages/tsir/src/value.ts`:**
  - A module-private `const SENTINEL_SPELLINGS = new Set(["NaN", "+Inf", "-Inf"])`.
  - In `toJson`'s `case "str"`, the `{utf16}` form is written when `hasLoneSurrogate(v.value) || SENTINEL_SPELLINGS.has(v.value)`. The units are the string's UTF-16 code units, as the existing branch writes them.
  - The doc comment of `toJson` states the canonical rule.
  - `fromJson` is unchanged.
- **`lean/TsLean/Value.lean`:**
  - `toJsonWith`'s `.str s` arm writes `.utf16 s.units.toList` when `JsString.toString? s` is `some p` with `p ∈ ["NaN", "+Inf", "-Inf"]`. It writes the plain string otherwise, and keeps the existing lone-surrogate fallback.
  - The doc comment states the rule.
  - `decodeJson` is unchanged.
- **`packages/tsir/test/value-cases.ts`:**
  - `GoldenCase` gains an optional `encodedFrom?: TslValue`: a second in-memory value that must encode to the same `json`.
  - New cases:
    - `str_spelled_nan`, `str_spelled_pos_inf`, `str_spelled_neg_inf`. The `value` of each is the decoded `{ k: "utf16", units }`, `encodedFrom` is `{ k: "str", value: "NaN" }` (and so on), and the `json` is `{ utf16: [78, 97, 78] }` / `[43, 73, 110, 102]` / `[45, 73, 110, 102]`. The `leanTerm` is `(TslValue.str (JsString.ofString "NaN"))`, and so on, so the Lean mirror's encoder guard checks the new `toJsonWith` arm.
    - `str_spelled_nan_in_rec` (`{rec:[["s",{utf16:[78,97,78]}]]}`), `str_spelled_inf_in_arr` (`{arr:[{utf16:[43,73,110,102]},"NaN"]}`, with the string and then the real NaN sentinel), and `str_spelled_nan_map_key` (`{map:[[{utf16:[78,97,78]},{int:"1"}]]}`), each with a matching `encodedFrom`.
- **`packages/tsir/test/value.test.ts`:**
  - The golden round-trip test also asserts `toJson(c.encodedFrom)` equals `c.json` when the field is present.
  - A new `it("round-trips strings spelled like the number sentinels (T-P4-12)")`. For each spelling `s`, it checks `decodeValue(fromJson(toJson(encodeValue(s, { k: "str" }))), null) === s`, and that the number sentinels still decode as numbers.
- **`packages/tsir/test/value.golden.json`** and **`lean/TsLean/Tests/Value.lean`**: regenerated by `node --experimental-strip-types packages/tsir/test/update-value-golden.mjs`, never edited by hand.
- **`packages/cli/src/commands/analyze.ts`:**
  - Delete `SENTINEL_SPELLINGS` and `unambiguous` (`:232-250`). `showValue` returns `{ tsl: encodeValue(value, guide, ctx) }`, because the canonical encoder now does what the workaround did.
  - Update the comment at `:271` that names `unambiguous`.
- **`packages/cli/test/analyze.test.ts`:** the assertions at `:516-550` stay byte-identical, since they are the regression guard that the report output did not change. Only the code comment at `:520-522` is updated to cite spec 009 §3's canonical rule instead of the T-PS-20 workaround.
- **`packages/drt/test/compare.test.ts`:** a new `describe("the canonical {utf16} spelling of a sentinel-spelled string (T-BUG-03)")`:
  - A Node `{k:"str", value:"NaN"}` against a Lean answer decoded from `{"utf16":[78,97,78]}` compares **equal** at `STR`, at `null` (no type guidance), inside a record, an array and a map key. `compareDetailed(...).ambiguous` is `false` in every case.
  - A Node NaN number against the same Lean answer is a mismatch ("number on one side only").
  - The existing T-P4-12 block (`:322-342`) stays, because it covers artifacts written before this change.
- **`spec/components/009-drt-encoding.md`, revision 1.3:**
  - §1 and §3 state the canonical rule.
  - A new "Version policy" paragraph in §1 or §6, with D-04's wording.
  - §8.4 gains one sentence: both encoders now write the canonical form. The harness's typed re-reading remains only for artifacts written before revision 1.3, until T-VAL-01 rewrites §8.4.
  - A Change History row citing the CCR.
- **`spec/README.md`:** a CCR entry in the Change History cell (PROTOCOL §8).

## Interface
```ts
// packages/tsir/src/value.ts — wire laws after this task (tsl-value/0, spec 009 rev 1.3)
// toJson({ k: "str", value: s }) = { utf16: units(s) }  if s ∈ {"NaN","+Inf","-Inf"} or hasLoneSurrogate(s)
//                               = s                    otherwise
// ∀ JS string s: decodeValue(fromJson(toJson(encodeValue(s, str))), null) === s
// ∀ canonical j (golden corpus): toJson(fromJson(j)) deep-equals j
```
```lean
-- lean/TsLean/Value.lean: the same rule for `toJsonWith (.str s)`;
-- ∀ golden case: (fromJsonString json).map (toJson ·).compress = json, and toJson leanTerm = json
```

## Instructions
1. **Claim both tasks.** In one claim commit, claim this task and T-P4-12 with the same owner (the `fulfils` pairing, D-01 §3). Reserve one CCR-EL number (PROTOCOL §8).
2. **Red.**
   - Add the new golden cases and the `encodedFrom` assertion to `value-cases.ts`/`value.test.ts`, the round-trip `it`, and the `compare.test.ts` block. Do not regenerate the goldens yet.
   - `pnpm vitest run packages/tsir/test/value.test.ts` fails on `toJson(encodedFrom)`: it gets `"NaN"` where `{utf16:[…]}` is expected.
   - The new `compare.test.ts` cases already pass, because the comparator reads `{utf16}`. Record that: it shows the comparator was never the problem, the encoders were.
3. **Green, TS.** Change `toJson`. The tsir tests pass except the freshness checks for the golden file and the Lean mirror.
4. **Green, Lean.** Change `toJsonWith`, then regenerate with `node --experimental-strip-types packages/tsir/test/update-value-golden.mjs`. Build the mirror: `~/.elan/bin/lake build TsLean.Tests`. Every `#guard` in `TsLean/Tests/Value.lean` must hold, including the three new encoder guards.
5. **Delete the analyze workaround.**
   - Remove `unambiguous` and its `SENTINEL_SPELLINGS`, and make `showValue` return the plain encoding.
   - `pnpm vitest run packages/cli/test/analyze.test.ts`: the cases at `:516-550` pass **unchanged**, because the canonical encoder writes what the workaround wrote.
6. **Oracle and DRT gate.**
   - `~/.elan/bin/lake build tsl-oracle` (the oracle links `TsLean.Value`).
   - Then `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out /tmp/drt-b3`. Expect exit 0, 0 divergences and 0 harness failures.
   - Compare with the committed `.reports/tsl/drt/pr.json` using `diff <(jq -S . /tmp/drt-b3/pr.json) <(jq -S . .reports/tsl/drt/pr.json)`. The expected result is identical, because agreeing cases carry no values. Record any difference and explain it in the handoff.
7. **Spec.** Edit spec 009 to revision 1.3 and add the CCR to `spec/README.md`. Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
8. **Deliver T-P4-12 as well.** Re-run T-P4-12's own acceptance commands, then run `pnpm check` in the worktree.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - golden cases `str_spelled_*`, both sides;
  - the `encodedFrom` assertion;
  - the tsir round-trip `it`;
  - the `compare.test.ts` block "canonical {utf16} spelling".
- **Deleted:** none as test cases. The `analyze.test.ts` cases at `:516-550` survive unchanged, now as regression guards of the canonical encoder instead of the workaround.
- **Kept unchanged (regression guards):**
  - every existing golden case (`nan`, `pos_inf`, `neg_inf` stay the bare sentinel strings);
  - `compare.test.ts:322-342` (the sentinel block for pre-1.3 artifacts, deleted by T-VAL-01);
  - `drt/test/run.test.ts`.

## Acceptance criteria
- [ ] T-P4-12: the TS and Lean round-trips of the three strings give the strings back, and the golden corpus pins both sides. `pnpm vitest run packages/tsir` → all passed; `~/.elan/bin/lake build TsLean.Tests` → exit 0.
- [ ] T-P4-12: a DRT case with a `string` parameter `"NaN"` compares and does not error. `pnpm vitest run packages/drt/test/compare.test.ts` → the "canonical {utf16} spelling" block passes with `ambiguous: false`.
- [ ] `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out /tmp/drt-b3` → exit 0, `divergences: 0`, `harness: 0`.
- [ ] `node --experimental-strip-types packages/tsir/test/update-value-golden.mjs && git diff --exit-code packages/tsir/test/value.golden.json lean/TsLean/Tests/Value.lean` → exit 0: the committed goldens are the regenerated ones, and a second run changes nothing.
- [ ] Deletion check: `rg -n 'unambiguous\b|SENTINEL_SPELLINGS' packages/cli/src` → no match.
- [ ] `pnpm vitest run packages/cli/test/analyze.test.ts` → all passed, with no assertion edited (`git diff main -- packages/cli/test/analyze.test.ts` shows comment lines only).
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Keep the number sentinels as bare strings.** Only *string* values move (T-P4-12 pitfall). `nan`, `posInf` and `negInf` must still encode as `"NaN"`, `"+Inf"` and `"-Inf"`.
- **Lean `.str` holds `JsString` units.** Compare the decoded `String` (`JsString.toString?`) against the three spellings. A string with a lone surrogate already takes the `{utf16}` branch, so check that first. The two conditions are an `or`.
- **The golden `value` of a spelled string is the *decoded* kind `utf16`, not `str`.** `fromJson` keeps `{utf16}` as `k: "utf16"` until T-VAL-02 merges the kinds. `encodedFrom` carries the `str` form. Writing `value: { k: "str" }` would fail the existing decode assertion.
- **`drt/src/run.ts` and `drt/src/compare.ts` are held by in-flight T-P4-07.** Do not edit them here. Their workarounds keep working (they only ever write `{utf16}` or read typed), and T-VAL-01 deletes them.
- **The Lean oracle must be rebuilt** (`lake build tsl-oracle`) before the DRT gate. Otherwise the gate runs against the old encoder and the evidence is meaningless.

## Out of scope
- Deleting `unambiguousJson`, `retype`, the ambiguity guard and the `ambiguous` field, and rewriting spec 009 §8.1/§8.4: T-VAL-01.
- One in-memory string kind, strict decoders, and the wire laws as property tests: T-VAL-02.
- Canonical integer digits and payload strictness: T-VAL-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T04:50Z · claude-impl-bug03 (solo implementer+reviewer) · claimed → done
- Did: `toJson` (`packages/tsir/src/value.ts`) and `toJsonWith`/`isSentinelSpelling`
  (`lean/TsLean/Value.lean`) now write a string spelled exactly `"NaN"`, `"+Inf"` or `"-Inf"`
  as `{utf16}`, beside the existing lone-surrogate rule. Decoders untouched. Six golden cases
  added (bare ×3, inside a record, inside an array beside the real `nan` sentinel so the two
  stay distinct, as a map key); each case's `leanTerm` is the `.str` form (not the decoded
  `.utf16` form) so the Lean mirror's encoder guard exercises the new `toJsonWith` arm, not
  only the already-correct decoder — confirmed by reading the generated
  `TsLean/Tests/Value.lean` diff before building. Added `encodedFrom` to `GoldenCase` and a
  `toJson(c.encodedFrom) === c.json` assertion, plus a dedicated round-trip `it`. Deleted
  `unambiguous`/`SENTINEL_SPELLINGS` from `analyze.ts`; `showValue` now calls `encodeValue`
  directly (the canonical encoder does what the workaround did). `analyze.test.ts`'s
  assertions are byte-identical (`git diff main -- packages/cli/test/analyze.test.ts` shows
  only a 4-line comment change). Added the "canonical {utf16} spelling" block to
  `compare.test.ts` (did not touch `compare.ts`/`run.ts`, held by in-flight T-P4-07). Spec
  009 → rev 1.3 (§1 table, §3 canonical rule + version policy, §8.4 restricted to pre-1.3
  artifacts); CCR-EL-181 added to `spec/README.md`'s Change History and cited in 009's own
  Change History (PROTOCOL §8's "citation outside spec/README.md" requirement).
- Acceptance:
  - `pnpm vitest run packages/tsir` → 115 passed (5 files), including the golden
    round-trip/freshness tests and the new T-P4-12 round-trip `it`.
  - `~/.elan/bin/lake build TsLean.Tests` → exit 0; all `#guard`s hold, including the six new
    encoder-arm guards.
  - `pnpm vitest run packages/drt/test/compare.test.ts` → 30 passed, including the new
    "canonical {utf16} spelling of a sentinel-spelled string" block (`ambiguous: false` in
    every case; a Node NaN number against the same Lean `{utf16}` answer is a mismatch
    containing "number on one side only"). The pre-existing T-P4-12 block is byte-unchanged
    and still passes.
  - `node --experimental-strip-types packages/tsir/test/update-value-golden.mjs && git diff
    --exit-code packages/tsir/test/value.golden.json lean/TsLean/Tests/Value.lean` → exit 0
    (checked after committing the implementation): the committed goldens are the regenerated
    ones, and a second run changes nothing.
  - `~/.elan/bin/lake build tsl-oracle` → exit 0, rebuilt before the DRT gate.
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out
    /tmp/drt-b3` → exit 0, `divergences: 0`, `harness: 0`, 16603 cases.
    `diff <(jq -S . /tmp/drt-b3/pr.json) <(jq -S . .reports/tsl/drt/pr.json)` → empty
    (byte-identical; agreeing cases carry no values, as the task predicted).
  - Deletion check: `rg -n 'unambiguous\b|SENTINEL_SPELLINGS' packages/cli/src` → no match.
  - `pnpm vitest run packages/cli/test/analyze.test.ts` → 29 passed; diff is comment-only.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node
    spec/scripts/check-ccr.mjs` → all exit 0.
  - `pnpm check` in the worktree → exit 0, 4423 tests passed, Lean axiom audit clean for
    every library (TsLean, TsLean.Examples, TsLeanCorpus, TsLeanProofs, TsLeanCorpus.Oracle).
  - `node .tasks/tracker.mjs` → clean once both this task and T-P4-12 flip to `done` at
    merge (verified by a local dry-run status flip before committing the merge); while
    `claimed`, it correctly reports every other open task whose `touches` overlaps this
    one's as needing a `depends_on` edge to it (V10) — none of those tasks are eligible yet
    regardless, so no edge was added; the reviewer of the first such task should add it then.
  - **Review correction (caught before merge):** the claim commit had set `ccr: CCR-EL-181`
    on *both* `T-BUG-03` and the paired `.plan` task `T-P4-12`. `tracker.mjs`'s CCR-uniqueness
    check treats that as a duplicate reservation, not a shared pairing — only one task file
    carries the CCR value. Fixed by setting `T-P4-12`'s `ccr` back to `null` (the pairing is
    expressed by `fulfils`, not by a repeated CCR); `T-BUG-03` keeps `CCR-EL-181` since it is
    the task whose front matter changes `spec/`.
- Approved (solo implementer+reviewer; re-ran every acceptance command from the branch tip).
  Fast-forward merged onto `main`. `TRACKER.md` (both roots) hand-edited for the affected
  rows only, same reasoning as T-BUG-01/T-BUG-02's merges (another agent's uncommitted,
  unrelated edits were present in the working tree at merge time).
- Open: none for this task. The V10 `depends_on` edges `tracker.mjs` will ask for once
  another open task actually becomes eligible and overlaps this one's `touches` are not
  this task's to add (they belong to whichever task claims next and touches those files).
- Next: T-VAL-01 deletes DRT's `unambiguousJson`, `compare.ts#retype` and the ambiguity
  guard (now dead weight once no artifact needs pre-1.3 reading, except the ones already on
  disk). T-BUG-EXIT measures this epic's exit gate once T-BUG-04/05/06 are also done.
