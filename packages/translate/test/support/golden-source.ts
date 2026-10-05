import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { decodeGoldens } from "@ts-lean/tsir"

/** The committed TSIR goldens as a translator test reads them (T-PIPE-10, C07.14): `node:fs` over a directory,
 * handed to the one decoder `@ts-lean/tsir` owns (`decodeGoldens`), which carries the golden file layout and every
 * check the CLI's reader makes (strict manifest, golden version, orphan documents, module path). Tests outside
 * `packages/cli` must not import the cli package's sources (ADR-EL-002; check step 82 rule (c)). */
export const readTsirGoldens = (dir: string) => decodeGoldens({ list: () => readdirSync(dir), read: (name) => readFileSync(join(dir, name), "utf8") })
