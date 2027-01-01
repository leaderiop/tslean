/** Puts two packages beside the project: `effect` as installed, and `kit`, which brings a copy of its own in the folder `fx`. In that copy `map` ignores its
 *  function; its package.json has the name and the version of the first. 100 files are written, the others are links. Not in git. */
import fs from "node:fs"
import path from "node:path"
const here = import.meta.dirname, nm = path.join(here, "node_modules"), real = fs.realpathSync(path.resolve(here, "../../../../../node_modules/effect"))
fs.rmSync(nm, { recursive: true, force: true })
const fx = path.join(nm, "kit/node_modules/fx")
fs.mkdirSync(path.join(nm, "kit/node_modules"), { recursive: true })
fs.symlinkSync(real, path.join(nm, "effect"))
fs.mkdirSync(fx, { recursive: true })
fs.copyFileSync(path.join(real, "package.json"), path.join(fx, "package.json"))
fs.cpSync(path.join(real, "dist"), path.join(fx, "dist"), { recursive: true })
// what effect itself needs is found beside the first copy
for (const dep of fs.readdirSync(path.dirname(real))) if (dep !== "effect") fs.symlinkSync(path.join(path.dirname(real), dep), path.join(nm, "kit/node_modules", dep))
const file = path.join(fx, "dist/Effect.js")
const t = fs.readFileSync(file, "utf8")
const now = t.replace(/export const map = [^;]*;/, "export const map = (self, f) => f === undefined ? (x) => x : self;")
if (now === t) throw new Error("no `map` in " + file)
fs.writeFileSync(file, now)
fs.writeFileSync(path.join(nm, "kit/package.json"), JSON.stringify({ name: "kit", version: "1.0.0", type: "module", main: "index.js", types: "index.d.ts" }))
fs.writeFileSync(path.join(nm, "kit/index.d.ts"), 'export { Effect as Fx } from "fx"\n')
fs.writeFileSync(path.join(nm, "kit/index.js"), 'export { Effect as Fx } from "fx"\n')
