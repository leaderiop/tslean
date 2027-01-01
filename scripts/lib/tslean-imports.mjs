/**
 * What `import TsLean` brings in (T-P6-419). Every generated module, every proof about one, the oracle and, twice, every audit
 * loads all of it, so a broad import costs every user of ts-lean seconds. `import Lean` in two files made it 2,385 modules, half
 * of them the compiler.
 */
import { globSync, readFileSync } from "node:fs"
import path from "node:path"

/** The number of modules `import TsLean` loads, itself and its parts included. It only goes down: a lower count is written here,
 * a higher one needs a reason that is worth the seconds. A new part of the library is one module more. A new Lean version may
 * change it too. The 1,333rd is `TsLean.Monotone` (T-P6-358): the proofs that let a recursive function be given to another one.
 * The 1,334th is `TsLean.Lib.DateOracle` (T-P6-632): a generated module whose types hold a `Date` has the codec of it, and imports only `TsLean`.
 * The 1,335th is `TsLean.DistinctKeys` (T-P6-814): the check, once for a whole table of a constant, that its keys are all different. `Map` and `Set` share it,
 * and it imports only two modules that they load. With it a constant may read a table of 300 texts, which was too dear before. */
export const MODULE_CEILING = 1335

/** The files of the library that import the whole of Lean, as `file:line`. Its tests and examples are not loaded with it. */
export function wholeLeanImports(root) {
  const files = ["lean/TsLean.lean", ...globSync("lean/TsLean/**/*.lean", { cwd: root })].filter((file) => !/^lean\/TsLean\/(?:Tests|Examples)\b/.test(file)).sort()
  return files.flatMap((file) => readFileSync(path.join(root, file), "utf8").split("\n").flatMap((line, i) => (/^\s*(?:public\s+)?(?:meta\s+)?import\s+(?:all\s+)?Lean\s*(?:--.*)?$/.test(line) ? [`${file}:${i + 1}`] : [])))
}

/** The program that says how many modules `import TsLean` loads. */
export const COUNT_PROGRAM = {
  name: "count",
  file: "CountModules.lean",
  text: `import Lean
open Lean
#eval show IO Unit from do
  initSearchPath (← findSysroot)
  let env ← importModules #[{ module := \`TsLean }] {} (loadExts := false)
  IO.println s!"TSL_MODULES {env.header.moduleNames.size}"
`,
}

/** What is wrong with the imports of the library, given the run of `COUNT_PROGRAM`; empty when nothing is. */
export function importProblems(root, run, ceiling = MODULE_CEILING) {
  const problems = wholeLeanImports(root).map((at) => `${at}: imports the whole of Lean, which every user of ts-lean would load; import the module it needs (T-P6-419)`)
  const count = Number(/^TSL_MODULES (\d+)$/m.exec(run.lines.join("\n"))?.[1] ?? Number.NaN)
  if (run.exit !== 0 || Number.isNaN(count)) problems.push(`the modules of \`import TsLean\` could not be counted (exit ${run.exit})`)
  else if (count > ceiling) problems.push(`\`import TsLean\` loads ${count} modules, the ceiling is ${ceiling} (scripts/lib/tslean-imports.mjs)`)
  else if (count < ceiling) problems.push(`\`import TsLean\` loads ${count} modules: lower the ceiling from ${ceiling} to it (scripts/lib/tslean-imports.mjs)`)
  return problems
}
