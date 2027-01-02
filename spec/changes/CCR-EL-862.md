---
date: 2027-01-01
task: T-P6-862
---

CCR-EL-862 — T-P6-862, what a CommonJS file gets of an ES module (TSL-S2; EL-COMP-007 §9): the front end took the exports of the module for what the importing file gets. Node gives it the value that the module exports as `"module.exports"`, gives a module with an own `__esModule` no mark, and loads none that waits at its top or that loads the importing file. Values that Node does not give, and functions of files that never load, were accepted and proved. Now the importing file, and each file that surely loads it, is refused `TSL-E242` with the place and the cause. Besides, `require` of a package's name takes a file of that name in `node_modules` too, with or without an ending, and ours passed over it.

## spec/components/007-ownership-tier1.md

CCR-EL-862 — T-P6-862: §9, *What a `require` of an ES module gives*: the four cases, what is read of packages, and the limit.
