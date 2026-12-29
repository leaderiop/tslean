import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { LeanLibrary, LeanStarter } from "./adapter.ts"
import { pinnedToolchain } from "./version.ts"

/** The compiled form of our own programs (`judge-library.ts`), which the repository builds as it builds TsLean. Nobody checks the program
 * that audits, so a file is believed for one thing only: its SHA-256 is the committed one, which `scripts/gen-judge.mjs` took from a build
 * of the committed text. The trace of Lake would not do. It lies beside the file, and whoever writes the one can write the other. */

export const sha256 = (data: string | Uint8Array): string => (typeof data === "string" ? createHash("sha256").update(data) : createHash("sha256").update(data)).digest("hex")

/** The compiled file of `library` in `repository`, built when it is not there as it should be, or `null`: then the text is read instead.
 * Each run loads a copy of the very bytes that were looked at here, so nothing that becomes of the file later has an effect. */
export async function compiledLibrary(tc: Pick<LeanStarter, "build" | "buildAsync">, repository: string, { module, text, built }: LeanLibrary, signal?: AbortSignal): Promise<Uint8Array | null> {
  const file = join(repository, ".lake/build/lib/lean", `${module}.olean`)
  const known = (): Uint8Array | null => {
    try {
      const bytes = readFileSync(file)
      return sha256(bytes) === built.olean ? bytes : null
    } catch {
      return null
    }
  }
  try {
    // Another text, or another Lean, than the one that the file was made of.
    if (sha256(text) !== built.text || pinnedToolchain(repository) !== built.lean) return null
    const there = known()
    if (there !== null) return there
    if (tc.buildAsync === undefined) tc.build(repository, [module])
    else await tc.buildAsync(repository, [module], signal === undefined ? {} : { signal })
    return known()
  } catch (error) {
    if (signal?.aborted === true) throw error
    return null
  }
}
