---
id: T-P6-28
title: "`ts-lean extract` crashes with an uncaught SchemaError (Declaration id) on badrap/valita@87b62bb instead of a located refusal: fix it, keep a regression fixture, and add a crash-freedom test over the generality corpus"
phase: P6
lane: front
status: done
owner: wf18-impl-T-P6-28
claimed_at: "2026-12-01T05:38:46Z"
size: M
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/front/test/instance-id-schema.test.ts"
  - "packages/front/test/fixtures/instance-id-schema/**"
  - "packages/front/src/mono.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/valita-instance-id.test.ts"
  - "packages/front/test/fixtures/valita-instance-id/**"
  - "packages/cli/test/extract-crash-freedom.test.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "THIRD_PARTY_NOTICES.md"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-C5]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-28 — Extract crash freedom (valita regression)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (the crash-freedom test runs over the re-admitted corpus)
> **Filed by:** wf17-plan-H14 (H-14 plan change 5), from the P6 judge panel's candidate measurement (D-13 §5).
> **Unblocks:** [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`ts-lean extract` never ends in an uncaught exception on strict-clean TypeScript: the valita input that crashes today yields located refusals (or extractions), and a test proves crash freedom over every committed generality library.

## Why

On `badrap/valita@87b62bb6` (MIT, 2,451 lines, `tsc` strict exit 0) `ts-lean extract --json` crashed with an uncaught `SchemaError: Expected <Declaration> at ["modules"][0]["functions"][0]["id"]`: the front end built a declaration id the TSIR schema rejects, and the whole project produced nothing. The census counts what extract reports, so a crash on unseen strict TypeScript makes the census untrustworthy (H-14 open risk).

**Diagnosis (wf-plan-p628, 2026-12-01, main `0a7d7267`).** The rejected id is a monomorphic instance id with two `#`: valita's `function dedup<T>(arr: T[]): T[]` (src/index.ts:1758), called at a declared type, becomes `v:<rel>/src/index.ts#dedup__ref(t:<rel>/src/index.ts#EnumArrayBigintBooleanNullNumberObjectStringUndefined)`. `isPathId` (`packages/tsir/src/schema.ts`) accepts exactly one `#`, so `decodeTsirProgram` in `packages/front/src/write.ts` throws. The cause is `encodeTypeInstance` in `packages/front/src/mono.ts:357-358` (``case "ref": return `ref(${type.decl})` ``), which copies the type id, `#` included, into the instance key. `planMonomorphization` then builds the id as `` `v:${generic.rel}#${generic.name}__${key}` `` (`mono.ts:501` and `:533`). Minimal repro, 3 lines, strict, `nodenext`: `interface Box { readonly n: number }` / `function id<T>(x: T): T { return x }` / `export function f(b: Box): Box { return id(b) }` → `ts-lean extract --json` exit 1, `SchemaError: Expected <Declaration> at ["modules"][0]["functions"][0]["body"][0]["value"]["callee"]`, produced id `v:…/src/index.ts#id__ref(t:…/src/index.ts#Box)`. The front unit tests never decode, so they pass with these ids: `mono.test.ts:58` and `hardening.test.ts:37` pin `project__ref(t:…#Subject)` and `pickStep__ref(t:…#Plan)`, and must change with the encoding. Probe: in a scratch copy of `packages/front/src` (not committed), escaping the `#` in the `ref` case alone makes both the repro and the whole of valita decode (valita: 18 extracted, 117 refused, 2 type-only, 4 re-exports, no exception). No other front-end module is involved. The same defect is filed as [T-P0-65](../../P0-front-end/tasks/T-P0-65-instance-id-schema.md) (todo, found by a T-P3-15 probe). Whichever task lands first fixes `mono.ts`. If T-P0-65 is done first, this task adds only the valita fixture and the crash-freedom test.

## Read first

- the panel's clone `.tmp/p6dec/replace/valita` (scratch, may be gone: re-fetch `badrap/valita` at `87b62bb68c4cb221e49ecc496f24e6f9fd935371`, MIT) and its `tsconfig.ts-lean.json` (strict, `nodenext`)
- `packages/front/src` where declaration ids are built (`v:<file>#<name>`), and `packages/tsir/src/schema.ts` (the `DeclarationId` pattern)

## Deliverables

- the fix at the id construction (or a located refusal where no valid id exists), with a minimised regression fixture derived from valita under `packages/front/test/fixtures/` (MIT notice in `THIRD_PARTY_NOTICES.md`, provenance row in `fixtures/README.md`)
- a crash-freedom test: `extract` over every `fixtures/generality/*` library exits normally (refusals allowed, an uncaught exception or a non-zero exit other than a project refusal fails the test)

## Instructions

1. Reproduce on the pinned valita sources, minimise to the declaration that crashes, and record the minimised source and the id the front end produced in the handoff.
2. Fix the cause (an id the schema should accept is a schema bug only if spec 005 says so; otherwise the front end must produce a valid id or refuse with a registered code).
3. Run the same extract over the strict-clean candidate pool of D-13 §5 (`@std/semver`, `@std/datetime`, `@formkit/tempo`, valita, jsonc-parser) in scratch clones and list the result per library in the handoff; only the committed generality trees go in the test (no network in tests, §11 rule 5).

## Acceptance criteria


- [x] (from T-P0-65, merged) the T-P0-65 probe (`export const idg = <T,>(x: T): T => x` called as `idg<Rule>(r)`, plus a generic instantiated at a union and at an array of records) extracts with `ts-lean extract --out` (exit 0), every instance id is a valid `DeclId` (encoding deterministic and injective, no `#` in the key), and `ts-lean translate --tsir` reads the output
- [x] the minimised valita fixture extracts with located outcomes and no exception — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] the crash-freedom test over `fixtures/generality/*` → exit 0 (its file named in the handoff)
- [x] the pool sweep (step 3) is in the handoff, one line per library
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88) (R2 for the touches amendment of the merge train wf24-train-1, D-14 §4)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied (full gate: train wf24-train-1)

