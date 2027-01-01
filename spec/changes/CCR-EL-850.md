---
date: 2027-01-01
task: T-P6-842
---

CCR-EL-850 — T-P6-842, a file that `module: preserve` writes as CommonJS (TSL-S1, TSL-S2; EL-COMP-005 §2.1): such a file was taken for an ES module. In a cycle of `import a = require("./a")` and `export =` an importer keeps the object from before `export =`, so a function that reads `a.n` gives `undefined` in Node, and was accepted with the value of the other file. It is refused now, as with `module: commonjs`. A `.cts` file with `export` counts as an ES module there, as the compiler writes it.

## spec/components/005-tsir-v0.md

CCR-EL-850 — T-P6-842: §2.1, which file is a CommonJS module.

## spec/components/008-tsl-diagnostics.md

CCR-EL-850 — T-P6-842: a package.json whose `type` is no text is left open.
