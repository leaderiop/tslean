---
date: 2027-01-01
task: T-P6-839
---

CCR-EL-848 — T-P6-839, own keys that the model does not hold (TSL-S2; EL-COMP-007 §10). A match, `"a".match(/a/)`, has the own keys `index`, `input` and `groups` beside its elements, and an object can have a key that is not enumerable. `keyCount("a".match(/a/)) = 1` was proven, with no caller, and is 4 in Node. The program's own match is refused (`TSL-E214`) where it can get to `Object.keys`, `Object.values`, `Object.hasOwn` or `in` of an `unknown`. A value from outside that can get there has the new entry `a:own-keys.<name>.<n>`; `a:prototype.<name>.<n>` also says that no own key is hidden, and `c:callers` that no list has a method of its own. Differential testing gives such values to each declaration without the entry. §10 said that no other question depends on more than the model holds, and EL-COMP-013 §4 that an `unknown` is wrong by an empty place alone: both are corrected.

## spec/components/007-ownership-tier1.md

CCR-EL-848 — T-P6-839: §10, *Own keys that the model does not hold*.

## spec/components/009-drt-encoding.md

CCR-EL-848 — T-P6-839: §8.7, the situations `list-with-keys` and `hidden-key`.

## spec/components/013-tsl-report.md

CCR-EL-848 — T-P6-839: §3, the entry `a:own-keys.<name>.<n>`; §4, a list with a method of its own.
