---
id: T-P6-819
title: "effect 4.2.3 is pinned as a release that was compared with our rows"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2027-01-01T11:28Z
size: S
priority: normal
depends_on: [T-P6-805]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-release.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/effect-release.test.ts"
  - "packages/cli/test/effect-release-report.test.ts"
  - "scripts/effect-releases.mjs"
  - "tests/effect-releases.test.ts"
  - "spec/changes/CCR-EL-836.md"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/011-effect-adapter.md"
  - "packages/front/test/module-state-package.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-836
---

# T-P6-819 — effect 4.2.3 is compared with our rows, then pinned

> **Filed 2027-01-01 under PROTOCOL §16** by obj-O9, on the order of the coordinator: a slice of its own after T-P6-805.

## Goal

A report on a project with `effect` 4.2.3 says that its copy was compared with our rows. `Record.keys` and `Record.size` are read functions there too.

## Why

The package was compared with 4.0.0-rc.117 and 4.1.2 before this task was filed (sha512 of the archive checked against npm). What was found is the work of this task to write down:

- 235 programs of ports, layers and the classes of `Data`, and 9,000 random effects: no difference.
- Three differences in schemas. All three are handled by T-P6-805: two literals of a key that name one property, an inherited member of `Object.prototype`, `NumberFromString` of -0.
- The fixtures that use effect, extracted with each release: the same 2,500 outcomes, but for the two rows of `Record.keys` and `Record.size`, whose file nobody had read for 4.2.3.

## Instructions

