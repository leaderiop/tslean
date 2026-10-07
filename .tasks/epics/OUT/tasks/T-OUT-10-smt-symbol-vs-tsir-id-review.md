---
id: T-OUT-10
title: "Verify that smt/names.ts decodeSymbol can never confuse a TSIR id with an SMT symbol (round-trip property test, fix if not)"
phase: OUT
lane: smt
status: done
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
- [x] The four properties pass with at least the stated case counts — `pnpm vitest run packages/smt/test/names.test.ts` → pass.
- [x] Every golden id is exercised — the test asserts the pool size is ≥ the number of distinct ids from `rg -o --no-filename '"(v|l|t|x):[^"]+"' fixtures/golden/tsir | sort -u | wc -l`.
- [x] No hand parse of a TSIR id in the SMT encoder — `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/smt/src` → only `names.ts` (`decodeSymbol`, which parses SMT symbol text, now proven apart from TSIR ids).
- [x] If `names.ts` changed: SMT goldens regenerated by their generator only, every moved line justified; `pnpm check` exits 0 (the diff touches `packages/smt/src`; run the full gate if scripts or the schema also changed, else the cheap gate plus the affected vitest).
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A symbol and its canonical form differ by the bars (`|s|` and `s` are the same SMT-LIB symbol): compare through `canonicalSymbol`, as the existing test does.
- Lone surrogates do not survive JSON or UTF-8: build them in the test, never read them from a file.
- Do not read ids out of the goldens with a regex that re-implements an id parser; load the golden program and walk it (the walker in `@ts-lean/tsir`), or the test itself becomes a hand parse.

## Out of scope
- `reify.ts`'s by-name fallback and `isResultRef`: T-RUN-05 deletes them.
- `receiver-mutation.ts`'s id parse: T-OUT-09.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T15:10Z · impl-T-OUT-10 · claimed → review
- Did: `packages/smt/src/names.ts`: `decodeSymbol` now accepts only the QUOTED form `|<kind>:…|` (new private `isQuoted`, shared with `canonicalSymbol`), header comment gains the proof sketch for symbols versus ids; no spelling of any encoder output moved. `packages/smt/test/names.test.ts`: new `describe("symbols versus TSIR ids")` (properties 1 to 4, a pool-completeness test, a copy-counter test), and the one existing assertion that decoded a canonical (bar-less) symbol now decodes `|${s}|`.
- Verification result:
  - Pool: 479 distinct golden ids (v: 185, t: 188, l: 103, x: 3), read by `decodeGoldens` and a structural walk of the decoded modules and manifest, equal to the distinct `"(v|l|t|x):…"` strings of the golden files (479; the `rg` in the acceptance criterion needs `--no-filename`, see Deviations); 358 of them also reached by the TSIR walker (`walkStmts`) and asserted a subset. Synthetic pool: 3000 distinct seeded ids (fixed seed).
  - Property 1 (golden round trip): PASS, 6227 cases (479 ids x 13 spellings: local, 7 copy counters incl. 2^32, rec, mk, 3 selector placements).
  - Property 2 (synthetic round trip): PASS, 39000 cases (3000 x 13).
  - Property 3 (converse): FAILED on the unfixed code, PASS after the fix. Counterexample (minimised): `decodeSymbol("v:app#f")` returned `{kind:"v", id:"app#f"}`: the bare text of any `v:` declaration id whose module path has no `/` (also `v:index.ts#f`, `v:f`) decoded as the symbol of a local, because `canonicalSymbol` made the bars optional and `indexOf(":")` reads kind `v`. `l:`/`t:`/`x:`/`pkg:` ids and `v:` ids with a `/` in the module path already decoded to nothing. Now: every id of the pool (479 golden + 3000-pool id-shaped members + named cases) decodes to `undefined` bare; bar-quoted, only a `v:` id decodes, as the symbol of the text after its kind (`|v:app#f|` is the symbol of the name `app#f`; the symbol of the id `v:app#f` is `|v:v:app#f|`), it re-spells exactly the quoted text, it is never the symbol of the id itself and, for golden ids, its payload is never a pool id. The bare spelling of every encoder output decodes to `undefined` too. Plus 16 malformed spellings (`|v:a`, `v:a|`, `|v:a/01|`, `|rec:a/b|`, `|sel:a|` …) decode to nothing.
  - Property 4 (injectivity across kinds): PASS, 3479 ids x 13 tuples (45227 tuples) spell 45k distinct canonical symbols (each tuple is its decode).
  - Fix: minimal (reject the unquoted form). Justification: `:` and `#` are not SMT-LIB simple-symbol characters, so a program symbol is always quoted in a script and in Z3's model (`parseModel` keeps Z3's spelling; the existing Z3 round-trip test passes through `decodeSymbol(entry.name)`), and `decodeSymbol` is called by tests only (no `src` caller). No SMT golden or other test moved.
