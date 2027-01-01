import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { decodeGoldens, type GoldenManifest, type TsirModule } from "@ts-lean/tsir"

const DIR = resolve(import.meta.dirname, "../../../../fixtures/golden/tsir")

/** What the extraction of `fixtures/apps` made of a declaration. `named`: a type, or a constant that only stands for one (a schema, the
 * tag of a service), which has no value in the TSIR. */
export type CorpusStatus = "extracted" | "refused" | "named"

export interface CorpusGoldens {
  readonly manifest: GoldenManifest
  readonly modules: readonly TsirModule[]
  /** `undefined`: the goldens do not know the declaration. A generic function is extracted when each of its instances is. */
  readonly statusOf: (decl: string) => CorpusStatus | undefined
}

let held: CorpusGoldens | undefined

/** The committed TSIR of `fixtures/apps` with its refusals, read strictly. A test that asks something about this project asks here: an
 * extraction of it takes 10 s of processor time and more (T-P6-865). That the files are what the front end gives now is the work of
 * `scripts/check-steps/72-tsir-goldens.mjs` and of `type-order.test.ts`, which compare every byte. */
export function corpusGoldens(): CorpusGoldens {
  return (held ??= accountsOf(decodeGoldens({ list: () => readdirSync(DIR), read: (name) => readFileSync(join(DIR, name), "utf8") })))
}

export function accountsOf({ manifest, modules }: Pick<CorpusGoldens, "manifest" | "modules">): CorpusGoldens {
  const lowered = new Set<string>(modules.flatMap((module) => [...module.functions, ...module.constants].map((decl) => decl.id)))
  const [refused, named] = [new Set(manifest.refused.map((r) => r.decl)), new Set(manifest.typeSpans.map((t) => t.decl))]
  const instances = new Map((manifest.generics ?? []).map((g) => [g.decl, g.instances]))
  const statusOf = (decl: string): CorpusStatus | undefined => {
    if (refused.has(decl)) return "refused"
    const all = instances.get(decl) ?? [decl]
    if (all.length > 0 && all.every((id) => lowered.has(id))) return "extracted"
    return named.has(decl) ? "named" : undefined
  }
  return { manifest, modules, statusOf }
}
