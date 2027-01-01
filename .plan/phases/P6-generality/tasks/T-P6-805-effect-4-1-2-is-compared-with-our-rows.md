---
id: T-P6-805
title: "effect 4.1.2, which qadi uses, was never compared with our rows: of the 62 core files of 4.0.0-rc.117, 49 have other content there"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2027-01-01T09:02Z
size: M
priority: critical-path
depends_on: [T-P6-804, T-P6-806]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/cli/test/effect-release-report.test.ts"
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/makes.ts"
  - "packages/front/test/fixtures/schema-load/throws.ts"
  - "packages/front/test/fixtures/schema-load/same-name.ts"
  - "scripts/effect-releases.mjs"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-815.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-815
---

# T-P6-805 — effect 4.1.2 is compared with our rows, then pinned

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O6, on the order of the coordinator. It is taken directly after T-P6-804.

## Goal

The rows are compared with `effect` 4.1.2, so that the reports of qadi can say that its copy is one that the rows were compared with. A difference in behaviour is a wrong model and goes to the coordinator at once.

## Plan

1. The examples of each row run against 4.0.0-rc.117 and 4.1.2, and both give what the model says.
2. In the files that the rows describe, each difference between the two releases is read.
3. Without a difference in behaviour, 4.1.2 is pinned beside rc.117, after a comparison of its copy with pnpm's own record.

## Acceptance criteria

- [x] Each row has an example that ran on both releases, and the handoff names the rows and the results
- [x] The handoff names each file that differs and was read, and what the difference does
- [x] `npx vitest run packages/front/test/effect-release.test.ts` → exit 0, with 4.1.2 as a compared release
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T09:55Z · obj-O9 · claimed → review

- Did, the pin (c9cac47a4): `effect-release.ts` knows the files of 4.1.2 and the report says "was compared with our rows on 2027-01-01". The words for rc.117 stay as they were. The copy was first compared with the published package: `npm pack effect@4.1.2` has the same files as the copy of qadi, and its sha512 is the one in qadi's pnpm-lock.
- Did, the key (dce39ce46, order of the coordinator): `S.Record` takes no two literals that name one property. effect 4.2.3 throws for `S.Record(S.Literals([1, "1"]), X)` while the module loads, and we took such a constant as wiring. It is refused TSL-E401 now, for every release.
- Did, the finding of the reviewer a7fb9eca0ca867727 (1c82f307f): a key that is a union of literals and a pattern (a template, `S.String`, `S.Number`, `S.Symbol`) was not looked at. `S.Record(S.Union([S.Literal("a"), S.Literal("a"), S.String]), X)` was accepted, and rc.117 throws for it. The literals are compared in every key now, and a pattern counts as none. Ten rows: six that only 4.2.3 refuses, four that rc.117 refuses; and four that all three make.
- What the releases do with the relatives of `[1, "1"]` (all as keys of `S.Record`, unless said):

  | Key | rc.117 | 4.1.2 | 4.2.3 | We |
  |---|---|---|---|---|
  | `1, "1"`; `0.1, "0.1"`; `1e21, "1e+21"`; `0, "0"`; `-0, "0"` | makes | makes | throws | refuse (new) |
  | the same through a union of literals, `annotate`, `brand`, a constant, a spread list | makes | makes | throws | refuse (new) |
  | `1, "1"` in a union with a template, `S.String`, `S.Number` or `S.Symbol` | makes | makes | throws | refuse (new) |
  | `"a", "a"` in such a union | throws | makes | makes | refuse (new) |
  | `1, "2"` in such a union; patterns alone, the same one twice | makes | makes | makes | accept |
  | `1, 1.0`; `-0, 0`; `"a", "a"` | throws | makes | makes | refuse |
  | `-0, "-0"`; `1e21, "1e21"`; `1, "2"` | makes | makes | makes | accept |
  | `S.Literals([1, "1"])` alone; in a part of a template; a template beside a literal that it covers | makes | makes | makes | accept |
  | `S.StructWithRest` with a field and a record of the same literal `"a"` | throws | throws | throws | refuse |
  | the same with `1`, or two records with `1` and `"1"` | makes | makes | throws | refuse |
  | one field twice by a spread of `fields` | makes | makes | makes | accept |
  | an enum with `1` and `"1"` | throws | makes | throws | refuse |