- Acceptance:
  - `pnpm vitest run packages/smt/test/names.test.ts` → exit 0, 16 passed (before the fix, with the new tests: property 3 failed, 4 others passed)
  - `pnpm vitest run packages/smt` → exit 0, 16 files, 250 passed
  - pool size vs distinct golden ids: test asserts `pool.size >= raw.size` (479 >= 479); `rg -o --no-filename '"(v|l|t|x):[^"]+"' fixtures/golden/tsir | sort -u | wc -l` → 479
  - `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/smt/src` → exit 0, one hit: `packages/smt/src/names.ts:152` (`decodeSymbol`)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0 (457 tasks valid)
  - generators `--check`: not run; the diff changes no spelling an encoder writes and no `scripts/gen-*.mjs` imports `packages/smt` (grepped); SMT goldens unchanged
  - full `pnpm check`: not required (diff touches no scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain or schema.ts)
- Tree: code commit 867d2d3a (tree c405b749), base 81903229 (the claim commit on main)
- Baseline-only: not applicable (cheap gate)
- Probes: 13 mutations of names.ts, all killed after one test addition: M1 `%` kept unescaped (kills 2 and 4 existing tests); M2 decode accepts bare (kills 3); M3 copy branch dropped (kills 1, 2, 3, 4 existing); M4 `/` kept (kills 1, 2, 4); M5 unescape accepts a kept character escaped (kills 3 and the existing bijection test); M6 half-quoted accepted (kills 3); M7 copy regex allows `01` (kills 3); M8 rec accepts extra parts (kills 3); M9 selector field unescaped (kills 1, 2); M10 rec sort spelled as mk (kills 1, 2, 4); M11 copy-counter check dropped: SURVIVED at first, killed after adding the test "a copy counter that is not a natural number is refused"; M12 `v` decode of an id from an unparsable part (kills 3); M13 local symbol unescaped (kills 1, 2, 4). Mutations applied by a script, names.ts restored byte-identical (diffed).
- Regenerated artifacts: unchanged
- Flakes: none seen (1-minute load average 235 at the time of the gate; all runs green)
- Evidence: commit 867d2d3a
- Deviations: (1) the acceptance `rg -o -h '"(v|l|t|x):[^"]+"' fixtures/golden/tsir` is broken on ripgrep 15 (`-h` is help; it prints the help text, and `wc -l` counts 124 lines of it): used `--no-filename`, which gives 479. Follow-up: a filer should correct the command in this task file's acceptance criteria (on main). (2) Property 3 text said "undefined for every raw TSIR id" and also "or a decode that does not equal the id as a program symbol": both hold, but a bar-quoted `v:` id still decodes (as the symbol of its payload); accepted because the payload is never an id and the decode re-spells exactly the quoted text. (3) The golden pool is read through `decodeGoldens` and a structural walk of the decoded program (string leaves with an id kind prefix `v:`/`l:`/`t:`/`x:`, a prefix test, not an id parse); the TSIR walker's ids are cross-checked as a subset, because the walker does not reach manifest ids or type declarations' fields.
- Open: none. No plan edit was needed.
- Next: any consumer that wants to decode a symbol from Z3 output must pass Z3's own (quoted) spelling; a canonicalised (bar-less) symbol no longer decodes. T-OUT-EXIT's "no hand parse of an id in the SMT encoder" check: the only `indexOf(":")` left is in `decodeSymbol` and parses SMT symbol text.

