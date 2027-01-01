---
date: 2027-01-01
task: T-P6-835
---

CCR-EL-847 — T-P6-835, what only a bundler loads (TSL-S1; EL-COMP-008): the entry `a:files.1` also names an import without an ending under `moduleResolution: bundler` (`./v` for `v.ts`), for which Node finds no file, and the files that the compiler writes in one format and Node reads in the other, which Node itself does not load: `export` in a folder whose package.json says `"type": "commonjs"`, `module: commonjs` in one that says `"module"`, a `.cts` file under `preserve`, `import … = require(…)` in an ES module. All were accepted without a word, or, once `v.js` was built, with the untrue one that Node loads it. Nothing new is refused, as for `paths`: `bundler` says that something other than Node loads the files, and the values of the functions are the same.

## spec/components/008-tsl-diagnostics.md

CCR-EL-847 — T-P6-835: what the entry `a:files.1` names, and the row of `TSL-E010`.

## spec/components/013-tsl-report.md

CCR-EL-847 — T-P6-835: when a report has the entry `a:files.1`.
