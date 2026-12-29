---
date: 2026-12-29
task: T-P6-609
---

CCR-EL-609 — T-P6-609 (TSL-S2): under CommonJS an export is a member of an object that code can write, and a value read through it was proven with what the source declares: `Object.assign(r, { x: 7 })` after `import * as r`, or `exports.x = 7`, changed nothing in Lean. Such an export is refused, `TSL-E244`, with everything that names it. Where the object goes to code that is not followed, or where the program may build code out of a text, the constant is kept under an entry `a:unwritten`, which names the exports and the places. Whether a file is a CommonJS module comes from the option `module`, the ending of the file and the `type` of the nearest `package.json`, for the import cycles of T-P6-543 too. Tests: `packages/front/test/exports-object.test.ts`, `packages/cli/test/written-export.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-609 — T-P6-609: §2.1 says how the object of the exports is followed, the three answers, and which file is a CommonJS module. An `eval` of a text in the source is harmless only where the text names nothing: `eval("o").n = 7` changed an object whose member was proven to stay.

## spec/components/007-ownership-tier1.md

CCR-EL-609 — T-P6-609: §10, three writes of an export that the source shows and the entry excludes.

## spec/components/008-tsl-diagnostics.md

CCR-EL-609 — T-P6-609: `TSL-E244` covers the exports of a CommonJS file.

## spec/components/013-tsl-report.md

CCR-EL-609 — T-P6-609: the entry `a:unwritten` of such an export.