- 4.2.3, the other two differences: it no longer takes a member of `Object.prototype` for a field of an object that lacks it, and `NumberFromString` encodes -0 to "-0". No row depends on either; one test and two lines of the spec hold both. No rule changed for them.
- Acceptance:
  - `npx vitest run` of schema-load, effect-release, effect-releases, effect-release-report and spec-changes on dce39ce46: 102 tests, exit 0. schema-load again with 1c82f307f: 14 tests, exit 0.
  - The 43 programs of the reviewer, on the three releases: none that throws is accepted any more. With the front of main three of them are, for rc.117.
  - The project of qadi itself (packages/core) says "was compared with our rows on 2027-01-01" for its copy.
  - Every row that we accept in `makes`, `fields-makes`, `tables-makes` and `arranged-makes` is made by 4.1.2 and by 4.2.3 too, but for the ones that name a function that these no longer export (the type check refuses it there). All 20 rows of `same-name.ts` are made by the first two and throw on 4.2.3.
  - All nine packages of qadi were extracted with and without the key rule: outcomes and TSIR are the same (sha256 of both, for each package). So no constant of qadi changes.
  - `record-tsir --check`: 623 recordings are what the front gives. It ran on the same code on 3c735fa4c, before the move onto main. On main 19c5a5537 with this branch: 624 recordings, none differs.
- `HttpApiSchema.status` came into the list with T-P6-810 and is written differently in 4.1.2. 960 forms were tried on both; the only difference is the optional value under an index signature, which the front refuses there too.
- `scripts/effect-releases.mjs`, 9,000 more effects and schemas (seeds 11 to 13) and 1,966 calls of 228 functions on rc.117 and 4.1.2: nothing that is not known. The same on 4.2.3 (seeds 1 to 3): no random effect differs; the schemas differ in the three ways above and in no other.
- Tree: 1c82f307f; base 0382def24, a candidate of landing place 2; landing place 1 takes the commits over to the one without T-P6-575 (039dde16b)
- Baseline-only: no
- Probes: four mutants by hand of the key rule (compared as values, `-0` as "-0", as JSON, only the first two keys). Three were killed at once; the last lived until `recordOfNumberAndText` got a third key, and is killed now.
- Regenerated artifacts: none
- Not run: the whole front suite and `pnpm check`; they come from the gate.
- Flakes: none
- Evidence: c9cac47a4, dce39ce46, 1c82f307f
- Deviations: no test runs on a copy of 4.1.2, because this repository does not install one. The digest was computed from qadi's copy and seen there by hand.
- Open: 4.2.3 is not pinned. Its comparison shows two differences in schemas that no row depends on; the pin is a slice of its own.
- Next: review, then the gate.

#### What was compared

effect 4.0.0-rc.117 and 4.1.2, as they are installed.

**The rows**

| Row | Programs on both releases | Result |
|---|---|---|
| `Effect.succeed`, `fail`, `sync`, `map`, `flatMap`, `catchTag`, `catch`, `result`, `option`, `all`, `Effect.gen` | 9,000 random programs (seeds 1 to 3) against the model, run again with 3,000 on 2027-01-01, and 3,000 of `scripts/effect-releases.mjs` (seed 7) | as the model, same order of calls |
| the same rows on an Effect from outside | five kinds of cause through six rows | differ for a failure and a defect at once (assumption of T-P6-804) |
| a port read, a port operation, `.use`, `.useSync` | in the random programs, by `provideService` | as the model |
| `Layer.succeed`, `Context` | fixed programs | same |
| the fields of `Option` and `Result` | fixed programs | same. `yield*` of one is no row: TypeScript refuses it, and Node ends with one defect on both |
| `Data.TaggedError`, `Data.TaggedClass`, `Data.Class` | fixed programs: fields, key order, `JSON.stringify`, `instanceof` | same |
| the schemas of §6 | about 46 constructors against 45 values; 3,000 random schemas with 24,000 values, and 3,000 of the script | same |
| the functions that §6 lists | 1,928 calls of 227 functions with hard arguments | differ in the forms that §6 refuses |
| the functions of `Array`, `Function`, `Option`, `Record`, `String`, `Struct`, `Tuple` that §6 lists | in the same calls | differ in `snakeToCamel`, `capitalize`, `uncapitalize` |
| `Record.keys`, `Record.size` (T-P6-467) | fixed programs; both releases are held by the digest of their file | same |

