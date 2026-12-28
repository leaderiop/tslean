import type { Assumption, TsirModule } from "@ts-lean/tsir"
import { idName } from "@ts-lean/tsir"
import type { KeyedReads } from "./lower/module-init.ts"

/** `a:keyed-reads.<declaration>.1` (T-P6-498, EL-COMP-005 §2.1): what a claim rests on that a text could make false, where a read under a key
 * nobody knows can give the built-in Function. */
export const KEYED_READS_PREFIX = "a:keyed-reads."

/** The condition of each declaration that only the keyed reads of the program would refuse. */
export function keyedReadAssumptions(module: Pick<TsirModule, "functions" | "constants">, reads: KeyedReads | undefined): readonly Assumption[] {
  if (reads === undefined) return []
  const places = [...new Set(reads.places.map(({ file, line }) => `${file}:${line}`))]
  const packages = reads.packages.length === 0 ? "" : `; packages are assumed not to call a value they are given with a text, and not to hand back the built-in Function or another function that builds code (EL-COMP-007 §9); a method that a package declares is taken as code of the package, not as a value of the project that it hands on. The project uses: ${reads.packages.join(", ")}`
  const note = `None of the keyed reads listed here gives the built-in Function, or no code calls it with a text, and none gives a function or an object of Node that loads or runs code, such as \`process\`, \`getBuiltinModule\`, \`mainModule\`, \`_load\` or \`createHook\` (EL-COMP-005 §2.1, ASSUMED): ${places.join(", ")}. These are the keyed reads of all files of the project; the code of packages, files outside its configuration and code loaded at run time are not looked at${packages}`
  return [...module.functions, ...module.constants].filter(({ id }) => reads.decls.has(id)).map(({ id, span }): Assumption => ({ id: `${KEYED_READS_PREFIX}${idName(id)}.1` as Assumption["id"], k: "external", span, note }))
}
