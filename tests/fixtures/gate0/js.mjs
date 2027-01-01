/** Compiles a theorem project to .tmp/<its name> as tsc writes it, with its packages and its JavaScript beside it; gives `load(file)`. */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
const repo = path.resolve(import.meta.dirname, "../../..")
export function compiled(project) {
  const out = path.join(repo, ".tmp", `js-${path.basename(project)}`)
  fs.rmSync(out, { recursive: true, force: true })
  execFileSync(path.join(repo, "node_modules/.bin/tsc"), ["-p", project, "--noEmit", "false", "--outDir", out])
  for (const f of fs.readdirSync(project)) if (f === "package.json" || f === "node_modules" || f.endsWith(".js")) fs.cpSync(path.join(project, f), path.join(out, f), { recursive: true })
  return { out, load: (file) => import(path.join(out, file)) }
}