### 2026-10-07T15:30Z · rev-T-OUT-10 · review → done
- Did: independent review. Reproduced the failure on clean main with a throwaway probe (`decodeSymbol("v:app#f")`, `"v:f"`, `"v:index.ts#f"`, `"v:app#f/3"`, `"rec:v:a"`, `"mk:x"`, `"sel:a/b"`, `"v:"`, `"v:%D800"` all decoded as program symbols; on the branch every one is `undefined`, and every other probe output is identical). Fuzzed `decodeSymbol` on the branch (2,000,000 unstructured strings: 0 decodes; 2,000,000 strings built around the `|kind:` skeleton: 249,845 decodes, every one re-spelled by its encoder to exactly the input text, none unquoted). Z3 (real, `/opt/homebrew/bin/z3`) prints every program symbol quoted (`|v:app#f|`, `|v:l:x#2/3|`, `|v:%0041%007C/12|`, `|v:|`, a record sort/ctor/selector), because `:` and `#` are not SMT-LIB simple-symbol characters; so rejecting the bare form loses nothing. `decodeSymbol` has no `src` caller (only `names.test.ts`); `reify.ts`/`parseModel` use `canonicalSymbol`/`sameSymbol`, which are unchanged in behaviour. Reviewer commit adds five malformed spellings (`Xv:a|`, `v:v:a|`, `Xrec:a|`, `|v:%d800|`, `|v:%00e9|`) and three `canonicalSymbol` half-quote assertions to the existing property 3 test (kills three survivors), and corrects line 76 of the acceptance criteria (`rg -o -h` to `rg -o --no-filename`; `-h` prints the ripgrep 15 help). The implementer's handoff entries above are untouched.
- Acceptance (all from the branch worktree, load average ~200):
  - `pnpm vitest run packages/smt/test/names.test.ts` → exit 0, 16 passed
  - `pnpm vitest run packages/smt` → exit 0
  - `rg -o --no-filename '"(v|l|t|x):[^"]+"' fixtures/golden/tsir | sort -u | wc -l` → 479 (pool 479)
  - `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#' packages/smt/src` → exit 0, one hit `names.ts:152` (`decodeSymbol`)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (457 valid; the only warnings were the two stale trackers, regenerated in this commit)
  - `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` each `--check` → exit 0 (129 corpus files, 48 goldens byte-identical): no SMT golden or encoder spelling moved
- Tree: see the merge commit; base 81903229 (main did not move, no rebase needed).
- Baseline-only: no (cheap gate; the diff touches only `packages/smt/src/names.ts`, `packages/smt/test/names.test.ts` and this file; no scripts, vitest config, package.json, lockfile, lakefile, toolchain or schema, so the full `pnpm check` is not required)
- Probes: 20 reviewer mutations of `names.ts` (bare accepted; leading-only and trailing-only half-quote; `length >= 1`; `%`, `/`, `|` kept unescaped; copy leading zero; safe-integer check dropped; unescape accepting an escaped kept char; kind split on the last colon; selector record/field swapped; unknown kind accepted as `v`; lower-case hex accepted; copy counter dropped from the spelling; `mk` spelled as `rec`; counter guard dropped; `rec` part count relaxed; `v` with any part count; `canonicalSymbol` never strips). 17 killed at once, 3 survived (trailing-bar-only `isQuoted`, `length >= 1`, lower-case hex): killed by the reviewer additions above, all 20 killed now; `names.ts` byte-identical to the implementer's after the runs.
- Regenerated artifacts: unchanged (generators `--check` byte-identical)
- Flakes: none
- Evidence: commit of this entry
- Deviations: accepted (1) `-h` rg line (corrected here in the acceptance criteria), (2) a bar-quoted `v:` id still decodes as the symbol of its payload: it is the injective inverse of `localSymbol(payload)` and re-spells exactly the quoted text, never the id's own symbol (`localSymbol("v:app#f")` is `|v:v:app#f|`), (3) golden pool read by structural walk plus prefix test, cross-checked against the walker: accepted (no id parse).
- Open: none. Finding for later: `canonicalSymbol`/`sameSymbol` still treat the bare and quoted spellings as one symbol, as SMT-LIB does; only `decodeSymbol` is strict. T-OUT-EXIT can rely on `names.ts:152` being the sole `indexOf(":")`.
- Next: any consumer decoding a symbol must pass Z3's own (quoted) spelling.
