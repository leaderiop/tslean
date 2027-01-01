import * as p from "./index.ts"
// no cast: the field is writable in the type of the caller
interface Own { v: number; next: Own | null }
const ring: Own = { v: 1, next: null }
ring.next = ring
const size = ((): string => { try { return String(p.size(ring)) } catch (e) { return e instanceof Error ? e.name : "?" } })()
console.log("longer(ring, 2):", p.longer(ring, 2), "| longer(ring, 1e6):", p.longer(ring, 1_000_000), "| size(ring):", size, "| last(ring) never returns")
// the call that never returns, in a process of its own that is stopped after 3 s
if (process.argv[2] === "last") p.last(ring)
else {
  const { spawnSync } = await import("node:child_process")
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", import.meta.filename, "last"], { timeout: 3000, killSignal: "SIGKILL" })
  console.log("last(ring) after 3 s:", r.signal === "SIGKILL" ? "still running, stopped" : `returned (${r.status})`)
}
