/** Builds engine.c with gcc and makes a request by the agent. On Node 22.22.0; Node 26.13.0 loads the library too, and this small one ends it there. */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
const here = import.meta.dirname, repo = path.resolve(here, "../../../../.."), out = path.join(repo, ".tmp/t33")
if (!process.version.startsWith("v22.")) { console.log("run it with Node 22"); process.exit(0) }
fs.rmSync(out, { recursive: true, force: true })
execFileSync(path.join(repo, "node_modules/.bin/tsc"), ["-p", here, "--noEmit", "false", "--outDir", out])
fs.copyFileSync(path.join(here, "package.json"), path.join(out, "package.json"))
execFileSync("gcc", ["-shared", "-fPIC", "-o", path.join(out, "engine.so"), path.join(here, "engine.c")])
process.env.GATE0_STATE = path.join(out, "state.js")
const s = await import(path.join(out, "state.js")), m = await import(path.join(out, "main.js")), https = await import("node:https")
const before = s.count()
const agent = m.agent(JSON.stringify({ clientCertEngine: path.join(out, "engine.so") }))
await new Promise((r) => { try { https.get({ host: "127.0.0.1", port: 9, agent }).on("error", r) } catch { r() } })
console.log("count() before:", before, "| after a request by the agent:", s.count())