## Pitfalls

- A broad `try/catch` that turns the crash into a generic refusal hides the defect (see C09.51 / T-CHK-48: catch-alls catch the panic, not everything). Fix the id, or refuse with a specific code at the specific site.
- The crash-freedom test spawns the CLI per library: classify it in `SPAWNING_TESTS` if the vitest project rules require it.

## Out of scope

- Admitting valita to the corpus (D-13: zod stays)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T12:00Z · wf-plan-p628 · todo (plan amendment, PROTOCOL §6.3)
- Did: diagnosed the crash (see Why, "Diagnosis"): the instance key encodes a `ref` type argument with its `t:…#Name` id (`packages/front/src/mono.ts:357-358`), so the instance `DeclId` gets a second `#`. touches narrowed: `packages/front/src/**`, `packages/front/test/**`, `packages/cli/test/**` → `packages/front/src/mono.ts`, `packages/front/test/mono.test.ts`, `packages/front/test/hardening.test.ts` (both pin `__ref(t:…#…)` instance names), `packages/front/test/valita-instance-id.test.ts`, `packages/front/test/fixtures/valita-instance-id/**`, `packages/cli/test/extract-crash-freedom.test.ts` (spawns the CLI), `vitest.config.ts` (its `SPAWNING_TESTS` entry), `fixtures/README.md`, `THIRD_PARTY_NOTICES.md`.
- Next: start from the 3-line repro in Why. Encode the `ref` key without `#`, deterministically and injectively (T-P0-65 deliverable 1). Spec 005 does not define the instance key, so no spec change is needed. Coordinate with T-P0-65, which touches the same `mono.ts`. Scratch evidence is in `.tmp/p6dec/p628/` (`min/`, `dump.ts`, `run.ts`, a patched `front/` copy).

### 2026-12-01T04:53Z · orchestrator · todo (plan amendment, PROTOCOL §6.3)
- T-P0-65 merged into this task (same `mono.ts` defect): its deliverables (an injective, `#`-free instance key for every type argument; a decode test over a record, a union and an array of records) and its probe acceptance are added here; touches += T-P0-65's test file and fixture dir. T-P0-65 is dropped.

