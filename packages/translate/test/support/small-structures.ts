import { forEachNode } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isStructure, products } from "../../src/tuple-forms.ts"

/** From so many parts on a tuple is a structure for {@link withSmallStructures}. */
export const STRUCTURE_FROM = 1000

/** `run` over the program `modules`, for whoever gives Lean every recorded program (T-P6-450). One that has a structure at the bound of users is translated
 * with a low bound: its text has the same form from smaller tuples on. Just below the bound of users stand products of half a million parts, which
 * took Lean five minutes and 5.6 GB for one recorded program. Every other program keeps its text. */
export async function withSmallStructures<T>(modules: readonly TsirModule[], run: () => T | Promise<T>): Promise<T> {
  const bound = products.limit
  const decls = new Map(modules.flatMap((m) => m.types).map((d) => [String(d.id), d] as const))
  let hasStructure = false
  forEachNode(modules, (node) => void (hasStructure ||= node["k"] === "tuple" && Array.isArray(node["elems"]) && isStructure(node as unknown as TsirType, decls)))
  if (hasStructure) products.limit = Math.min(bound, STRUCTURE_FROM)
  try {
    return await run()
  } finally {
    products.limit = bound
  }
}
