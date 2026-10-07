---
id: T-OUT-10
title: "Verify that smt/names.ts decodeSymbol can never confuse a TSIR id with an SMT symbol (round-trip property test, fix if not)"
phase: OUT
lane: smt
status: claimed
owner: impl-T-OUT-10
claimed_at: 2026-10-07T14:58Z
size: S
priority: critical-path
depends_on: [T-OUT-05, T-RUN-05]
human_gate: null
touches:
  - "packages/smt/src/names.ts"
  - "packages/smt/test/names.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C05.3]
fulfils: []
relates: [T-OUT-09, T-RUN-05, T-PS-16, T-NAME-01]
---

# T-OUT-10 — decodeSymbol versus a TSIR id: a review that either proves them apart or fixes it

> **Filed 2026-10-05 under PROTOCOL §6.5**, from the T-OUT-05 implementer's report. It is a verification task: the deliverable is a proof (a property test), plus a fix only if the proof fails. `critical-path`: a confusion between an SMT symbol and a TSIR id is a silent wrong replay (a parameter read as the encoder's own constant, the T-PS-16 bug class).

## Goal
`decodeSymbol` in `packages/smt/src/names.ts` splits SMT symbol text (`|v:<escaped>[/<copy>]|`, `rec`, `mk`, `sel`), which is a different encoding from a TSIR id (`v:<module>#<name>`, `l:<name>#<n>`, `x:`/`t:`/`pkg:`). Nobody has verified the two cannot be confused. This task proves, by a property test, that (a) every program symbol decodes back to exactly the TSIR id it was spelled from, for ids drawn from the real goldens and for adversarial synthetic ids, and (b) no TSIR id, read as symbol text, decodes to a program symbol it did not come from; or fixes the encoding if either fails.

