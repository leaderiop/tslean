# P11 — Numbers, library, types and contracts

> **Goal:** give numbers, strings, unions, records, generics and external code their real meaning.
>
> Phase 4 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: at most 216 of 558 by the count of D-32, and 247 of 525 by the old one (upper bounds of the study). Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P11 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P11-01](tasks/T-P11-01-lean-upgrade.md) | Upgrade Lean from 4.34 before P12 | lean | M | critical-path | T-P6-332 |
| [T-P11-02](tasks/T-P11-02-double-model.md) | A Lean model of JavaScript numbers on `Float`: operators, comparison, rounding, `%` | lean | L | critical-path | T-P6-332, T-P6-331 |
| [T-P11-03](tasks/T-P11-03-integer-shortcuts.md) | Proved shortcuts from doubles to integers, so that integer proofs stay as easy as today | lean | L | critical-path | T-P11-02 |
| [T-P11-04](tasks/T-P11-04-double-trial.md) | Trial on a branch: the whole corpus with doubles, against a stop rule | lean | L | critical-path | T-P11-03 |
| [T-P11-05](tasks/T-P11-05-doubles-adopted.md) | `number` is a double in the emitted Lean, and `frac` is gone | translate | L | critical-path | T-P11-04 |
| [T-P11-06](tasks/T-P11-06-number-text.md) | Number to text and back: `toString`, `toFixed`, `toPrecision`, radix, `parseFloat`, `Number(s)` | lean | L | normal | T-P11-05 |
| [T-P11-07](tasks/T-P11-07-math-functions.md) | `Math`: 34 of 45 members are opaque or refused | lean | M | normal | T-P11-05 |
| [T-P11-08](tasks/T-P11-08-bit-operators-and-bigint.md) | `& \| ^ ~ << >> >>>` and bigint arithmetic | translate | M | normal | T-P6-332, T-P6-323 |
| [T-P11-09](tasks/T-P11-09-string-library.md) | `String`: 41 of 58 members are opaque, and most have a Lean definition already | lean | L | normal | T-P6-332 |
| [T-P11-10](tasks/T-P11-10-array-library.md) | `Array`: 18 members are opaque (`join`, `flatMap`, `findIndex`, `forEach`, `reverse`, …), and `new Array(n)` | lean | L | normal | T-P6-332 |
| [T-P11-11](tasks/T-P11-11-collections-and-objects.md) | New `Set` methods, `groupBy`, `Object.assign`, `fromEntries` and `JSON.stringify` with key order | lean | M | normal | T-P6-332, T-P11-18 |
| [T-P11-12](tasks/T-P11-12-dates-as-text.md) | `toISOString`, `new Date(y, m, d)`, and local time and `Intl` as a named input with laws | lean | M | normal | T-P6-332 |
| [T-P11-13](tasks/T-P11-13-regex-dynamic.md) | `new RegExp(p)`, named groups, look-behind, `\p{…}` and the flag `y` | lean | L | normal | T-P6-332 |
| [T-P11-14](tasks/T-P11-14-union-decisions.md) | One function decides each conversion to and from a union, and returns the evidence the emitted code uses | translate | L | critical-path | T-P6-332 |
| [T-P11-15](tasks/T-P11-15-untagged-unions.md) | Unions with no tag: `T \| T[]`, two object types, classes, numeric, nested, optional and several tags | translate | L | critical-path | T-P11-14, T-P11-18 |
| [T-P11-16](tasks/T-P11-16-tuples-intersections-enums.md) | Tuples with optional and rest members, intersections, number brands, numeric and flag enums | translate | L | normal | T-P11-14 |
| [T-P11-17](tasks/T-P11-17-hidden-rest-prototype.md) | Prototype: a record with a hidden rest, declared fields plus an unknown list of other keys | lean | M | critical-path | T-P6-332 |
| [T-P11-18](tasks/T-P11-18-hidden-rest.md) | `Object.keys(p)`, `{ ...d, ...o }`, object rest and `in` on a record that may have more keys than its type | translate | L | critical-path | T-P11-17 |
| [T-P11-19](tasks/T-P11-19-computed-keys.md) | `o[k]` with a union key, computed keys, `delete` and `for…in` | translate | M | normal | T-P11-18 |
| [T-P11-20](tasks/T-P11-20-any-passed-on.md) | `any` that is only stored or passed is an opaque value (stage A) | front | M | normal | T-P6-332, T-P6-331, T-P6-323 |
| [T-P11-21](tasks/T-P11-21-generic-definitions.md) | One Lean definition with a type variable for a generic that only moves values | translate | L | critical-path | T-P6-332 |
| [T-P11-22](tasks/T-P11-22-generic-dictionaries.md) | Generics that read fields, compare or call generics: an explicit dictionary | translate | L | normal | T-P11-21 |
| [T-P11-23](tasks/T-P11-23-deep-and-indexed-types.md) | Types nested deeper than 32, numeric and symbol index signatures, callable objects | front | M | normal | T-P6-332 |
| [T-P11-24](tasks/T-P11-24-contracts-file.md) | Users write contracts for external code in a project file, each with a witness that Lean checks | evidence | L | critical-path | T-P6-332, T-P6-331 |
| [T-P11-25](tasks/T-P11-25-contracts-tested.md) | A contract is tested against the real package on generated inputs | drt | M | critical-path | T-P11-24 |
| [T-P11-26](tasks/T-P11-26-unknown-code-default.md) | Unknown code has a default meaning: any value of its declared type or a throw, new at each call | translate | M | normal | T-P11-24 |
| [T-P11-27](tasks/T-P11-27-pure-host-functions.md) | `path.join`, `encodeURIComponent`, `btoa`, `URL` parsing and `structuredClone` | lean | M | normal | T-P6-332, T-P11-09 |
| [T-P11-28](tasks/T-P11-28-cyclic-modules.md) | Function calls between modules that import each other, JSON imports and `declare` | translate | M | normal | T-P6-332 |
| [T-P11-29](tasks/T-P11-29-second-judge.md) | A second judge beside Node: Tarski's JavaScript semantics in Lean | drt | L | normal | T-P11-01, T-P11-05 |
| [T-P11-30](tasks/T-P11-30-recursive-types.md) | Types that are recursive through a function, a `Map` or another module | translate | M | normal | T-P6-332 |
| [T-P11-31](tasks/T-P11-31-p11-measure.md) | Measure P11: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P11-01, T-P11-02, T-P11-03, T-P11-04, T-P11-05, T-P11-14, T-P11-15, T-P11-17, T-P11-18, T-P11-21, T-P11-24, T-P11-25 |
| [T-P11-EXIT](tasks/T-P11-EXIT-p11-exit.md) | P11 exit: numbers, library, types and contracts | process | S | critical-path | T-P11-01, T-P11-02, T-P11-03, T-P11-04, T-P11-05, T-P11-06, T-P11-07, T-P11-08, T-P11-09, T-P11-10, T-P11-11, T-P11-12, T-P11-13, T-P11-14, T-P11-15, T-P11-16, T-P11-17, T-P11-18, T-P11-19, T-P11-20, T-P11-21, T-P11-22, T-P11-23, T-P11-24, T-P11-25, T-P11-26, T-P11-27, T-P11-28, T-P11-29, T-P11-30, T-P11-31, T-P9-26, T-P10-06, T-P9-05, T-P9-07, T-P9-08, T-P9-09, T-P9-10, T-P9-11, T-P9-12, T-P9-13, T-P9-14, T-P10-02, T-P10-05 |
