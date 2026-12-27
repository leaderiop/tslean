import { execFileSync } from "node:child_process"
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { ZONES, ZONE_ENV, offsetTable, outsideDrift, tableText, zoneOf } from "@ts-lean/drt"
import type { DrtReport } from "@ts-lean/drt"
import { translate } from "../../translate/src/index.ts"
import { runDrtCommand, parseDrtArgs } from "../src/commands/drt.ts"
import { readTsirGoldens, tsirGoldenFiles } from "../src/corpus.ts"
import { prepareWorkspace, processToolchain, readLakefile, resolveLake } from "../src/lean/index.ts"
import { CORPUS } from "../src/pipeline/layout.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-77: `ts-lean drt --zone <name>` and `--zones matrix`, the product run of a program that reads local time (realm.8,
 * spec 007 §10 *The DRT rule*). The commands run on a repository root of their own (`fixtures/apps/local.ts`, the DRT's
 * date-zones fixture, beside a program that reads no local time) and on its real `tsl-oracle`, built once. */

const REPO = resolve(import.meta.dirname, "../../..")
const HOUR = "v:apps/local.ts#hourOf"
const CLI = join(REPO, "packages/cli/src/main.ts")

const existsSync = (path: string): boolean => {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

const dirs: string[] = []
const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-zones-"))
  dirs.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
afterEach(() => {
  vi.restoreAllMocks()
})

/** An oracle that answers in the zone of `table`, whatever `TSL_ZONE` the run gives it. */
const oracleIn = (table: string): string => {
  const exe = join(temp(), "oracle")
  writeFileSync(exe, `#!/bin/sh\n${ZONE_ENV}='${table}' exec '${oracle}'\n`)
  execFileSync("chmod", ["755", exe])
  return exe
}

/** A repository root whose corpus is the one program `apps/<name>` and its goldens. */
async function rootOf(name: string, write: (file: string) => void): Promise<string> {
  const root = temp()
  mkdirSync(join(root, CORPUS.scope), { recursive: true })
  mkdirSync(join(root, CORPUS.goldens), { recursive: true })
  writeFileSync(join(root, "package.json"), `{ "type": "module" }\n`)
  write(join(root, CORPUS.scope, name))
  writeFileSync(join(root, CORPUS.tsconfig), JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "bundler", strict: true, noEmit: true, types: [] }, include: ["apps/**/*.ts"] }))
  // The codes of a recording are plain text; the front end's own type names each of them.
  const extracted = (await recorded(join(root, CORPUS.tsconfig), { root: join(root, CORPUS.sourceRoot) })) as Parameters<typeof tsirGoldenFiles>[0]
  const { files, manifest } = tsirGoldenFiles(extracted, { prefix: CORPUS.scopePrefix, source: CORPUS.source, scope: CORPUS.scope })
  for (const [file, text] of Object.entries(files)) writeFileSync(join(root, CORPUS.goldens, file), text)
  writeFileSync(join(root, CORPUS.goldens, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`)
  return root
}

let root = ""
let oracle = ""

beforeAll(async () => {
  root = await rootOf("local.ts", (file) => writeFileSync(file, readFileSync(join(REPO, "packages/drt/test/fixtures/date-zones/input.ts"), "utf8")))
  const translation = translate(readTsirGoldens(join(root, CORPUS.goldens)).modules, { root: "TslZones" })
  const dir = temp()
  expect(prepareWorkspace(dir, { repository: REPO, packageName: readLakefile(REPO).name!, root: "TslZones", proofs: null, oracle: { exe: "tsl-oracle", root: "TslZones.Oracle" } })).toBeNull()
  for (const [rel, text] of Object.entries(translation.files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  const built = processToolchain(resolveLake(), { timeoutMs: 900000 }).build(dir, ["tsl-oracle"])
  expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
  oracle = join(dir, ".lake/build/bin/tsl-oracle")
}, 1800000)

const reportAt = (dir: string): DrtReport => JSON.parse(readFileSync(join(dir, "pr.json"), "utf8")) as DrtReport

/** The command in this process, on the local-time root. */
async function drt(...argv: string[]): Promise<{ code: number; stdout: string; stderr: string; out: string }> {
  const out = join(temp(), "reports")
  const err = vi.spyOn(console, "error").mockImplementation(() => {})
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  const code = await runDrtCommand(["--root", root, "--oracle", oracle, "--cases", "40", "--out", out, ...argv])
  const text = (calls: readonly (readonly unknown[])[]): string => calls.map((c) => c.join(" ")).join("\n")
  return { code, stdout: text(log.mock.calls), stderr: text(err.mock.calls), out }
}

/** The command in a process of its own, its environment changed by `env` (`null` removes the variable). */
function cli(argv: readonly string[], env: Readonly<Record<string, string | null>>): { code: number; stderr: string } {
  const full: Record<string, string | undefined> = { ...process.env }
  for (const [key, value] of Object.entries(env)) {
    if (value === null) delete full[key]
    else full[key] = value
  }
  try {
    execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, "drt", "--root", root, ...argv], { env: full, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    return { code: 0, stderr: "" }
  } catch (failure) {
    const f = failure as { status: number; stderr: string }
    return { code: f.status, stderr: f.stderr }
  }
}

describe("the offset table of a zone (packages/drt/src/zones.ts)", () => {
  it("is derived in the zone, not in this process, and a name Node does not know is refused", async () => {
    const kathmandu = await zoneOf("Asia/Kathmandu") // Node resolves it to an alias
    expect(kathmandu.name).toBe("Asia/Kathmandu")
    expect(kathmandu.table).toMatch(/^20476000;.*:20700000$/) // LMT +5:41:16, then +5:45
    expect((await zoneOf("UTC")).table).toBe("0")
    expect((await zoneOf("America/New_York")).table).not.toBe(tableText(offsetTable()))
    await expect(zoneOf("Mars/Olympus")).rejects.toThrow(/no offset table for zone Mars\/Olympus: RangeError/)
    // `Intl` knows this spelling, but as a `TZ` Node ignores it and runs in UTC.
    await expect(zoneOf("america/new_york")).rejects.toThrow(/no offset table for zone america\/new_york: RangeError: TZ is not in force/)
  })
})

describe("ts-lean drt --zone (T-P6-77)", { timeout: 1800000 }, () => {
  it("a local-time program agrees in America/New_York, and the report records the zone; --jobs gives the same bytes", async () => {
    const one = await drt("--zone", "America/New_York")
    expect(one.stderr).toBe("")
    expect(one.code).toBe(0)
    const report = reportAt(one.out)
    expect(report).toMatchObject({ zone: "America/New_York", verdict: "pass", notRun: [], divergences: [], harness: [] })
    expect(report.totals).toMatchObject({ functions: 10, divergences: 0, harness: 0 })
    for (const f of report.functions) expect(f.ok, f.key).toBeGreaterThan(0)
    expect(one.stdout).toMatch(/zone America\/New_York \(Node [\d.]+, ICU [\d.]+, tzdata \w+\)/)
    expect(one.stdout).toContain("zone America/New_York)")
    const sharded = await drt("--zone", "America/New_York", "--jobs", "2")
    expect(sharded.code).toBe(0)
    expect(readFileSync(join(sharded.out, "pr.json"), "utf8")).toBe(readFileSync(join(one.out, "pr.json"), "utf8"))
  })

  it("an oracle in another zone's table diverges, and the replay command names the zone", async () => {
    const r = await drt("--zone", "America/New_York", "--only", HOUR, "--oracle", oracleIn((await zoneOf("Asia/Kathmandu")).table))
    expect(r.code).toBe(1)
    const report = reportAt(r.out)
    expect(report).toMatchObject({ zone: "America/New_York", verdict: "fail" })
    expect(report.divergences.map((d) => d.key)).toEqual([HOUR])
    expect(report.divergences[0]!.replay).toBe(`pnpm ts-lean drt --profile pr --seed ${report.seed} --cases 40 --only ${HOUR} --zone America/New_York`)
  })

  it("a zone whose table cannot be derived is exit 2 with its reason, not an uncaught error", async () => {
    const host = process as unknown as { execPath: string }
    const node = host.execPath
    host.execPath = "/nonexistent/node"
    try {
      const r = await drt("--zone", "UTC", "--only", HOUR)
      expect(r.code).toBe(2)
      expect(r.stderr).toMatch(/^drt: .*ENOENT/)
      expect(existsSync(r.out)).toBe(false)
    } finally {
      host.execPath = node
    }
  })

  it("--pin holds a zone's run to a report of that zone only", async () => {
    const first = await drt("--zone", "Europe/London", "--only", HOUR)
    const pin = join(first.out, "pr.json")
    expect((await drt("--zone", "Europe/London", "--only", HOUR, "--pin", pin)).code).toBe(0)
    const other = await drt("--zone", "UTC", "--only", HOUR, "--pin", pin)
    expect(other.code).toBe(2)
    expect(other.stderr).toContain("the pin is of another run: zone Europe/London, this run UTC")
    const { zone: _, ...none } = reportAt(first.out)
    expect(outsideDrift(none, reportAt(first.out))).toBe("the pin is of another run: zone none, this run Europe/London")
  })
})

describe("ts-lean drt --zones matrix (T-P6-77)", { timeout: 3600000 }, () => {
  const SPEC_ZONES = ["UTC", "America/New_York", "Europe/London", "Australia/Lord_Howe", "Asia/Kathmandu", "Pacific/Apia", "America/Sao_Paulo", "Europe/Amsterdam", "Antarctica/Troll"]

  it("runs exactly the zones of spec 007 §10, one passing report per zone", async () => {
    const spec = readFileSync(join(REPO, "spec/components/007-ownership-tier1.md"), "utf8")
    const listed = /per zone of a pinned matrix \(([^)]*)\)/.exec(spec)![1]!.split(",").map((z) => z.trim())
    expect(listed).toEqual(SPEC_ZONES)
    expect(ZONES).toEqual(SPEC_ZONES)
    const r = await drt("--zones", "matrix")
    expect(r.stderr).toBe("")
    expect(r.code).toBe(0)
    for (const zone of SPEC_ZONES) {
      expect(reportAt(join(r.out, zone)), zone).toMatchObject({ zone, verdict: "pass", divergences: [], harness: [] })
      expect(existsSync(join(r.out, zone, "divergences.json"))).toBe(true)
    }
    expect([...r.stdout.matchAll(/^drt: PASS: compared \d+ of \d+ extracted exported functions? \(seed \d+, zone (.*)\)$/gm)].map((m) => m[1])).toEqual(SPEC_ZONES)
    expect(existsSync(join(r.out, "pr.json"))).toBe(false)
  })

  it("one failing zone fails the command, and the zones after it still run", async () => {
    // An oracle that always answers in UTC agrees in the UTC run, and in Troll at every instant before 2005.
    const r = await drt("--zones", "matrix", "--only", HOUR, "--oracle", oracleIn("0"))
    expect(r.code).toBe(1)
    const verdicts = new Map(SPEC_ZONES.map((zone) => [zone, reportAt(join(r.out, zone)).verdict]))
    expect([verdicts.get("UTC"), verdicts.get("America/New_York"), verdicts.get("Europe/Amsterdam")]).toEqual(["pass", "fail", "fail"])
    expect(verdicts.size).toBe(SPEC_ZONES.length)
  })
})

describe("the zone refusals of ts-lean drt: exit 2 before the oracle is built, nothing written (T-P6-77)", { timeout: 600000 }, () => {
  // No `--oracle`, and a lake that does not exist: a run that got as far as the build would say so.
  const refused = (argv: readonly string[], env: Readonly<Record<string, string | null>>): string => {
    const out = join(temp(), "reports")
    const r = cli([...argv, "--out", out], { TSL_LAKE: "/nonexistent/lake", ...env })
    expect(r.code, r.stderr).toBe(2)
    expect(r.stderr).not.toMatch(/^\s+at /m) // a message, not an uncaught error
    expect(existsSync(out)).toBe(false)
    return r.stderr
  }

  it("a local-time program with no zone on a host outside UTC, or with TSL_ZONE set; --jobs and --shard too", () => {
    const berlin = { TZ: "Europe/Berlin", [ZONE_ENV]: null }
    for (const extra of [[], ["--jobs", "2"], ["--shard", "0/2"]]) {
      expect(refused(extra, berlin)).toMatch(/^drt: v:apps\/local\.ts#\w+ reads local time \(realm\.8\) and the run states no zone: .* Europe\/Berlin; .*ts-lean drt --zone <name>/)
    }
    expect(refused([], { TZ: "UTC", [ZONE_ENV]: "0" })).toMatch(/^drt: .* the run states no zone, but TSL_ZONE is set/)
    // In UTC the same command is admitted: it reaches the missing lake.
    expect(refused([], { TZ: "UTC", [ZONE_ENV]: null })).toMatch(/^drt: the Lean toolchain is missing/)
  })

  it("a shard whose process is not in its zone", () => {
    expect(refused(["--zone", "Europe/London", "--shard", "0/1"], { TZ: "UTC", [ZONE_ENV]: "0" })).toMatch(/^drt: a run in zone Europe\/London must run in a process whose TZ is Europe\/London \(TZ is UTC\)/)
    expect(refused(["--zone", "Europe/London", "--shard", "0/1"], { TZ: "Europe/London", [ZONE_ENV]: "0" })).toMatch(/must run in a process whose TSL_ZONE is its offset table/)
  })

  it("--zone and --zones for a program that reads no local time", async () => {
    const plain = await rootOf("plain.ts", (file) => writeFileSync(file, "export const twice = (n: number): number => n * 2\n"))
    expect(refused(["--root", plain, "--zone", "UTC"], {})).toMatch(/^drt: --zone: the program reads no local time/)
    expect(refused(["--root", plain, "--zones", "matrix"], {})).toMatch(/^drt: --zones: the program reads no local time/)
    // Without the option it runs in any zone.
    expect(refused(["--root", plain], { TZ: "Europe/Berlin" })).toMatch(/^drt: the Lean toolchain is missing/)
  })

  it("arguments: a zone of the matrix, `matrix`, and no --zones with --zone, --pin or --shard", () => {
    expect(parseDrtArgs([])).toMatchObject({ zone: null, zones: false })
    expect(parseDrtArgs(["--zone", "Pacific/Apia"])).toMatchObject({ zone: "Pacific/Apia", zones: false })
    expect(parseDrtArgs(["--zones", "matrix"])).toMatchObject({ zone: null, zones: true })
    for (const argv of [["--zone"], ["--zone", "Europe/Berlin"], ["--zone", "utc"]]) expect(parseDrtArgs(argv), argv.join(" ")).toMatch(/^--zone needs a zone of the matrix: UTC, America\/New_York/)
    for (const argv of [["--zones"], ["--zones", "all"]]) expect(parseDrtArgs(argv), argv.join(" ")).toMatch(/^--zones must be matrix/)
    expect(parseDrtArgs(["--zones", "matrix", "--zone", "UTC"])).toMatch(/--zone exclude each other/)
    expect(parseDrtArgs(["--zones", "matrix", "--pin", "p.json"])).toMatch(/--pin is one report/)
    expect(parseDrtArgs(["--zones", "matrix", "--shard", "0/2"])).toMatch(/--shard exclude each other/)
  })
})