### 2026-12-01T06:03Z · wf18-impl-T-P6-28 · claimed → in-progress → review
- Claim (`b29adf09`): `check-plan --write` refused the bare claim with D-01 V10 (`T-TRK-29 … touches vitest.config.ts of in-flight T-P6-28; add it to depends_on`). The claim commit therefore also adds `T-P6-28` to T-TRK-29's `depends_on` (T-TRK-29's filing text: "If check-plan names another overlap on the day of the claim, add the edge"). That is the only edit outside this task file in the claim; reviewer, please confirm.
- Step 1 (repro, minimised). On main, the pinned valita sources (`.tmp/p6dec/replace/valita`, `badrap/valita@87b62bb68c4cb221e49ecc496f24e6f9fd935371`) crash at `["modules"][0]["functions"][0]["id"]`. Minimised source = `packages/front/test/fixtures/valita-instance-id/input.ts`: the `InputType` alias (8 string literals) + `function dedup<T>(arr: T[]): T[] { return [...new Set(arr)] }` + `export function expectedTypesOf(expectedTypes: InputType[]): InputType[] { return dedup(expectedTypes) }`. Produced id on main: `v:packages/front/test/fixtures/valita-instance-id/input.ts#dedup__ref(t:packages/front/test/fixtures/valita-instance-id/input.ts#EnumArrayBigintBooleanNullNumberObjectStringUndefined)`. The 3-line repro in Why also crashed on main (exit 1, SchemaError at `…["callee"]`). It now exits 0 with `v:src/index.ts#id__ref(t:src/index.ts%23Box)`.
- Step 2 (fix, `packages/front/src/mono.ts` `encodeTypeInstance`). Every free string in the key (type id, literal, lib model id, opaque origin fields) goes through `keyAtom`, which percent-encodes `%` `#` `(` `)` `,` `;`. The key therefore has no `#`, and every term is self-delimiting, so the `_`-joined tuple key is injective. Two non-injective cases on main also fixed: `fn` dropped `throws` and `rest` (now `fn[r](params[;throws]);result`), and `opaque` kept only `origin.k` (now every origin field). Keys without those characters are unchanged (`str`, `lit("x")`, `lit(1)`, `fn(num);str`, `rotup(num,str)`, and the corpus's `permissionKey__str_str`). The scratch probe escaped only the first `#` of a `ref`. A literal `"a#b"` also crashed (`idg__lit("a#b")`, covered by the instance-id-schema fixture). Spec 005 does not define the instance key, so there is no spec or CCR change.
- Scope amendments (§6.3; checked: no in-flight task touches either path). `packages/front/test/mono-defaults.test.ts` pins `#EnumAB` / `#RecordA-…` inside instance names (now `%23`; the test decodes the key back to the type id with `decodeURIComponent`). `.reports/tsl/census/qadi.json`: check-step 71-census-freshness failed after the fix. The census records the instance `foldExplanationCases__ref(t:packages/core/src/Explanation.ts#Piece)`, now `…%23Piece`. It was regenerated with `node --experimental-strip-types scripts/tsl-census.mjs` (qadi HEAD = recorded `a3ac039a`, `packages/core` clean). The delta is that one line; counts are unchanged (47/986 extracted, 691 refused). `qadi-e2e.json` (not gated) holds no `ref` instance and is unchanged. The generality census holds no instance with an escaped character.
- Step 3, pool sweep (`ts-lean extract -p <clone>/tsconfig.ts-lean.json --out .tmp/pool-<lib> --json`, scratch clones in `.tmp/p6dec/replace/`, branch code):
  - @std/semver (`f834d02`): exit 1, stderr empty, 114 decls: 15 extracted, 69 refused, 5 type-only, 25 re-exports
  - @std/datetime (`f834d02`): exit 1, stderr empty, 59 decls: 27 extracted, 17 refused, 8 type-only, 7 re-exports
  - @formkit/tempo (`e80e7f2`): exit 1, stderr empty, 220 decls: 5 extracted, 130 refused, 13 type-only, 72 re-exports
  - valita (`87b62bb6`): exit 1, stderr empty, 141 decls: 18 extracted, 117 refused, 2 type-only, 4 re-exports (was: uncaught SchemaError)
  - jsonc-parser (`de0d2fd7`): exit 1, stderr empty, 66 decls: 6 extracted, 52 refused, 8 type-only
- Acceptance:
  - T-P0-65 probe (`packages/front/test/fixtures/instance-id-schema/input.ts`: `idg<Rule>(r)`, `idg` at the union `Shape`, at `readonly Rule[]`, and at `"a#b"`): `ts-lean extract -p …/instance-id-schema/tsconfig.json --out .tmp/probe-out` → exit 0 (10 declarations, 8 extracted, 0 refused); `ts-lean translate --tsir .tmp/probe-out --out .tmp/probe-lean --namespace ProbeP628` → exit 0 (12 declarations translated, 0 refused; e.g. `def «idg__ref(t:input.ts%23Rule)»`). Ids and decode: `npx vitest run packages/front/test/instance-id-schema.test.ts` → 5 passed (one-`#` ids, `decodeTsirProgram` before and after `writeProgram`; `encodeTypeInstance` #-free, injective over 38 adversarial types, deterministic)
  - valita fixture: `npx vitest run packages/front/test/valita-instance-id.test.ts` → exit 0, 1 passed (decodes, every outcome has a span, instance `dedup__ref(t:…%23Enum…Undefined)`)
  - crash freedom: `packages/cli/test/extract-crash-freedom.test.ts` (in `SPAWNING_TESTS`): `npx vitest run tests/vitest-projects.test.ts packages/cli/test/extract-crash-freedom.test.ts` → exit 0, 15 passed. It covers the 5 committed `fixtures/generality/*` trees (discovered by `tsconfig.ts-lean.json`) and the 2 regression fixtures, through the real CLI with `--out --json`. Exit 0/1 needs the JSON report, the summary line, every outcome located and the `--out` directory decoding (`decodeGoldens`). Exit 2 needs a `projectErrors` report. A Node stack on stderr fails. With main's `mono.ts` it fails on valita-instance-id and instance-id-schema (2 failed, 6 passed).
  - pool sweep: above
  - `pnpm check`: deferred to §9 step 5 (reviewer). No §7 exception applies: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile or `schema.ts`, and `vitest.config.ts` only gains one `SPAWNING_TESTS` entry.
- Cheap gates (branch rebased on main `90c61118`): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (575 valid; stale-tracker warnings only, by design on a branch).
- Pre-review gate: `npx vitest run packages/front` → exit 0 (99 files, 7208 tests); `npx vitest run packages/cli tests/vitest-projects.test.ts` → exit 0 (28 files, 851 tests). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness → exit 1 before the census regeneration, exit 0 after; 71-tsir-determinism → 0; 72-tsir-goldens → 0 (goldens unchanged); 73-assumptions → 0; 74-corpus-lean → 0 (corpus Lean unchanged).
- Implementer mutations (mutation → killing test; all 11 killed):
  - M1 `keyAtom` returns its input → instance-id-schema (4 tests), valita-instance-id, extract-crash-freedom (valita-instance-id, instance-id-schema)
  - M2 `#` not escaped → instance-id-schema ("no key carries a `#`", ids, decode), valita-instance-id
  - M3 `%` not escaped → instance-id-schema "distinct type arguments get distinct keys" (`lit("a#b")` vs `lit("a%23b")`)
  - M4 `(` `)` `,` not escaped → "distinct keys" (a `ref` payload `X),ref(t:b.ts#Y`)
  - M5 `;` not escaped → "distinct keys" (`lib` model `…;num` vs model + arg; `opaque` package `p;m`/`n` vs `p`/`m;n`). It first survived because the lib pair did not collide; the pair was fixed and the opaque pair added.
  - M6 `fn` throws dropped, M7 `fn` rest dropped, M8 `opaque` kind only, M11 `lib` model not escaped → "distinct keys" (M11 also "no `#`")
  - M9 `lit` not escaped → "no `#`", ids, decode (the `"a#b"` instance)
  - M10 `ref` not escaped → the same 7 tests as M1
- Open (for the orchestrator; not filed, outside touches):
  - (a) `packages/cli/src/commands/extract.ts` catches any non-`ProjectRefused` error from `extractTypeValid`/`tsirGoldenFiles` and reports it as `extract: project refused: <message>`, exit 2. A planner or front-end defect thrown there would look like a project refusal (the C09.51 / T-CHK-48 catch-all pattern). The crash-freedom test fails that case (exit 2 without `projectErrors`), but the catch-all stays.
  - (b) An instance id `v:<rel>#g__str` can still equal a user declaration literally named `g__str` in the same module. That is global id uniqueness, not key injectivity, and was not checked here.

### 2026-12-01T07:30Z · wf18-rev-T-P6-28 · review → in-progress (changes requested)
- Reviewed the head `42000732` (based on main `90c61118`; main is now `ae631eac`, and the only new commits there are T-P2-60's, in `packages/translate`).
- Step 1: the diff matches the Deliverables and the Pitfalls (no catch-all added). The diff to either tracker is empty. Deviations 1–5 are accepted: T-TRK-29's text asks for the V10 edge; `mono-defaults.test.ts` pins `#`; the census change is the single `%23Piece` line, and 71-census-freshness passes on it.
- Step 2, re-run (all pass):
  - Probe: `ts-lean extract -p …/instance-id-schema/tsconfig.json --out` → exit 0 (10 decls, 8 extracted). `translate --tsir` → exit 0, 12 translated. The generated Lean also compiles with `lean -o` (External, Shapes, Input, Input/Oracle → exit 0), including `«idg__lit("a%23b")»`.
  - The 3-line Box repro → exit 0, empty stderr.
  - Targeted vitest (instance-id-schema, valita-instance-id, mono, hardening, mono-defaults, vitest-projects, extract-crash-freedom) → 57 passed.
  - Pool sweep reproduced, same numbers on all 5 libraries (exit 1, empty stderr; valita: 18 extracted, 117 refused).
- Step 3, test probes:
  - With main's `mono.ts`, extract-crash-freedom fails 2 of 8 (valita-instance-id, instance-id-schema).
  - A throw injected in `encodeTypeInstance`, which extract.ts catches and reports as exit 2, also fails the test (1 of 8). The exit-2 branch therefore works.
- Step 3, implementation mutations of `mono.ts`, run against the 5 front test files:
  - Killed: P2 (local origin drops `module`), P3 (lib origin drops `name`), P7 (`rest` marker dropped), P8 (`#` escaped lossily as `_`).
  - Equivalent: P5 (`(` not escaped) and P6 (`,` not escaped). Every atom is bounded by an escaped `)` or `;`, so the key stays injective.
  - **Survived: P1 and P4** (findings below).
- Step 4: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan` → 0 (stale-tracker warnings only). Each step run on its own with `run-check.mjs --step` → 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean.
- Findings (fix these, then return to review):
  - [ ] **F1. The new `opaque` package encoding is not pinned field by field.** Mutation P1 drops `origin.export` from the `package` case of `originAtoms`. All tests pass, but two opaque types exported from the same package module (`{pkg:"p",module:"m",export:"E"}` and `{…,export:"F"}`) then get the same instance key, and so the same instance DeclId. Add a pair to `distinct` in `instance-id-schema.test.ts` that differs only in `export`. Also add a `package` pair that differs only in `pkg` and one that differs only in `module`, so that dropping any single field is killed.
  - [ ] **F2. The new `fn` `throws` encoding is not pinned against the parameter list.** Mutation P4 changes the `throws` separator from `;` to `,` inside `fn(...)`. All tests pass, but `{params:[num], throws:str, result:str}` and `{params:[num,str], throws:null, result:str}` then both encode as `fn(num,str);str`. Add the second type to `distinct`. With it, P4 is killed.
  - After F1 and F2, re-run P1 and P4 and record the killing test of each.
- Not run: the full `pnpm check`, because this review does not approve (§9 step 5).

### 2026-12-01T07:20Z · wf18-impl-T-P6-28 · in-progress → review
- Did: F1 and F2 fixed, test-only (`packages/front/test/instance-id-schema.test.ts`, +4 entries in `distinct`, now 42 adversarial types). `mono.ts` unchanged.
  - [x] F1: three `package` opaques added next to `{pkg:"p",module:"m",export:"E"}`: `export:"F"` (differs only in `export`), `pkg:"q"` (differs only in `pkg`), `module:"n"` (differs only in `module`).
  - [x] F2: `{k:"fn",params:[num,str],result:str,throws:null}` added next to `{params:[num],throws:str,result:str}`.
- Mutations (mutation → killing test; all killed, run with `npx vitest run packages/front/test/instance-id-schema.test.ts`):
  - P1 `originAtoms` `package` case drops `origin.export` → "distinct type arguments get distinct keys" (1 failed, 4 passed)
  - P1b drops `origin.pkg` → the same test (1 failed)
  - P1c drops `origin.module` → the same test (1 failed)
  - P4 `fn` throws separator `;` → `,` → the same test (1 failed)
  - `mono.ts` restored byte for byte after each (`cmp` → equal).
- Acceptance: `npx vitest run packages/front/test/instance-id-schema.test.ts` → exit 0, 5 passed. `pnpm check`: deferred to §9 step 5 (no §7 exception; this round's diff is one test file).
- Pre-review gate: `npx vitest run packages/front` → exit 0 (99 files, 7208 tests). The check-steps are not re-run: the diff changes no refusal code, extraction outcome, TSIR or translator input (test file only); the previous entry's runs stand. `packages/cli` is untouched by this round.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (575 valid; stale-tracker warnings only, by design on a branch).
- Open: unchanged from the previous implementer entry ((a) extract.ts catch-all, (b) global id uniqueness), not filed.

### 2026-12-01T08:10Z · wf18-rev-T-P6-28 · review → in-progress (changes requested, round 2)
- Reviewed the head `55a97baf` (based on main `90c61118`; main is now `391da024`, and the new commits there touch `packages/translate`, `spec/**` and plan files only).
- Step 1: the round-2 diff is 4 entries in `distinct` in `packages/front/test/instance-id-schema.test.ts` plus this task file; `mono.ts` is unchanged. Tracker diff vs main is empty; every changed path is in `touches`. No deviation claimed; the decision not to re-run the check-steps or the cli suite is accepted (the round changes one front test file).
- Step 2, re-run: `npx vitest run` instance-id-schema, valita-instance-id, mono, hardening, mono-defaults, `tests/vitest-projects.test.ts`, `packages/cli/test/extract-crash-freedom.test.ts` → 7 files, 57 passed.
- Step 3, mutations of `packages/front/src/mono.ts`, run against the 5 front test files (`mono.ts` restored and `cmp`-equal after each):
  - F1/F2 re-checked, all killed by "distinct type arguments get distinct keys": P1 (`package` drops `export`), P1b (drops `pkg`), P1c (drops `module`), P4 (`fn` throws separator `;` → `,`). Also killed: P10 (`originAtoms` without `keyAtom`), P13 (`lib` model not escaped, 2 failed).
  - Equivalent: P11 (origin kind atom dropped in all three cases: lib/local/package have 1/2/3 escaped atoms, so the `;` count still separates them); P12 (`lib` args joined by `;` instead of `,`: a term never ends where a `;`-suffix could start a valid term; this join is also unchanged from main).
  - **Survived: P9** (findings below).
- Step 4: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0.
- Findings (fix these, then return to review):
  - [ ] **F3. The `local` opaque origin's `name` is not pinned.** Mutation P9 drops `origin.name` from the `local` case of `originAtoms` (`[origin.k, origin.module, origin.name]` → `[origin.k, origin.module]`); all 42 tests still pass. Two local opaque types from the same module (`{k:"local",module:"a.ts",name:"C"}` and `{…,name:"D"}`) then share an instance key, and so an instance DeclId: the F1 defect for the `local` case. `distinct` has only a pair differing in `module`. Add `{ k: "opaque", origin: { k: "local", module: "a.ts", name: "D" } }` to `distinct`, re-run P9 and record its killing test.
- Not run: the full `pnpm check` (this review does not approve, §9 step 5).

### 2026-12-01T08:25Z · wf18-impl-T-P6-28 · in-progress → review
- Did: F3 fixed, test-only (`packages/front/test/instance-id-schema.test.ts`, +1 entry in `distinct`, now 43 adversarial types). `mono.ts` unchanged.
  - [x] F3: `{ k: "opaque", origin: { k: "local", module: "a.ts", name: "D" } }` added next to `{k:"local",module:"a.ts",name:"C"}` (differs only in `name`).
- Mutations (mutation → killing test; run against the 5 front test files instance-id-schema, mono, hardening, mono-defaults, valita-instance-id):
  - P9 `originAtoms` `local` case drops `origin.name` (`[origin.k, origin.module]`) → instance-id-schema "distinct type arguments get distinct keys" (1 failed, 41 passed). `mono.ts` restored byte for byte (`cmp` → equal).
- Acceptance: `npx vitest run packages/front/test/instance-id-schema.test.ts` → exit 0, 5 passed. `pnpm check`: deferred to §9 step 5 (no §7 exception; this round's diff is one test file).
- Pre-review gate: `npx vitest run packages/front` → exit 0 (99 files, 7208 tests; load 8.35). The check-steps are not re-run: the diff changes no refusal code, extraction outcome, TSIR or translator input (test file only); the earlier runs stand. `packages/cli` is untouched by this round.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0.
- Open: unchanged ((a) extract.ts catch-all, (b) global id uniqueness), not filed.

### 2026-12-01T09:05Z · wf18-rev-T-P6-28 · review → in-progress (changes requested, round 3)
- Reviewed the head `ad0f1955` (based on main `90c61118`; main is now `5f24b53a`. The new commits touch `packages/front/src/types.ts` and `vitest.config.ts` (T-P2-52), so the approving round must re-run the whole front suite and 71-census-freshness after the rebase).
- Step 1: this round's diff is one entry in `distinct` (`packages/front/test/instance-id-schema.test.ts`) plus this file. `mono.ts` is unchanged, the diff to either tracker is empty, and every path is in `touches`. No deviation claimed.
- Step 2, re-run: `npx vitest run` instance-id-schema, valita-instance-id, mono, hardening, mono-defaults, `tests/vitest-projects.test.ts`, `packages/cli/test/extract-crash-freedom.test.ts` → 7 files, 57 passed.
- Step 3, mutations of `packages/front/src/mono.ts`, run against the 5 front test files (`mono.ts` restored and `cmp`-equal after each):
  - F3 re-checked: P9 (`local` drops `origin.name`) is killed by "distinct type arguments get distinct keys" (1 failed, 41 passed).
  - Also killed: P20 (`keyAtom` does not escape `%`) and P32 (`fn` rest marker `r` dropped).
  - **Survived: P18, P25, P31, P33, P34.** Each is a real collision: a scratch test (deleted afterwards) showed that each pair below has distinct keys on the branch and the same key under its mutation.
- Step 4: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0.
- Findings: the implementation is correct; the injectivity test does not pin the separators and escapes it relies on. Add the left-hand type of each pair to `distinct` (its partner is already there):
  - [ ] **F4 (P18).** Mutation: drop the `;` before `throws` in the `fn` case. Pair: `{ k: "fn", params: [], result: str, throws: num }` vs `{ k: "fn", params: [num], result: str, throws: null }`, both `fn(num);str`.
  - [ ] **F5 (P25).** Mutation: `)` not escaped by `keyAtom` (`/[%#(,;]/g`). Pair: `tuple[tuple[ref "t:a.ts#X)", ref "t:a.ts#Y"]]` vs `tuple[tuple[ref "t:a.ts#X"], ref "t:a.ts#Y)"]` (both `readonly: false`; add both, neither is in `distinct`). Both give `tup(tup(ref(t:a.ts%23X)),ref(t:a.ts%23Y)))`. This corrects round 1's judgement: `(` and `,` alone are equivalent, but `)` is not.
  - [ ] **F6 (P31).** Mutation: drop the `;` between a `lib` model and its args. Pair: `{ k: "lib", model: "pkg:effect/Effect#Effectnum", args: [] }` vs the existing `{ model: "pkg:effect/Effect#Effect", args: [num] }`.
  - [ ] **F7 (P33, P34).** Mutation: `originAtoms` joins with `""` instead of `";"`. Pairs: `local` `{ module: "a.t", name: "sC" }` vs the existing `{ module: "a.ts", name: "C" }` (`opaque(locala.tsC)`); `package` `{ pkg: "p", module: "mE", export: "" }` vs the existing `{ pkg: "p", module: "m", export: "E" }` (`opaque(packagepmE)`).
  - To avoid another round: before returning to review, run every separator and escape mutation of `encodeTypeInstance` / `originAtoms` / `keyAtom`, one character at a time: each join string set to `""`, each `;` prefix dropped, and each escaped character removed from the regex on its own. Record each one as killed or as equivalent with a reason.
- Not run: the full `pnpm check` (this review does not approve, §9 step 5).

### 2026-12-01T07:20Z · wf18-impl-T-P6-28 · in-progress → review
- Did: F4–F7 fixed, test-only (`packages/front/test/instance-id-schema.test.ts`, +6 entries in `distinct`, now 49 adversarial types). `mono.ts` unchanged. Rebased onto main `8c9c7d58` (via `57637f4d`; no conflict). Acted by the wf24-impl-T-P6-28 workflow agent as the existing owner (no re-claim).
  - [x] F4 (P18): `{ k: "fn", params: [], result: str, throws: num }`.
  - [x] F5 (P25): `tuple[tuple[ref "t:a.ts#X)", ref "t:a.ts#Y"]]` and `tuple[tuple[ref "t:a.ts#X"], ref "t:a.ts#Y)"]` (both `readonly: false`).
  - [x] F6 (P31): `{ k: "lib", model: "pkg:effect/Effect#Effectnum", args: [] }`.
  - [x] F7 (P33, P34): local origin `{ module: "a.t", name: "sC" }` and package origin `{ pkg: "p", module: "mE", export: "" }`.
- Mutations: the full separator and escape class of `encodeTypeInstance` / `originAtoms` / `keyAtom`, one at a time, each run against instance-id-schema, mono, hardening, mono-defaults, valita-instance-id (42 tests); `mono.ts` restored and `cmp`-equal after the run.
  - Killed by instance-id-schema "distinct type arguments get distinct keys" (1 failed, 41 passed): J1 `local` origin join `""` (F7), J2 `package` origin join `""` (F7), S3 `;` before `fn` throws dropped (F4), S5 `;` before `lib` args dropped (F6), E1 `%` not escaped, E4 `)` not escaped (F5), E6 `;` not escaped.
  - Killed by instance-id-schema "… deterministic and unchanged for the primitive keys the corpus uses" (golden keys `fn(num);str`, `rotup(num,str)`): J4 tuple elems join `""`, S4 `;` before the `fn` result dropped.
  - Killed by "no key carries a `#`" plus 7 decode tests (8 failed): E2 `#` not escaped.
  - Equivalent (no collision exists; reason): J3 `lib` origin join `""` (the constant atom `lib` then exactly one escaped atom; `lib…` cannot equal `local;…`/`package;…`, which differ at the 2nd/1st character). J5 `fn` params join `""`, J6 `lib` args join `""` (every term encoding is self-delimiting: a keyword, then a paren group whose atoms escape `(` `)` `;`, a `fn` ending with its own result term, so the term set is prefix-free and a concatenation of terms decodes uniquely; J4 is injective for the same reason but is killed by the golden key). S1 `option` `,` dropped (a self-delimiting term followed by one of the fixed words `undef`/`null`/`both`). S2 `map` `,` dropped (two self-delimiting terms). E3 `(` not escaped and E5 `,` not escaped (an atom always ends at the first unescaped `)` or `;`, both still escaped; `(` and `,` inside an atom never end it).
  - Cross-check of the equivalents (scratch, not committed): a Python port of the encoder with each mutant, over 300k–400k random types of depth ≤ 3 built from adversarial atoms (`a,b`, `a)b`, `;num`, `%3B`, `%29`, …), 3 seeds: no collision for J3, J4, J5, J6, S1, S2, S4, E3, E5; it finds collisions for J1, J2, S3, S5, E1, E6 (E4 needs the nested-tuple shape of F5).
- Acceptance (step 2, after the rebase): `npx vitest run` instance-id-schema, valita-instance-id, mono, hardening, mono-defaults, `tests/vitest-projects.test.ts`, `packages/cli/test/extract-crash-freedom.test.ts` → 7 files, 57 passed. `pnpm check`: deferred to §9 step 5.
- Pre-review gate: `npx vitest run packages/front` → exit 0 (99 files, 7208 tests; on main `57637f4d`, which carries T-P2-52's `types.ts`/`vitest.config.ts`; `8c9c7d58` adds no front source). Check-steps, one at a time: 71-census-freshness → 0 (qadi.json fresh, 47/986); 65-mutation (new on main, consistency mode) → 0. `packages/cli` untouched by this round.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0. Load before the front suite: waited from 41.65 to 20.45 (§14 guard).
- Open: unchanged ((a) extract.ts catch-all, (b) global id uniqueness), not filed.

### 2026-12-01T07:57Z · wf24-rev-T-P6-28 · review (approved (train))
- Reviewed head `a6527d63` (base main `8c9c7d58`). Main moved to `412b1abb` (one plan commit: the T-P2-63 claim, plan files only), so the branch was rebased onto `412b1abb`, with no conflicts. The new head is `61f0c87b`, plus this entry.
- Step 1: this round's diff adds 6 entries to `distinct` in `packages/front/test/instance-id-schema.test.ts` (49 types) and this file. `mono.ts` is unchanged since round 1. The whole diff against main is inside `touches`: 16 paths, and the `vitest.config.ts` hunk only adds the one `SPAWNING_TESTS` entry. The diff to either tracker is empty. No catch-all was added (Pitfalls). Deviations accepted:
  - (1) The rebase over `57637f4d..8c9c7d58` without a front re-run: that range touches no `packages/front/**`. In any case I re-ran the whole front suite on the final base (below).
  - (2) The out-of-order handoff time: the earlier entries carry clock-skewed stamps. That is cosmetic, and the log stays append-only.
  - The check-plan warning that T-P6-27 also touches `fixtures/README.md` is about an append-only file (§8), so it is not an ordering issue.
- Step 2, every acceptance re-run from the branch:
  - T-P0-65 probe: `ts-lean extract -p packages/front/test/fixtures/instance-id-schema/tsconfig.json --out` → exit 0 (10 decls, 8 extracted, 0 refused). `ts-lean translate --tsir … --namespace RvP628` → exit 0 (12 translated). `lean -o` of External, Shapes, Input and Input/Oracle → all exit 0, including `«idg__lit("a%23b")»` and `«idg__ref(t:input.ts%23Rule)»`.
  - 3-line Box repro → exit 0, empty stderr, id `v:src/index.ts#id__ref(t:src/index.ts%23Box)`.
  - Pinned valita (`.tmp/p6dec/replace/valita`) → exit 1, empty stderr, 141 decls: 18 extracted, 117 refused. This matches the pool line.
  - `npx vitest run` instance-id-schema, valita-instance-id, mono, hardening, mono-defaults, `tests/vitest-projects.test.ts` and `packages/cli/test/extract-crash-freedom.test.ts` → 7 files, 57 passed.
- Step 3, independent probes (not the implementer's list). Each mutation of `packages/front/src/mono.ts` was run against the 5 front test files, and `mono.ts` was `cmp`-equal after each:
  - R1: `keyAtom` regex without the `g` flag (only the first delimiter escaped) → killed by "no key carries a `#`" and "distinct keys".
  - R2: `lit` strings not JSON-quoted → killed by the instance-id test, "distinct keys" and 2 mono-defaults tests.
  - R3: `lib` args kept only when there is more than 1 → killed by "distinct keys".
  - R4: the escape keeps the raw character after `%` → killed (8+ tests across all 5 files).
  - R5: the `option` `none` is dropped → killed by "distinct keys".
  - R6: `fn` `throws` dropped when `params` is empty (the F4 shape) → killed by "distinct keys".
  - R7: the `local` origin drops `module` → killed by "distinct keys".
  - Revert probe: with main's `mono.ts`, 7 of 14 tests fail across valita-instance-id, instance-id-schema and extract-crash-freedom (the valita and instance-id-schema projects). The new tests therefore catch the original defect.
  - Survivors: none.
  - The implementer's equivalence claims (J3, J5, J6, S1, S2, E3, E5) hold by hand: the term encodings form a prefix-free set (keyword-initial, every atom ends at an escaped `)` or `;`), so concatenation decodes uniquely.
- Step 4, cheap gates: `pnpm typecheck:packages` → 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 0 (581 valid; warnings only).
- Step 5, pre-merge gate on the rebased tree (`412b1abb` + branch). R4: no D-11 regenerated artifact is in `touches`, so there is nothing to regenerate. `qadi.json` is gated by 71-census-freshness, which passes.
  - `npx vitest run packages/front` → exit 0 (99 files, 7208 tests).
  - `npx vitest run packages/cli tests/vitest-projects.test.ts` → exit 0 (28 files, 851 tests).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness → 0, 71-tsir-determinism → 0, 72-tsir-goldens → 0, 73-assumptions → 0, 74-corpus-lean → 0, 65-mutation → 0.
  - Load was 23.4 at the start of the gate and 30.6 at the end. I waited about 25 min for the §14 guard. No flakes.
- Full gate: not run here. That is the merge train's job (§9.1). The acceptance line "`pnpm check` exits 0" stays unticked until the train's `full gate: train <id>` line. This is not a solo exception: there is no §7 (a)/(b) diff, it is not an exit task, and its priority is normal.
- Open (for the orchestrator, carried over and not filed): (a) the `extract.ts` catch-all reports any internal error as a project refusal, exit 2; (b) an instance id is not checked for uniqueness against a user declaration literally named `g__<key>`.
- Verdict: approved (train)
train: ready

### 2026-12-01T08:45Z · wf24-train-1 · review (merge train §9.1)
- Boarded train wf24-train-1 at branch head `4febe372` (handoff ends `train: ready`). Stacked onto `main` `58aa7626` by cherry-pick, clean.
- `main` moved during the gate to `bc0adfaa` (T-TRK-40 landed: check-step 88, the generality census joins the D-11 regenerated class under D-14). Re-stacked onto `bc0adfaa`, clean (the `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only).
- R4 (D-14 §3) on the top of the stack: `node scripts/tsl-census.mjs --corpus generality` changes one line of `.reports/tsl/census/generality/census.json`: the tempo example decl id `v:src/parts.ts#guessPattern__ref(t:src/parts.ts#Enum…)` now spells `%23` inside the instance key, the same `#`-free key change this task makes (and the same as its `qadi.json` line). Counts unchanged (TSL-C3 39/949). Committed as `T-P6-28: regenerate generality census after rebase`; `.reports/tsl/census/generality/**` added to `touches` (R1, §6.3 amendment by the train: the artifact became gated after this task was reviewed).
- Full gate: `pnpm check` on the stack top over `main` `58aa7626` (stack head `c02d544b`), detached, started at load 20.98 → exit 0, run-check: all steps passed; vitest 3 failed | 12426 passed (12429), the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline; no other failure, no flake. baseline-only: yes.
- `main` moved (§9.1 step 6, §9 step 3 rule): the new commits (`58aa7626..bc0adfaa`) touch `scripts/**`, `tests/**`, `spec/**`, `.plan/**`, `.tasks/**`, the generality census and the `SPAWNING_TESTS` list, and no package this task touches (`packages/front`, `packages/cli`), so the full gate is not re-run. Re-ran on the re-stacked tree (`bc0adfaa` + branch + census regeneration): `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 88-census-generality-fresh → 0, 71-census-freshness → 0, 10-plan-lint → 0; `node scripts/tsl-census.mjs --corpus generality --check` → 0; `node scripts/check-plan.mjs` → 0; `npx vitest run tests/vitest-projects.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts packages/cli/test/extract-crash-freedom.test.ts` → 4 files, 208 passed; `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok.
- full gate: train wf24-train-1, pnpm check exit 0 (baseline-only: the 3 known evaluate-decision.differential failures)
- Status: done.
