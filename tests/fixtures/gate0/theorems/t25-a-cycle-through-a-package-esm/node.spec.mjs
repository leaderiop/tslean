/** Compiles the project to .tmp/t25 as tsc writes it, and starts it at each of its two files. */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
const here = import.meta.dirname, repo = path.resolve(here, "../../../../.."), out = path.join(repo, ".tmp/t25")
fs.rmSync(out, { recursive: true, force: true })
execFileSync(path.join(repo, "node_modules/.bin/tsc"), ["-p", here, "--noEmit", "false", "--outDir", out])
fs.cpSync(path.join(here, "node_modules"), path.join(out, "node_modules"), { recursive: true })
fs.copyFileSync(path.join(here, "package.json"), path.join(out, "package.json"))
for (const first of ["a", "b"]) { fs.writeFileSync(path.join(out, "go.mjs"), `await import("./${first}.js"); const b = await import("./b.js"); console.log(b.s(), b.s2())`); console.log(`the program starts at ${first}.ts: s() and s2() are`, execFileSync(process.execPath, ["go.mjs"], { cwd: out, encoding: "utf8" }).trim()) }
