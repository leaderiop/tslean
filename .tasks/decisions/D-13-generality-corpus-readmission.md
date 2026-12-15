---
id: D-13
title: "H-14: by which fixed, result-blind rule is the generality corpus re-admitted after the two T-P6-01 deviations (luxon is JavaScript, compare-versions is 245 lines)?"
status: decided
decided_by: human owner (H-14 approved 2026-12-01; the rule was drafted by the P6 judge panel and recorded by wf17-plan-H14)
date: 2026-12-01
epics: []
adrs: [ADR-EL-006]
reopens: ["T-P6-01 selection (luxon@4262a38, compare-versions@497a7e0; the owner veto left open at T-P6-01's handoff)", "H-4 resolution row (2026-09-26): T-P6-01 proposes 3 pinned libraries"]
human_gate: H-14
---

# D-13 — Generality corpus re-admission rule (H-14)

> **Committed before any further ts-lean measurement** of a candidate library (H-14, plan change 8). The selection it produces is **expected**, not final: the vendoring task [T-P6-01b](../../.plan/phases/P6-generality/tasks/T-P6-01b-generality-readmission.md) confirms it by applying this rule mechanically, and records the result in its handoff. If the rule picks a different library than expected, the rule wins and the plan follows (§10 of PROTOCOL if a task must change).

## Question

T-P6-01 admitted three libraries for H-4's three kinds. It recorded two deviations itself and left them to an owner veto (T-P6-01 handoff, "Open: owner review of the three concrete picks"):

1. **compare-versions@497a7e0** has 245 non-test source lines, under H-4's 2–10 kLOC window.
2. **luxon@4262a38** is JavaScript. Its gate config sets `allowJs` without `checkJs`, so the checker never type-checked what the census counts (T-P6-04 Why; 713 errors with `checkJs: true`, 365 of them TS7006).

H-14 (owner, 2026-12-01) corrects both deviations, keeps zod, and needs a rule for the replacements that cannot be tuned to ts-lean results, because the candidates were measured before this rule was written down (selection-bias risk, see Open risks).

## Constraints

Only criteria that predate the measurement are used:

- **H-4** (DECISIONS-NEEDED, resolved 2026-09-26): "3 non-Effect OSS TS libraries, pinned at a commit"; "Pure-logic, MIT/Apache, 2–10 kLOC, no DOM/IO"; kinds "a semver implementation, a date-arithmetic core, a validation/parsing library".
- **`.research/09-kpis.md:38`**: TSL-C3 is measured over 3 non-Effect OSS TS libraries, chosen at P0 and frozen.
- **ADR-EL-006 as amended by H-14** ("Types are an input", clauses (a) to (e); the text is carried by T-P6-25): every strict-family flag on; `allowJs` without `checkJs` refused; `.d.ts` never types an implementation body; `any` never verified; `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` handled per construct (clause (e)).
- No "any-free core" criterion (rejected by H-14 as post hoc and verifier-shaped).

## Decision

### 1. Admission criteria (all must hold)

| # | Criterion | Source |
|---|---|---|
| C1 | Open-source TypeScript library, not Effect-based, of one of H-4's three kinds | H-4 |
| C2 | Licence MIT or Apache-2.0 | H-4 |
| C3 | 2,000 ≤ non-test source lines ≤ 10,000, counted by the method in §2 | H-4 |
| C4 | Pure logic: no DOM, no I/O (file system, network, process). ES built-ins (including `Date` and `Intl`) are allowed | H-4 |
| C5 | Its non-test sources import only relative modules and ES built-ins (no third-party package, no `@types` package) | H-4 "pure", ADR-EL-006 (c) |
| C6 | `tsc --noEmit` exits 0 under the gate config fixed by §3, **with no source edit and no provenance patch** | ADR-EL-006 as amended |
| C7 | It has an upstream test suite (the source of the pre-registered properties, §6) | T-P6-01 Instructions 1 |

### 2. Line-count method (fixed)

Physical lines (`wc -l`, comments and blank lines included) of every `*.ts` file under the library's source root, excluding `*.d.ts`, `*_test.ts`, `*.test.ts`, `*.spec.ts`, and any path under a `test/`, `tests/`, `__tests__/`, `testdata/` or `bench*` directory:

```sh
find <src-root> -type f -name '*.ts' ! -name '*.d.ts' ! -name '*_test.ts' ! -name '*.test.ts' ! -name '*.spec.ts' \
  ! -path '*/test/*' ! -path '*/tests/*' ! -path '*/__tests__/*' ! -path '*/testdata/*' ! -path '*/bench*' -print0 \
  | xargs -0 cat | wc -l
```

