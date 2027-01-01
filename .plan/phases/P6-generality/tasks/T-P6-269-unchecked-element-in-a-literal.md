---
id: T-P6-269
title: "With `noUncheckedIndexedAccess` off, an element inside a literal or a conditional at a place typed `T | undefined` is refused TSL-E246"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T03:07Z
size: S
priority: normal
depends_on: [T-P6-217, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/test/unchecked-element-in-a-literal.test.ts"
  - "packages/front/test/fixtures/unchecked-element-in-a-literal/**"
  - "packages/translate/test/unchecked-element-in-a-literal.test.ts"
  - "packages/translate/test/fixtures/unchecked-element-in-a-literal/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/translate/test/tag-decided-in-order.test.ts"
  - "packages/translate/test/fixtures/tag-decided-in-order/**"
  - "fixtures/provenance/*unchecked-element-in-a-literal*"
  - "spec/changes/CCR-EL-811.md"
  - "packages/translate/test/recorded/requests/translate/unchecked-element-in-a-literal.json"
  - "packages/translate/test/recorded/0c8b1ca13258325eb127448fc8527ea349b03d114ca4950aa8a64a4fc85de5b5.json.gz"
  - "packages/translate/test/recorded/1f6d5900465baad82896b3d5c12a68b141d09808bb186b9fcb0f5ed852dde106.json.gz"
  - "packages/translate/test/recorded/ff688b0b947f3ba45864c0e11bf28f58f941b51ca390eefdf25a0a6eb1872e2c.json.gz"
  - "packages/translate/test/recorded/d387bff4fae288c16262ddb50b6b55c5609e1313c8fb4f7b82cee72c17fe1cf0.json.gz"
  - "packages/translate/test/recorded/fa1bf22c8f29c41ba4932adddfbd0b3f35abcdf5f29e77f3267cf079faabcfa9.json.gz"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/fixtures/panic-element-in-a-literal/**"
  - "fixtures/provenance/*panic-element-in-a-literal*"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-811
---

# T-P6-269 — unchecked element in a literal

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-impl-T-P6-217: found by the probe of that task. Loud: a located refusal.

## Goal
An index read inside a literal, a conditional or a function is the option of the element where the position is typed `T | undefined`, as it is at a returned value and an argument.

## Why
With `xs: string[]` and the flag off:

```ts
interface B { readonly v: string | undefined }
function box(b: B): string { return b.v ?? "none" }
box({ v: xs[0] })                                                         // TSL-E246
function list(xs: string[]): (string | undefined)[] { return [xs[0]] }    // TSL-E246
function arm(xs: string[], b: boolean): string | undefined { return b ? xs[0] : "d" }   // TSL-E246
```

Each is accepted with the flag on. The checker types the literal by the weakened element (`{ v: string }`), so T-P6-27 refused every such item. Since T-P6-217 an item at a place typed `unknown` is accepted: what holds it is lowered at the type of its position (`LANDED`), and what reads the checker's own type of the holder is refused (`landsUnread`).

One thing is harder than at `unknown`: a place declared as a union is narrowed by what is stored in it. `const o: A | C = { v: xs[0] }` with `A = { v: string }` and `C = { v: undefined }` is narrowed to `A` by the weakened literal, so `o.v` would be read as a `string`.

## Read first
- `packages/front/src/lower/expr.ts`: `useTakesAbsent`, `landsUnread`, `atUnknownPlace`, `landedType`
- The row of `TSL-E246` in `spec/components/008-tsl-diagnostics.md`

## Instructions
1. Red first: an item of an object, a tuple and a list literal, a nested one, an arm, a function body, each returned, passed, declared and assigned.
2. Extend the question of `landsUnread` from `unknown` to a type that admits `undefined`. Keep refused a position whose declared type is a union that the stored value narrows.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unchecked-element-in-a-literal.test.ts packages/translate/test/unchecked-element-in-a-literal.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted, over a list with the element and one without
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `const x: T | undefined = xs[i]` and `x = xs[i]`, where the checker narrows the name itself.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/landing.ts`, `expr/absentable.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2027-01-01T03:07Z · obj-O5 · claimed
- By order of the coordinator, on 4180aaa0a, the landing head of T-P6-346 + 347. First whether each form still is refused.
- The same branch takes the two rows that T-P6-346 owes, and the two messages of `OBJECTIVES.md` O5 (TSL-E118, TSL-E512) unless they touch too many recordings.

### 2027-01-01T03:45Z · obj-O5 · handoff
- **Still there on 4180aaa0a** for each form of the task but a function body. Source commit be649718f, on the landing head of T-P6-346 + 347.
- **The rule** (`landsAbsent`, `front/src/lower/expr/landing.ts`): an index read inside a literal or a conditional is the option of the element where its place is typed `T | undefined` and nothing reads the checker's own type of what holds it. What holds it was already lowered at the type of the place (`LANDED`).
- **Still refused:** a literal at a union of which a member that it fits says that the value is there (`{ v: string } | { v: undefined }`; a tag excludes a member); a conditional alone at an assignment or a module constant; a literal that a pattern destructures; the value of an assignment; a type parameter's argument; below a `satisfies` or an `as const`; beside a `??`.
- **Beyond the task:** `const o: string | undefined = b ? xs[0] : "d"` inside a function is taken too. T-P6-90 judges each use of the name, so `o ?? "none"` is accepted and `o.length` is refused.
- **Tests:** 31 functions are byte for byte the TSIR of the flag on; 23 declarations are refused; 32 functions times 3 lists give Node's value in Lean. Two old rows of `unchecked-index-names` (`item`, `shorthand`) moved from refused to accepted.
- **Hand mutants:** 17, none survives. Three, on the declaration case, ran on the final source; the others ran before that case was widened. "The tag in an optional field counts" (`union-merge.ts`) leaves the test green, since the test reads a recording; extracting the fixture again shows `optionalTag` accepted, so the freshness check of the recordings should catch it (that check was not run with the mutant).
- **Owed for T-P6-346:** the constant that gives the tag twice (`constantTwice`) and the tag in an optional field (`optionalTag`).
- **Messages:** TSL-E118 for types of a cycle of modules says "put the types of the cycle in one module" (one recording). The TSL-E512 beside it no longer happens: both records are one shape, and Lean gives Node's value. That was tried for interfaces, not for unions.
- **Run:** type check; static-steps, documents, guards, source-readers, source-rows, test-lists green; 610 recordings fresh; goldens and corpus byte-identical. plan-state is red only for the 48 files of the base that are not on main. static-steps, guards, source-rows, test-lists and the recordings ran on 2b1cbd042, which differs from be649718f by two file names in `fixtures/provenance/` and one line of `vitest.config.ts`.
- **Not run:** the whole suites, the censuses, `pnpm check`. They are left to the gate (§9.2).
- **Found, not repaired, loud:** `async (): Promise<string | undefined> => xs[0]` and a place typed `T | null | undefined` are refused TSL-E246 for a direct read too.

### 2027-01-01T04:00Z · obj-O5 · repair after the finding of the reviewer
- **3daf59627.** A literal at a union that fits none of its members as it stands (`{ ok: b, v: xs[0] }`, the tag typed `boolean`) is refused TSL-E246, also where such a literal is further out. The front end had accepted it, and only the translator stopped it. The way that the reviewer proposed (a member is dropped only where no part of the type fits) left a record whose field said `string` while its value was the option: such a literal is lowered at the checker's own type. So it is refused also where every member takes `undefined`.
- **Rows:** six more in `refused.ts` (29): a `boolean`, a conditional and a named tag, the short form, a tag that only fits members that take `undefined`, and a tag further out.
- **Mutants:** five on the changed lines. Four are killed. `places.length > 1` as `> 0` stays green: at one type a literal that type-checks fits.
- **Run on this source:** type check; the test of the task in the front end and in Lean and two of its neighbours (4 files, 137 tests); static-steps, documents, guards; the 68 probes of the reviewer: what Node throws for is refused, but for the two casts; 610 recordings fresh.

### 2027-01-01T04:44Z · obj-O5 · the older tests near the rule
- **The source is unchanged** since 3daf59627. This is tests and one fixture.
- **`flag-dependent-types.test.ts` stated the limit that this task takes away:** `[xs[i]]`, `{ a: xs[i] }` and `c ? xs[i] : undefined` at a place that takes `undefined` were to be refused. The list and the conditional are now rows with the same TSIR as with the flag on. The object has a row of its own: with the flag off it is the record that the place declares, with the flag on the checker's own type of the literal.
- **The reviewer a472f874521f06b62 decided that these rows may change,** from 236 programs against Node on d1cb45592 (111 refused; of the 125 accepted, 106 compared with Lean and none with another value).
- **The panic sweep** did not reach five new questions of `landing.ts`. The fixture `panic-element-in-a-literal` reaches them, and no lost answer makes a refused form accepted.
- **Run:** 9 files, 848 tests, among them `lower-panic`, `lower-panic-queries`, `lower-panic-classes`, `lower-panic-fixtures`, `panic-survivors` and `recurring-panic-reads`: 846 green. The two reds were one pair of the sweep's list that the new fixture makes needless; it is out, and the tests of that list and that target were run again, green. Before that, 41 older files near the rule: these five reds and no other of 1433.
- **Not run:** the whole suites, the censuses, `pnpm check`.

### 2027-01-01T06:04Z · obj-O9 · review → done (head 641132212)
- **Verdict:** approved, by a472f874521f06b62 (obj-O9). I read the source, the tests and the spec at 5e259678e. The source commits have the same patch here (`git range-diff`), and `landing.ts`, `absentable.ts`, `other-modules.ts`, the two tests of the task and the fixtures in `front` are byte for byte the same.
- **Own checks at 5e259678e:** three test files, 174 of 174. 236 programs against Node on the earlier head d1cb45592: 125 accepted, 106 of them compared with Lean, none with another value. The 29 refused forms with a checker answer lost at each read of `properties` and `typeOfSymbol`: none becomes accepted. The same for the lines of `landing.ts` and `absentable.ts` that ask the checker, as far as a fixture reaches them; `absentable.ts` 145 to 147 is not reached, and this task does not change it.
- **From the gate of landing place 2 on c115a4e5a, by its word; I did not read the logs:** `translate` 460 of 460 files, 5,861 of 5,861 tests, of which 38 files ran and 422 were taken over (record f47af044e80072da). generality-census and qadi-e2e green. 616 recordings fresh.
- **`front`:** 393 of 396 files green. The three red ones, `external-and-callback-mutation` (19 rows), `array-like-by-name` (2) and `date-objects` (1), are red through the new texts of T-P6-330 and not through this task. On 641132212, where T-P6-330 has repaired them, they and `record-class-argument-unobservable` are green: 256 of 256.
- **Not covered:** whole `front` has not run on 641132212. `cli` and gate-readers were still open when this was written; place 2 merges only when they are green. `pnpm check` is left to the sentinel.