1. Write the release into `COMPARED_RELEASES`, and the hashes of `Record.js` and of the index into the lists of read files. Read both functions first.
2. Compare the copy with the archive of npm, as for 4.1.2.
3. Extract the fixtures again with 4.2.3: no outcome differs from 4.1.2.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/effect-release.test.ts` → exit 0, with 4.2.3 as a compared release
- [x] The handoff names the files that changed and were read, and what each difference does
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T11:50Z · obj-O9 · claimed → review
- Did: 4.2.3 is a compared release (`COMPARED_RELEASES`, 17 folders, 282 files), and `Record.keys` and `Record.size` are read functions of its `dist/Record.js`. Spec 001 and 011 (CCR-EL-836). `scripts/effect-releases.mjs` knows the two differences of random schemas by their cause.
- Acceptance:
  - `npx vitest run packages/front/test/effect-release.test.ts tests/effect-releases.test.ts packages/cli/test/effect-release-report.test.ts` → exit 0, 29 tests, 4.2.3 among the compared releases
  - type check of packages and of tests → exit 0
  - `node scripts/effect-releases.mjs <rc.117> <4.2.3> 3000 <seed>`, seeds 1, 2, 3 → exit 0, nothing that is not known; the same between 4.1.2 and 4.2.3
- The copy: the archive of npm has the sha512 that npm names, and the copy here is its content (`diff -r`). The real copy, through the front end, "was compared with our rows on 2027-01-01".

#### The differences from 4.0.0-rc.117, one by one

These 4.1.2 has too (T-P6-805):

| Difference in 4.2.3 | What we do |
|---|---|
| a length, size or number of properties has to be finite: `isMinLength(NaN)` throws | §6 needs a finite number that is known |
| an optional value under an index signature throws | `Record` needs a value that is not optional |
| one literal twice in a key, and an enum as a key, are taken; rc.117 throws | `Record` needs literals that differ, and no enum |
| `snakeToCamel("a_")` gives a text; rc.117 throws | the text has to be known, with a letter after each underscore |
| `capitalize` and `uncapitalize` change a first letter of two code units | the text has to be known, and of Latin letters |
| an Effect from outside that ends with a failure and a defect at once keeps the defect | the assumption on an Effect from outside |
| `Effect.ensuring` makes the failure a defect when the finalizer throws | no row; the same assumption |
| some functions of `Schema` have another name | the type check refuses the one that is not there |

These are new against 4.1.2. In 9,000 random schemas no other was found:

| Difference in 4.2.3 | What we do |
|---|---|
| two literals of a key that name one property, as `1` and `"1"`, throw | refused TSL-E401 for every release (T-P6-805) |
| a field that an object lacks is no longer taken from its prototype | not accepted: ten names, `constructor`, `toString`, `__proto__` and others, as a needed and as an optional field, are refused TSL-E213 or TSL-E310, with rc.117 and with 4.2.3 |
| `-0` is encoded with `NumberFromString` to `"-0"`, before to `"0"` | no such encoding is accepted |

- How the script knows the last two: the word, `constructor` or `NumberFromString`, has to stand in the schema. For the first it takes the inherited `constructor` out of the values and runs both releases again; for the second it reads the text `"-0"` as `"0"` in the answers. Only when the releases then say the same is the difference known. The reviewer found that the first form (e0ebb3e8f) called every difference that needs a `-0` known, whatever the schema: repaired, with his case (a `Number` that refuses `-0`) as a part of the row. What it still cannot do: tell a second difference apart that is there only for an inherited `constructor`, in a schema with such a field.

#### What was compared

- **Rows:** 9,000 random effects against the model, no difference. Programs of ports, layers and the classes of `Data`: 235 of 235 the same on the three releases.
- **Fixtures:** 238 files that use effect and that both later releases can load, extracted with 4.1.2 and with 4.2.3: 2,500 outcomes, none different. The programs are the same but for the version and the SHA-256 of `dist/Record.js`, which a note names. Before the pin the two constants that use `Record.keys` and `Record.size` differed.
- **Files:** 116 of the files that `dist/index.js` and `HttpApiSchema` reach differ from 4.1.2. I read the changes of `Context`, `Layer`, `Function`, `internal/core`, and of `internal/effect` where a row is. `Record.js`: `filter` and `findFirst` changed, `keys` and `size` did not. The rest of the 116 files I did not read; for the schemas the evidence is the random comparison and the calls with hard arguments.
- **Not compared:** what two fibers do at once, and the modules that no row reaches.

- Tree: code of e0ebb3e8f, on main 80e242576
- Baseline-only: no
- Probes: the five changed releases in the row of the test; no mutants
- Regenerated artifacts: none. No recording of this repository uses 4.2.3.
- Not run: the whole suites, `record-tsir --check` and `pnpm check`; they come from the gate.
- Flakes: none
- Evidence: e0ebb3e8f
- Deviations: no test runs on a copy of 4.2.3, because this repository does not install one. What the real copy says was seen by hand.
- Open: none
- Next: review (a7fb9eca0ca867727), then a round of place 1.

### 2027-01-01T13:22Z · obj-O6 · review → done (code head 6e147cff0)
- **Read:** the whole change; its four commits here are the same as those I accepted (range-diff against 295ef6bc8).
- **The copy, with tools of my own:** the archive of npm has the sha512 that npm names. My own digest (382 files in 17 folders and `package.json`) and my own walk over the files that are reached (282 in 16 folders) give the recorded values. The hashes of `Record.js` and `index.js` are right, and `keys` and `size` did not change.
- **Programs:** 24 on the three releases: no use of a field of the prototype is accepted. The 74 programs of T-P6-805 on 4.2.3: none that throws is without a code.
- **The script:** seeds 41, 42, 51 to 53, 71 and 72 leave nothing unknown.
- **One finding, repaired:** `causesOf` called every difference that needs a `-0` known (b480c4a65). After the repair (c00759d60 here), a `Number` that refuses `-0` gives 105 differences that are not known, and 15 in schemas that have both words.
- **Gate of landing place 1 on 078552285, as the place reported it:** 26 checks green, front-suite red. Front 405 files green and 3 red, cli 129, translate 467 and drt 51 files green; `recorded-tsir`, script-tests and the library green. One of the red files is of this task: a row of `module-state-package.test.ts` had the old list of releases. 6e147cff0 repairs it; by its author's run 136 of 136 are green. The other two are of T-P6-821. The place holds the repaired head once more before it merges; this entry was written before that.
- **Not run by me:** the test files, the whole suites, `record-tsir` and the comparison over the fixtures. Nobody ran `pnpm check`.
- **Open:** the script cannot tell a second difference apart that is there only for an inherited `constructor`, in a schema with such a field. The handoff names it too.
