import type { Defect } from "./defects.ts"

/** Every defect met, in order. Test-only, never exported from the package: a test that meets one it did not ask for fails
 * (`test/support/no-defects.ts`). That one is loaded before every test file, so this module imports nothing that runs: what it
 * loaded would make each test file run again after a change of it (T-P6-781). */
export const defectLog: Defect[] = []
