---
id: T-P6-571
title: "Where a project never claims an object to be a text, a constant handed to a text's member needs no assumption"
phase: P6
lane: front
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T15:12Z
size: M
priority: critical-path
depends_on: [T-P6-560]
human_gate: null
touches:
  - "packages/front/test/types-that-lie.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-630.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-630
---

# T-P6-571 — An object claimed as a text

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order: the cheaper way before calls are followed.

## Goal
The entry of T-P6-560 falls away where the source shows that the false type it speaks of is nowhere stated.

## Why
T-P6-560 keeps a constant such as `K` in `s.replace(K, "")` and says in `a:unwritten.K.<n>` that no value is a function where its type shows none. For that to go wrong a program needs two untrue types: a member whose name the source does not show holds a function under a type that denies it, and the object with that member is claimed to be a text. The first is common and harmless (`out[unit] = value`). The second is a place that can be looked for: tempo has 48 declarations that rest on four such constants.

## Instructions
1. List the ways by which something that is no text gets the type of a text: `as`, `<T>`, `!`, `satisfies` under one of them, a type predicate, an assertion function, an overload whose body gives something else, `any` that flows into it, a declaration without a body, code of a package that nobody read, a member read out of a dictionary or a list by a key that may be absent, a variable read before it has a value. Look first at what the front end records already (`a:cast.<n>`, `a:trust-<n>`).
2. A caller outside the project is one of them. If the entry `c:callers` (EL-COMP-013 §4) says that already, name it instead of a new one.
3. Where the program has none, the entry is not made. Where it has some, the entry names them.
4. Measure tempo, std-semver and qadi first: how many such places each has, by file and line. Only if tempo has some does following the calls to them pay; then bring the number to the coordinator.

## Amendment, 2026-12-29 (obj-O7-rev-421)
The goal cannot be reached this way, and step 3 is not built. "The second is a place that can be looked for" is not so: 17 programs make an object a text by its type without any way of step 1, the front end records no assumption of them, and each changes the constant in Node. An entry that is dropped where no such place is found would be a condition taken away wrongly. What is delivered in its place: those programs and the ones of step 1 as rows, the reason in EL-COMP-005 §2.1, and the measurement of step 4. No rule and no output changes, so nothing is recorded again.

**Decided by the coordinator, 2026-12-29: the condition stays, and step 4 is closed. Do not file either again.** The calls to such places in tempo are not followed. Two reasons: no list of the ways by which an object is called a text is complete, and no declaration would become free of conditions, since `iso8601Match`, `ANY` and `ALL` stay under their entry `.1`.

## Acceptance criteria
- [x] Each way of step 1 is a row that runs in Node, and none is extracted without its entry.
- [x] The measured places of tempo, std-semver and qadi stand in the handoff.
- [x] The rule of step 3, put in by hand, turns the rows red.
- [x] No source of a package changes, so no recording, golden or census number does.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T15:20Z · obj-O7-rev-421 · claimed → review
- **Did**: 31 programs in `types-that-lie.test.ts`, each with Node's answer. 17 make an object a text without a word that says so, 9 by a type that the source makes up, 2 by a prototype (which `a:realm.1` and `a:realm.6` exclude too), and in 3 the value is `undefined`: there the call throws and nothing is written, so `!`, a variable without a value and an element past the end are no such way. EL-COMP-005 §2.1 says why no look for such places can take the entry away. No source of a package changes.
- **Why step 3 is not built**: its list has to be complete. With it put in by hand (an entry only where the text of a file has a cast, an `any`, a predicate, an assertion, an overload, a `declare` or an `@ts-` comment) 19 rows are red: the 17, and the 2 by a prototype.
- **Not a row**: `<T>x`, which Node does not run; the front end sees the same as for `as`. A declaration without a body and code of a package have the row "is a text only by its type" of T-P6-560. A caller outside is `c:callers`, as before.
- **Step 4, by hand with a text search and not with the compiler** (places that say an object could be a text):

| Library | Places | Entries that rest on a type |
|---|---|---|
| tempo | `ap.ts` 10, `common.ts` 326, `deviceTZ.ts` 7, `parts.ts` 64; two `any` in `formatDuration.ts` 81 and 129 | 1 now, `iso8601Match.2`; it was 4 when the task was filed. 48 of 67 extracted declarations read `iso8601Match`, itself among them |
| std-semver | `_shared.ts` 163, a predicate | 2, `ANY.2` and `ALL.2`; nothing but `ANY` and `ALL` reads them |
| qadi (a3ac039a) | no cast to a text, no predicate and no assertion; four `JSON.parse` | 0, by the count of T-P6-560; not counted again |

- **What it would save**: no theorem would lose a condition. Each of the three constants has the entry `.1` too, that nothing writes it from outside, and stays under it.
- **Following the calls** (for the coordinator): tempo has such places, so step 4 asks. I advise against it for now, for the same reason: with `iso8601Match.2` gone, the 48 declarations still rest on `iso8601Match.1`.
- **Ran**: the whole of `types-that-lie.test.ts`, 246 of 246; types of the packages; registries, links, CCR. **Not run**: `verify`, `drt`, the censuses, step 89, since no source changes; the full check.
- **Baseline-only**: no. **Regenerated artifacts**: none. **Flakes**: none.

### 2026-12-29T15:25Z · obj-O1-rev-262 · review → done
- **Approved:** ca5e1e64b, on `tsl/T-P6-571-reviewed`.
- **First round, on 98be63779:** every assumption of the 18 programs was printed. One of them, by `Object.prototype`, is excluded by `a:realm.1`, and `Object.setPrototypeOf` by `a:realm.6`; both stand apart now. The other 17 have the realm entries and `a:unwritten.K.1` only, and no realm entry excludes what they do.
- **The saving:** tempo and std-semver extracted: `iso8601Match`, `ANY` and `ALL` each have `.1` beside `.2`, so no reader would lose its last condition. The 48 of 67 and qadi were not counted again.
- **By hand:** the rejected rule in `believe`: 19 rows red, as the handoff says.
- **Ran:** `types-that-lie.test.ts`, 246 of 246 on 98be63779; the rows of this task on ca5e1e64b, green. The branch joins main without a conflict.
- **Not run by me:** the gate and the full check.

### 2026-12-29T18:42Z · obj-O7-rev-421 · on `main` with T-P6-490 (1c0d0dd1b)
- **One verdict is another now, and it is right.** Of the 2 programs by a prototype, the one that puts a member on `Object.prototype` changes a built-in. T-P6-490 refuses its `K`, `read` and `d` with `TSL-E244`, where they were extracted under `a:realm.1`. The row says so, and it has a test of its own.
- The other one (`Object.setPrototypeOf` of the program's own object) is extracted under its entry and `a:realm.6`, as before.
- **The 17 are not touched**: all are extracted, with the entry that names the call. So the reason in EL-COMP-005 §2.1 and in CCR-EL-630, which counts only these 17, stands. Of the 31 programs, the rule of step 3 would turn 18 rows red now and no longer 19 (counted from the rows, not run again).
- **Ran**: the whole of `types-that-lie.test.ts` on this state.