## Why
`decodeSymbol` (names.ts:127) does `text.indexOf(":")` and takes the kind before it; a TSIR id such as `v:app#f` and a symbol `|v:app#f|` share the `v:` prefix and the `#`, `:` characters, which `escapeName` keeps (`KEPT = [A-Za-z0-9_$#:.@-]`). The existing `names.test.ts` test "every program symbol decodes back to exactly the name it was spelled from, and no two coincide" covers the encode direction over an adversarial list `names`; it does not (i) draw ids from the TSIR goldens, (ii) cover the converse (an id's own text is not mistaken for a symbol: `decodeSymbol("v:app#f")`, `decodeSymbol("l:x#2")`, `decodeSymbol("|l:x#2/3|")` and the `/`-ambiguity of a copy suffix versus a path-like id such as `x:es/JSON#stringify`), or (iii) cover unicode beyond the existing list, lone surrogates and `%XXXX`-looking text that is already in the name. T-RUN-05 (todo) rewrites `names.ts` and `bindings.ts`, and deletes the by-name fallback in `reify.ts`, so the verification waits for it and checks its final form.

## Findings addressed
- C05.3: confirms that the only remaining `indexOf(":")` parse of the SMT encoder is not a TSIR id parse. If the proof fails, the fix closes the id-confusion hazard.

## Decision
- D-10 §2 (`ids.ts` is the only parser of `v:`/`l:` ids): `decodeSymbol` is allowed to parse its OWN encoding only; this task proves it never reads a TSIR id.
- T-PS-16 (names.ts header): the program family is injective and disjoint from the internal family.

## Read first
- `packages/smt/src/names.ts` in full (header comment, `escapeName`/`unescapeName`, `canonicalSymbol`, `decodeSymbol`) as left by T-RUN-05.
- `packages/smt/test/names.test.ts` (the `names` list and the injectivity/disjointness tests).
- `packages/tsir/src/ids.ts` and `fixtures/golden/tsir/**` (the real ids).

## Deliverables
- `packages/smt/test/names.test.ts`: a new `describe("symbols versus TSIR ids")` with
  1. **round trip over golden ids**: collect every `v:`, `l:`, `t:`, `x:` id occurring in `fixtures/golden/tsir/**` (decls, params, locals, type refs; load by the golden reader the existing tests use, no process spawn); for each, `decodeSymbol(localSymbol(id))` is `{kind:"v", id}`, `localCopySymbol(id, n)` round-trips with its copy, `recordSortSymbol`/`recordCtorSymbol`/`selectorSymbol` round-trip with the id as record/field;
  2. **round trip over synthetic ids**: a seeded generator (fixed seed) over ids with `#`, `:`, `/`, `%`, `|`, `\`, whitespace, `(`, `)`, `"`, emoji (surrogate pairs), a lone surrogate, text that already contains `%0041`-style escapes, a trailing `#<digits>` (numbered locals), a name equal to a kind (`v`, `rec`, `mk`, `sel`), and the empty string; at least 2000 cases, all green;
  3. **converse**: for every id of 1 and 2, `decodeSymbol(<id text itself>)` and `decodeSymbol(|<id text>|)` is `undefined` or a decode that does NOT equal the id as a program symbol unless the text was produced by an encoder function (assert: it is `undefined` for every raw TSIR id: an id has no `|`-quoted kind prefix, and `v:app#f` is not the symbol of anything). If a raw id does decode, the test names it and the fix below applies;
  4. **injectivity across kinds**: no two distinct (kind, parts) tuples over the pool spell one `canonicalSymbol`.
- `packages/smt/src/names.ts`: unchanged if all four pass. If any fails, fix the encoding at its root (for example, require the program family to carry a marker no TSIR id can start with, or make `decodeSymbol` reject text without the quoted form), keep the change minimal, and update the header comment's proof sketch. A change of symbol spelling moves SMT goldens: regenerate only by their generator and justify each moved line in the handoff.
- A handoff section "Verification result" stating, per property, pass/fail with the case count, and the fix if any.

## Interface
```ts
// No new exports. decodeSymbol(symbol: string): DecodedSymbol | undefined keeps its signature;
// the test imports the existing encoders (localSymbol, localCopySymbol, recordSortSymbol, recordCtorSymbol, selectorSymbol, canonicalSymbol).
```

## Instructions
1. After T-RUN-05 is merged, re-read `names.ts`.
2. Write properties 1 to 4 first; run them. A pass is the outcome of a review task: record it.
3. On a failure, minimise the counterexample, fix per Deliverables, rerun.
4. Mutation-test the tests: drop `escapeName`'s `%` escaping (kills 2), let `decodeSymbol` accept an unquoted `v:` id (kills 3), strip the copy suffix check (kills 1/4).

## Tests replaced (deleted / moved)
- **New at the interface:** the `symbols versus TSIR ids` block.
- **Deleted:** none (the existing injectivity test stays; the new block extends it).
- **Kept unchanged (regression guards):** the existing `names.test.ts` tests, the SMT goldens.

## Acceptance criteria
- [ ] The four properties pass with at least the stated case counts — `pnpm vitest run packages/smt/test/names.test.ts` → pass.
- [ ] Every golden id is exercised — the test asserts the pool size is ≥ the number of distinct ids from `rg -o -h '"(v|l|t|x):[^"]+"' fixtures/golden/tsir | sort -u | wc -l`.
- [ ] No hand parse of a TSIR id in the SMT encoder — `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/smt/src` → only `names.ts` (`decodeSymbol`, which parses SMT symbol text, now proven apart from TSIR ids).
- [ ] If `names.ts` changed: SMT goldens regenerated by their generator only, every moved line justified; `pnpm check` exits 0 (the diff touches `packages/smt/src`; run the full gate if scripts or the schema also changed, else the cheap gate plus the affected vitest).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A symbol and its canonical form differ by the bars (`|s|` and `s` are the same SMT-LIB symbol): compare through `canonicalSymbol`, as the existing test does.
- Lone surrogates do not survive JSON or UTF-8: build them in the test, never read them from a file.
- Do not read ids out of the goldens with a regex that re-implements an id parser; load the golden program and walk it (the walker in `@ts-lean/tsir`), or the test itself becomes a hand parse.

## Out of scope
- `reify.ts`'s by-name fallback and `isResultRef`: T-RUN-05 deletes them.
- `receiver-mutation.ts`'s id parse: T-OUT-09.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
