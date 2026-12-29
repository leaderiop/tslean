// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { SourceFile } from "../tsapi.ts"
import { isModule } from "./syntax-shape.ts"

/** How a file runs: as an ES module, or as a CommonJS module, whose exports are the members of an ordinary object. `unknown`: it can be either. */
export type FileKind = "es" | "commonjs" | "unknown"

/** The kind of a file by the option `module`, the ending of the file and the `type` of the nearest `package.json` (EL-COMP-005 §2.1). */
export function fileKinds(module: number | undefined): (file: SourceFile) => FileKind {
  const types = new Map<string, FileKind>()
  const typeOf = (folder: string): FileKind => {
    const known = types.get(folder)
    if (known !== undefined) return known
    const path = join(folder, "package.json")
    const above = dirname(folder)
    const kind = existsSync(path) ? typeIn(path) : above === folder ? "commonjs" : typeOf(above)
    types.set(folder, kind)
    return kind
  }
  return (file) => {
    const path = file.fileName
    if (/\.m[jt]s$/i.test(path)) return "es"
    if (/\.c[jt]s$/i.test(path)) return "commonjs"
    // `Node16` to `NodeNext`.
    if (module !== undefined && module >= 100 && module < 200) return typeOf(dirname(path))
    // `None` to `System` write a member of an object for an export. The rest, and no option at all, keep `export`.
    if (module !== undefined && module < 5) return "commonjs"
    // JavaScript that exports nothing the way of an ES module can do it by hand, and then a bundler and Node run it as CommonJS.
    return /\.jsx?$/i.test(path) && !isModule(file) ? "commonjs" : "es"
  }
}

function typeIn(path: string): FileKind {
  try {
    const manifest = JSON.parse(readFileSync(path, "utf8")) as { readonly type?: unknown } | null
    return manifest?.type === "module" ? "es" : "commonjs"
  } catch {
    return "unknown"
  }
}