This is the method T-P6-01 already used (`wc -l fixtures/generality/compare-versions@497a7e0/src/*.ts` → 245), so it predates the measurement. The source root is the package's own directory in the upstream repository (`semver/` for `denoland/std`, `src/` otherwise).

### 3. Gate config (blind; depends only on `tsc`)

Every candidate is measured under a `tsconfig.ts-lean.json` with `strict: true` and every strict-family flag on (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `useUnknownInCatchVariables`, `alwaysStrict`; `strict: true` sets them all, and none may be overridden off), `noEmit: true`, `types: []`, `target: esnext`, and the module settings the upstream package builds with (`nodenext`, or `bundler` when the sources import extensionless paths; `allowImportingTsExtensions` when they import `.ts` paths).

Then:

- **`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are both on exactly when `tsc --noEmit` exits 0 with both on**, and both off otherwise. They are switched together, never one at a time.
- The library is admitted only if `tsc --noEmit` exits 0 under the resulting config (C6).

The rule reads nothing ts-lean produces. With a flag off, clause (e) of the amended ADR-EL-006 refuses (or lowers from the model) every site whose translation would rest on a type that flag weakens; no `a:compilerOption` assumption exists after T-P6-27.

### 4. Tie-break (blind)

When two or more candidates of the same kind meet C1 to C7, the one with the most npm weekly downloads on the decision date (2026-12-01) wins, as published by the npm registry (for `@std/*` packages, the JSR or npm mirror figure, whichever the package's README names as primary). The vendoring task records the figures it used. No ts-lean result is ever a tie-break.

### 5. Candidate log (measured 2026-12-01, before this rule; full list, failures included)

Line counts by §2. `tsc` = `node_modules/.bin/tsc` (7.0.2) under the §3 config: "strict" is the strict family alone, "+2 flags" adds `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Exact configs and outputs: `.tmp/p6dec/h14/<name>/{gate,flags}.json` (extending `.tmp/p6dec/replace/<name>/tsconfig.ts-lean.json`), scratch evidence, gitignored.

| Candidate (pin) | Kind | Licence | Lines | tsc strict | tsc +2 flags | Resulting gate config | Verdict |
|---|---|---|---|---|---|---|---|
| **@std/semver** (`denoland/std@f834d0223364361169314833e3c7a8f62ce11d58`, `semver/` subtree, 1.0.8) | semver | MIT | 2,231 | 0 | 0 | strict + both flags on; `nodenext`, `allowImportingTsExtensions` | **admitted (expected)**; only compliant semver candidate |
| compare-versions (`omichelsen/compare-versions@497a7e0`) | semver | MIT | 245 | 0 | 7 (4 TS18048, 3 TS2345) | strict, flags off | fails C3 → **controls** |
| npm/semver (node-semver) | semver | ISC | ~3.4k | — | — | — | fails C2 (ISC) and C1 (JavaScript) |
| **@formkit/tempo** (`formkit/tempo@e80e7f2d65cf429a086ee8fe9c1adb07b81c9917`, 1.6.0) | date | MIT | 3,424 | 0 | 24 (15 TS2345, 5 TS18048, 2 TS2532, 2 TS2322) | strict, flags off; `bundler` | **admitted (expected)**; only compliant date candidate |
| luxon (`moment/luxon@4262a38`) | date | MIT | 8,374 (`.js`) | 713 with `checkJs` (365 TS7006) | — | — | fails C1 (JavaScript) and C6 → **controls** |
| ts-luxon (`tonysamperi/ts-luxon@0f555393`) | date | MIT | 9,715 | 123 (56 TS2322, 28 TS18048, 13 TS2532, 11 TS2345) | 240 | — | fails C6 (upstream builds with `strictNullChecks: false`) |
| @internationalized/date (`adobe/react-spectrum@41437456`, 3.12.4) | date | Apache-2.0 | 4,376 | 6 (6 TS7053) under the logged config; 4 and 8 were reported under other `lib` settings | 72 | — | fails C6 |
| temporal-polyfill (`fullcalendar/temporal-polyfill@94555d70`) | date | MIT | 11,796 (internal) | not measured | not measured | — | fails C3 (over 10 kLOC) |
| @std/datetime (`denoland/std@f834d02`, `datetime/`) | date | MIT | 1,412 | 0 | 0 | — | fails C3 (under 2 kLOC) |
| **zod** (`colinhacks/zod@ca42965`, 3.23.8) | validation | MIT | 6,338 | 0 | 87 (60 TS2379, 15 TS2375, 9 TS2538, 2 TS18048, 1 TS2322) | strict, flags off; `nodenext` (its current `tsconfig.ts-lean.json`) | **stays** (meets C1 to C7; not re-selected, so no tie-break) |
| valita (`badrap/valita@87b62bb6`, 0.5.6) | validation | MIT | 2,451 | 0 | 24 | strict, flags off | compliant; not needed (zod stays). Its `ts-lean extract` crashed (uncaught `SchemaError`): T-P6-28 |
| superstruct (`ianstormtaylor/superstruct@e414c8af`) | validation | MIT | 1,803 | 9 (7 TS7053, 2 TS2365) | 20 | — | fails C3 and C6 |
| jsonc-parser (`microsoft/node-jsonc-parser@de0d2fd7`) | parsing | MIT | 2,156 | 0 | 49 | strict, flags off | compliant; not needed (zod stays) |

Notes:

- C4/C5: the `@std/semver` sources import only `./*.ts` modules (the `@std/assert` and `@std/semver` imports are in `*_test.ts` files and JSDoc examples); `@formkit/tempo`'s non-test sources import only relative modules (its `vitest` imports are in `src/__tests__/*.spec.ts`) and use `Date` and `Intl`, ES built-ins. The vendoring task re-checks both.
- `@std/semver` is 231 lines over the floor by §2's physical-line count. §2 is fixed; a different count method would be a new decision, never a re-count in the vendoring task.
- Every count was measured in scratch clones under `.tmp/p6dec/replace/` (panel evidence, gitignored). The vendoring task re-measures on its own fetched trees, and its numbers are the record.

### 6. Pre-registered cores and candidate properties (from upstream tests)

Registered before any census run of the admitted libraries. T-P6-03a/b/c prove at least 3 of these (or other properties taken from the same upstream tests, with the test named) and may not replace them by properties chosen after seeing extraction results.

**@std/semver (T-P6-03a).** Core: `compare` (`compare.ts`) with `compareNumber`, `checkIdentifier`, `compareIdentifier` (`_shared.ts`), and `equals`, `greaterThan`, `lessThan`.

1. Reflexivity: `compare(v, v) = 0` (`compare_test.ts` table; `equals_test.ts`).
2. Antisymmetry: `compare(a, b) = -compare(b, a)` (`compare_test.ts` table, both directions).
3. Build metadata is ignored: `compare(a, b) = 0` when `a` and `b` differ only in `build` ("compare() ignores build metadata").
4. A pre-release sorts below its release: `compare({…v, prerelease: [p, …]}, {…v, prerelease: []}) = -1` ("compare() handles prerelease", `checkIdentifier`).
5. `greaterThan(a, b) ↔ compare(a, b) = 1`, `lessThan(a, b) ↔ compare(a, b) = -1` (`greater_than_test.ts`, `less_than_test.ts`).

**@formkit/tempo (T-P6-03b).** Core: `monthDays`, `yearDays`, `sameDay`, `addDay`, `diffDays`, `dayOfYear` (with `date`). Realm assumptions (host time zone, `Intl`) stay explicit in every claim (T-P6-32).

1. `monthDays` of February is 29 in a leap year and 28 otherwise ("gets the correct number of Feb days on leap years / non leap years", `monthDays.spec.ts`).
2. `yearDays(d)` is 366 iff the year is a leap year ("can find the number of days in a year", `yearDays.spec.ts`).
3. `sameDay(d, d)` holds, and `sameDay(d, addDay(d, 1))` does not ("can determine two dates are the exact same", "evaluates false for two adjacent days", `sameDay.spec.ts`).
4. `diffDays(addDay(d, n), d) = n` for whole `n` away from a DST change ("difference is 3 days", `diffDays.spec.ts`; `addDay.spec.ts`).

> **Note (2026-12-15, [D-17](D-17-date-realm-assumptions.md); appended, the text above is unchanged).** "Away from a DST change" is formalised as "the target wall-clock time is not in a gap of the Zone" (an instant-level hypothesis, never a zone-restricting one). The realm assumptions these properties rest on are `a:realm.7` (Date objects) and `a:realm.8` (time zone, a parametric lawful `Zone`). The clock (`new Date()` / `Date.now()`, reached through `date()` on falsy input) is governed by H-18.

**zod (T-P6-03c).** Core: `ZodType.safeParse` → `_parse` of `ZodString`, `ZodNumber`, `ZodBoolean`, `ZodLiteral` (`src/types.ts`), with `parseUtil`'s `OK`/`INVALID`.

1. `z.string().safeParse(x).success ↔ typeof x === "string"`, and on success `data = x` (`primitive.test.ts`, `string.test.ts`).
2. `z.number().safeParse(NaN).success = false` ("parse NaN", `number.test.ts`; `nan.test.ts`).
3. `z.literal(c).safeParse(x).success ↔ x === c` for a primitive `c` ("literal string correct / incorrect", `primitive.test.ts`).
4. `z.boolean().safeParse(x).success ↔ typeof x === "boolean"` (`primitive.test.ts`).

> **Note (2026-12-15, [D-18](D-18-zod-row3-waiver.md); appended, the text above is unchanged).** The zod core above was measured after T-P6-29 and does not extract: every `_parse` reads written `any` (`ParseInput.data`, `getParsedType(data: any)`), refused by ADR-EL-006 clause (d) ([report](../../.plan/reports/P6-generality-c.md)). H-19 was resolved as option (b), amended: KPI-GATES P6 row 3 is waived for zod@ca42965 only, at the P6 exit, and the waiver lapses if any core declaration above extracts at the exit commit. This section stays as registered: no substitute property is chosen after seeing extraction results, and the extracted `OK__*` instances and regex-source constants are never demo properties. zod stays scored, every refusal counted. Any future attempt at properties 1 and 4 states its hypotheses openly: as written they are false in real JS for an object input whose `then` is a throwing getter or a Proxy (`getParsedType` reads `data.then`), and the failure path calls user and global error maps; the hypotheses needed are a plain-data input and error maps that do not throw.

### 7. Controls

luxon@4262a38 and compare-versions@497a7e0 stay vendored, in a non-scored `controls` group of the census (T-P6-29). The hard expectation for the group is **0 declarations extracted from unchecked input**. Their last scored rows (TSL-C3 3.08 % for the corpus at `11abcc5b`) are frozen in `.reports/tsl/census/generality/retired.md`.

## Rationale

- Every criterion is quoted from text written before the measurement (H-4, `.research/09`, ADR-EL-006). The one new element, the two-flag switch, depends only on `tsc` and is the same for every candidate.
- The rule corrects exactly the two deviations T-P6-01 flagged for veto and keeps zod, which meets every approved criterion despite scoring badly. Dropping zod as well would be result-driven.
- Refusing whole libraries when the two flags fail (clause (e) branch i) was rejected by H-14: it would reject zod and tempo over a small set of sites that clause (e) refuses one by one.

## Consequences for the plan

- T-P6-01b vendors what this rule selects, records each library's exact gate config and the tie-break figures if one was needed, and keeps zod's source unchanged.
- T-P6-03a is retargeted to @std/semver and T-P6-03b to @formkit/tempo, each using §6. T-P6-03c (zod) uses §6 too.
- T-P6-29 moves luxon and compare-versions into `controls`, freezes their rows in `retired.md`, and adds a per-library type-input line.
- No ts-lean measurement of a candidate is scored before T-P6-26 (per-flag gate) and T-P6-27 (clause (e)) are done: the census task depends on both.

## Verification

- T-P6-01b's handoff reproduces the §5 table for the admitted libraries from its own fetched trees (line count, licence, imports, `tsc` exit under both settings) and states the resulting gate config.
- T-P6-29's census shows the `controls` group with 0 declarations extracted from unchecked input.

## Open risks

- **Selection bias.** The candidates were measured before this rule was written. Mitigations: criteria only from pre-measurement text, a gate-config rule that depends only on `tsc`, a blind tie-break, the full candidate log above, `retired.md` and the controls. That tempo, the worst-scoring date candidate on ts-lean, passes the rule is evidence, not proof.
- **@std/semver near the floor** (2,231 lines, heavy JSDoc). §2 is fixed; if the vendored tree counts under 2,000 by §2, the rule picks the next compliant semver candidate (none in this log), and the owner decides any widening of the window.
- **tempo depends on `Date` and `Intl`** (host time zone, ICU): the date kind may measure host-object modelling more than arithmetic. Realm assumptions stay explicit; no facade is added to raise TSL-C3 (T-P6-32).
- **@internationalized/date counts differ** with `lib` settings (4, 6, 8). It fails C6 under each of them; the logged config is the record.
