/** The worker has modules of its own: the list of the program stays as it is, whatever the worker's file does. */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
const here = import.meta.dirname, repo = path.resolve(here, "../../../../.."), out = path.join(repo, ".tmp/t34")
fs.rmSync(out, { recursive: true, force: true })
execFileSync(path.join(repo, "node_modules/.bin/tsc"), ["-p", here, "--noEmit", "false", "--outDir", out])
fs.copyFileSync(path.join(here, "package.json"), path.join(out, "package.json"))
fs.appendFileSync(path.join(out, "state.js"), 'import { isMainThread } from "node:worker_threads"; if (!isMainThread) { L.push(3); console.log("the worker has", count()) }\n')
fs.writeFileSync(path.join(out, "go.mjs"), 'import { count } from "./state.js"; import { start } from "./main.js"; const w = start(); await new Promise((r) => w.on("exit", r)); console.log("the program has", count())')
console.log(execFileSync(process.execPath, ["go.mjs"], { cwd: out, encoding: "utf8" }).trim().replace("\n", "; "))
