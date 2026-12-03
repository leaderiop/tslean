// T-P2-102 measurement method (not a gate): sums the V8 CPU profiles of a vitest run (vitest-profile.config.mjs with
// TSL_PROFILE_CPU) into time buckets, by the sampled stack.
//
//   node .reports/tsl/mutation-cost/method/cpuprofile-summary.mjs <profile dir> > <out.json>
//
// Exclusive buckets (each sample in exactly one, first rule that matches):
//   tsgo-api      a frame of typescript/dist/api is on the stack: TypeScript 7's sync API, i.e. the time the worker
//                 spends spawning tsgo and blocked on its pipe (project load, every checker query)
//   <pkg>/src     the self frame is in packages/<pkg>/src
//   <pkg>/test    the self frame is in packages/<pkg>/test
//   vitest        the self frame is in vitest, vite, @vitest, rolldown, oxc, esbuild, tinypool or @stryker-mutator
//   node_modules  any other dependency
//   gc / program / idle / node   V8's pseudo frames and node: internals
// Inclusive figures (overlapping): the samples with a front/src frame, a translate/src frame or a tsir/src frame anywhere.
// perFile: when a profile's frames name exactly one *.test.ts file (an isolated run: one worker per test file), its
// total, tsgo-api and inclusive front/src time under that file's repository-relative path.
// tsgoApiByEntry: the tsgo-api time by its outermost API frame and that frame's caller (`api.js:getSourceFile <-
// project.ts:`), the 20 largest: which TypeScript API call the time is spent in.
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

const dir = process.argv[2]
if (dir === undefined) throw new Error("usage: cpuprofile-summary.mjs <profile dir>")

function selfBucket(frame) {
  const url = frame.url ?? ""
  const pkg = /packages\/([a-z-]+)\/(src|test)\//.exec(url)
  if (pkg !== null) return `${pkg[1]}/${pkg[2]}`
  if (/node_modules\/.*\b(vitest|vite|@vitest|rolldown|oxc|esbuild|tinypool|@stryker-mutator)\b/.test(url)) return "vitest"
  if (url.includes("node_modules")) return "node_modules"
  if (frame.functionName === "(garbage collector)") return "gc"
  if (frame.functionName === "(program)") return "program"
  if (frame.functionName === "(idle)") return "idle"
  return "node"
}

const exclusive = {}
const inclusive = { "front/src": 0, "translate/src": 0, "tsir/src": 0 }
let total = 0
let profiles = 0
const perFile = {}
const byEntry = {}
for (const name of readdirSync(dir).filter((file) => file.endsWith(".cpuprofile")).sort()) {
  profiles++
  const profile = JSON.parse(readFileSync(path.join(dir, name), "utf8"))
  const byId = new Map(profile.nodes.map((node) => [node.id, node]))
  const parent = new Map()
  for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id)
  // per node: its exclusive bucket and its inclusive flags, computed once
  const memo = new Map()
  const classify = (id) => {
    const hit = memo.get(id)
    if (hit !== undefined) return hit
    const flags = new Set()
    let api = false
    let entry
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const url = byId.get(at).callFrame.url ?? ""
      if (url.includes("typescript/dist/api/")) {
        api = true
        const caller = parent.get(at) === undefined ? undefined : byId.get(parent.get(at)).callFrame
        entry = `${path.basename(url)}:${byId.get(at).callFrame.functionName} <- ${caller === undefined ? "?" : `${path.basename(caller.url ?? "")}:${caller.functionName}`}`
      }
      const pkg = /packages\/(front|translate|tsir)\/src\//.exec(url)
      if (pkg !== null) flags.add(`${pkg[1]}/src`)
    }
    const result = { bucket: api ? "tsgo-api" : selfBucket(byId.get(id).callFrame), flags: [...flags], entry }
    memo.set(id, result)
    return result
  }
  const testFiles = new Set()
  for (const node of profile.nodes) {
    const found = /(packages\/[a-z-]+\/test\/.+\.test\.ts)$/.exec(node.callFrame.url ?? "")
    if (found !== null) testFiles.add(found[1])
  }
  const file = testFiles.size === 1 ? [...testFiles][0] : undefined
  const own = { totalMs: 0, tsgoApiMs: 0, frontSrcInclusiveMs: 0 }
  profile.samples.forEach((id, index) => {
    const ms = (profile.timeDeltas[index] ?? 0) / 1000
    const { bucket, flags, entry } = classify(id)
    exclusive[bucket] = (exclusive[bucket] ?? 0) + ms
    if (entry !== undefined) byEntry[entry] = (byEntry[entry] ?? 0) + ms
    for (const flag of flags) inclusive[flag] += ms
    total += ms
    own.totalMs += ms
    if (bucket === "tsgo-api") own.tsgoApiMs += ms
    if (flags.includes("front/src")) own.frontSrcInclusiveMs += ms
  })
  if (file !== undefined) {
    const before = perFile[file] ?? { totalMs: 0, tsgoApiMs: 0, frontSrcInclusiveMs: 0 }
    for (const key of Object.keys(own)) before[key] += own[key]
    perFile[file] = before
  }
}

const round = (value) => Math.round(value)
const sorted = Object.fromEntries(Object.entries(exclusive).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => [key, round(value)]))
process.stdout.write(
  `${JSON.stringify(
    {
      profiles,
      totalMs: round(total),
      exclusiveMs: sorted,
      inclusiveMs: Object.fromEntries(Object.entries(inclusive).map(([key, value]) => [key, round(value)])),
      tsgoApiByEntry: Object.fromEntries(
        Object.entries(byEntry)
          .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
          .slice(0, 20)
          .map(([key, value]) => [key, round(value)]),
      ),
      perFile: Object.fromEntries(Object.keys(perFile).sort().map((file) => [file, Object.fromEntries(Object.entries(perFile[file]).map(([key, value]) => [key, round(value)]))])),
    },
    null,
    2,
  )}\n`,
)
