---
date: 2027-01-01
task: T-P6-814
---

CCR-EL-830 — T-P6-814 (TSL-C3): in the text of a module constant, a `new Map(entries)`, a `new Set(values)` and an object whose keys are strings are emitted as `JsMap.ofTexts`, `JsSet.ofTexts` and `JsMap.fromTexts`. They are equal to `JsMap.ofEntries`, `JsSet.ofValues` and `JsMap.fromEntries` for every list, by theorems in the library, and where all keys are different Lean sorts them once instead of comparing every pair. So a constant over such a table of 300 words is accepted, where CCR-EL-817 refused one of 124 texts as `TSL-E502`. A table with a key twice is counted with the sort up to that key and with the plain form. Functions, and keys that are booleans, are emitted as before; for numbers see CCR-EL-831.

## spec/components/015-jscollections-semantics.md

CCR-EL-830 — T-P6-814: §1 says what the three forms are, where they stand and that they are equal to the plain ones.
