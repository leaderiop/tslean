import { readFileSync, realpathSync } from "node:fs"
import { basename, dirname, join } from "node:path"

/** Which file Node loads for the import of a package (T-P6-467), found the way Node finds it and never through what the type checker
 * loads: `types` in `exports`, or `paths` in a tsconfig, can name another file than the one that runs. */

const json = (path: string): Record<string, unknown> | undefined => {
  try {
    const value = JSON.parse(readFileSync(path, "utf8")) as unknown
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

const real = (path: string): string | undefined => {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

const above = (dir: string): readonly string[] => (dirname(dir) === dir ? [dir] : [dir, ...above(dirname(dir))])

/** The entry of `exports` for `subpath`, as Node picks it: the key itself, else the pattern with the longest text before its `*`, else
 * the longer pattern. */
export function entryFor(exports: Record<string, unknown>, subpath: string): { readonly target: unknown; readonly star: string } | undefined {
  if (Object.hasOwn(exports, subpath) && !subpath.includes("*")) return { target: exports[subpath], star: "" }
  const patterns = Object.keys(exports).flatMap((key) => {
    const [before, after, more] = key.split("*") as [string, string?, string?]
    return after !== undefined && more === undefined && subpath !== before && subpath.startsWith(before) && subpath.endsWith(after) && subpath.length >= key.length ? [{ key, before, after }] : []
  })
  const best = patterns.sort((a, b) => b.before.length - a.before.length || b.key.length - a.key.length)[0]
  return best === undefined ? undefined : { target: exports[best.key], star: subpath.slice(best.before.length, subpath.length - best.after.length) }
}

/** The one file that `target` names under every condition a program can run with, or `undefined`. How Node is started decides which
 * conditions hold, and `types` never does. */
function onlyFile(target: unknown): string | undefined {
  if (typeof target === "string") return target
  if (typeof target !== "object" || target === null || Array.isArray(target)) return undefined
  const files = new Set(Object.entries(target).flatMap(([condition, inner]) => (condition === "types" || condition.startsWith("types@") ? [] : [onlyFile(inner)])))
  return files.size === 1 ? [...files][0] : undefined
}

/** The file that runs for `import "<name><subpath without its dot>"` in the module `from`, with its place in the package and the version the package records.
 * `undefined` where that cannot be decided from the files alone. */
export function fileNodeLoads(from: string, name: string, subpath: string): { readonly path: string; readonly file: string; readonly version: string | undefined } | undefined {
  const importer = real(from)
  if (importer === undefined) return undefined
  const folders = above(dirname(importer))
  // A package that has this name itself is the one that its own modules import.
  const own = folders.map((dir) => json(join(dir, "package.json"))).find((manifest) => manifest !== undefined)
  // Below a folder `node_modules`, `import` looks in one that lies in it too, and `require` does not.
  if (own?.name === name || folders.some((dir) => basename(dir) === "node_modules")) return undefined
  const root = folders.map((dir) => join(dir, "node_modules", name)).find((dir) => real(dir) !== undefined)
  const manifest = root === undefined ? undefined : json(join(root, "package.json"))
  if (root === undefined || manifest === undefined || typeof manifest.exports !== "object" || manifest.exports === null || Array.isArray(manifest.exports)) return undefined
  const entry = entryFor(manifest.exports as Record<string, unknown>, subpath)
  const file = entry === undefined ? undefined : onlyFile(entry.target)
  // Node reads a target as a URL: `%52` is an `R` to it.
  if (entry === undefined || file === undefined || !file.startsWith("./") || file.includes("%")) return undefined
  const path = real(join(root, file.split("*").join(entry.star)))
  // A link that leads out of the package.
  return path === undefined || !path.startsWith(`${real(root)!}/`) ? undefined : { path, file: path.slice(real(root)!.length + 1), version: typeof manifest.version === "string" ? manifest.version : undefined }
}