**Not compared:** the rest of `effect/unstable/…`, and concurrency. No row is there.

**The files.** 49 of the 62 core files differ. All were read, and the files of `Schema` too.

| Files | What the difference does to a row |
|---|---|
| `internal/core`, `internal/effect`, `Cause` | a cause with a failure and a defect at once; nothing else that a row reaches |
| `String` | `snakeToCamel`, `capitalize`, `uncapitalize` |
| `Equal`, `Hash`, `internal/equal`, `Iterable` | no row runs them (V8's count of calls is 0 on both releases for random effects, random schemas, every call with hard arguments, and programs with layers, ports, `Data` classes and `Record.keys`/`size`; only a cause with several reasons runs them). Equality gave the same answer for 60,000 random pairs. It differs for two `ArrayBuffer`s with other bytes (equal only in rc.117) and for an object with a member `~effect/Equal` that is no function (rc.117 throws) |
| `Formatter` | only `formatJson` changed, and no row calls it; `format`, which writes the texts of schemas, is the same |
| `Array`, `Option`, `Record` | `partition`, `partitionMap` and `separate` give their halves in the other order; none is a row |
| `SchemaRepresentation` | not read: only `index.js` imports it in both releases, and `Schema.toRepresentation` is refused |
| the others | nothing that a row reaches |

**Direct uses.** `Equal.equals`, `Hash.hash`, `Array.contains`, `Array.dedupe`, `Option.contains`, `HashMap.size`, `HashSet.size`, `Iterable.takeWhile`, `Formatter.formatJson` and `Schema.toRepresentation` in code were put through the front: each is refused with TSL-E401. `S.is(S.UniqueArray(S.String))(a)` is refused TSL-E213, and `===` on two errors TSL-E303.

### 2027-01-01T11:19Z · obj-O6 · review → done (code head 1c82f307f, on the branch of the place 26daa037f)
- **Read:** the whole change and its repair. On the branch of the place the three commits of code are the same, but for a line of `schema-load.test.ts` around one of them.
- **One finding, at dce39ce46, repaired in 1c82f307f:** the key of `S.Record` that mixes literals with a pattern (a template, `S.String`, `S.Number`, `S.Symbol`) was never looked at. One literal twice beside such a pattern throws on rc.117 and was `typeOnly`, on main too; `1` and `"1"` beside one throw on 4.2.3.
- **Own programs at 1c82f307f:** 74 (44 and 30; the handoff counts the first set as 43) on rc.117, 4.1.2 and 4.2.3. None that throws on one of the three is without a code, and different literals beside a pattern are still accepted.
- **The pin, checked by own programs:** `npm pack effect@4.1.2` is qadi's copy; 357 files give the digest of the handoff. My walk of the imports finds 266 files, all in the 16 folders. Through the front the real copy "was compared with our rows on 2027-01-01"; a changed file in `dist/sql` or `dist/internal/arbitrary` makes it no compared copy, and one in `dist/ai`, which no row reaches, does not.
- **Gate of landing place 1 on c6a966aa1 (T-P6-805, 673, 815, 817 and the early slice of T-P6-505), as the place reported it:** front 391 files run and 15 reused, 23,731 tests; cli 65 and 63; drt 2 and 49; script-tests 113 and 2; `recorded-tsir`, `throw-free`, `qadi-e2e` and the quick checks green. Translate was red in one test, the control of `concatenation-of-many-parts.test.ts`, which belongs to T-P6-236. `gate-readers` did not run because of that red. The place runs both again on 8eef32e83 (main fcb8aff82, which has the repair, with this round and ff743ea52) and merges only when that is green. This entry was written before it ended.
- **Not run by me:** the test files, the whole suites, the mutants, the random comparison of the releases and the comparison on qadi; those numbers are the author's or the gate's. Nobody ran `pnpm check` or mutation tests by Stryker.
- **Open:** 4.2.3 is not pinned (T-P6-819).
