---
date: 2026-12-31
task: T-P6-627
---

CCR-EL-627 — T-P6-627 (TSL-S2): Node made ES modules of files that the project compiles to CommonJS, so the comparison ran a program that the user does not run. `ts-lean drt` and the replay of `ts-lean analyze` run the output of the project's compiler now, and an export that built code writes is found in a `.ts` file as in a `.js` file. A project of ES modules is not compiled, and its runs are unchanged. Where the output cannot be made, both reports say why in `sourcesRan`. Tests: `packages/drt/test/module-form.test.ts`, `packages/cli/test/emitted-form.test.ts`, `packages/cli/test/analyze-module-form.test.ts`, `packages/cli/test/drt-module-form.test.ts`, `packages/cli/test/written-export.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-627 — T-P6-627: §8.6, the program that runs where the manifest lists files in `notEs`; `sourcesRan`.
