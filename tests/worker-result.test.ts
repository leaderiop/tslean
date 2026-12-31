import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { tsirGoldenFiles } from "../packages/cli/src/corpus.ts"
import { NO_RESULT_EXIT } from "../packages/cli/src/pipeline/defects.ts"
import { SCHEMA_VERSION, withContentHash } from "../packages/tsir/src/index.ts"
import { degradedOf, verdictOf } from "../scripts/check-steps/71-census-freshness.mjs"
import { WorkerStopped, requireEnded, workerResult } from "../scripts/lib/worker-result.mjs"
import { runGeneralityCensus } from "../scripts/tsl-census-generality.mjs"
import { runCommand } from "./support/run-command.mjs"

/**
 * T-P6-446: a census worker is judged by its exit code and its result, never by a line on stderr. `context canceled`, which the TypeScript
 * server writes at the end of good runs too, made a good module `extraction-failed`, and so did a kill or the time limit.
 */

const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname.replace(/\/$/, ""))
const scratch = mkdtempSync(path.join(tmpdir(), "tsl-worker-result-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const FULL = JSON.stringify({ relFile: "a.ts", hasModule: true, outcomes: [] })
/** A real child process that runs `code`. */
const child = (code: string, { timeout = 100_000, maxBuffer }: { readonly timeout?: number; readonly maxBuffer?: number } = {}) => spawnSync(process.execPath, ["-e", code], { encoding: "utf8", maxBuffer, timeout, killSignal: "SIGKILL" })
const say = (text: string): string => `process.stdout.write(${JSON.stringify(text)});`
/** What the judgement says of a child: its result, `failed`, or the message of the stop. */
function judged(run: ReturnType<typeof child>, limitMs?: number): string {
  try {
    const { result, log } = workerResult(run, "a.ts", limitMs)
    return result === null ? `failed: ${log}` : JSON.stringify(result)
  } catch (error) {
    if (!(error instanceof WorkerStopped)) throw error
    return `stopped: ${error.message}`
  }
}

describe("the judgement of a worker", () => {
  it("a whole result with exit code 0 is good, whatever stderr holds", () => {
    for (const line of ["context canceled", "panic: x", "name mismatch for response"]) expect(judged(child(`console.error(${JSON.stringify(line)});${say(`${FULL}\n`)}`))).toBe(FULL)
  })

  it("a worker that ends by itself with another exit code is a failed extraction, and the log has the code and the stderr", () => {
    expect(judged(child(`console.error("Error: one\\ntwo"); process.exitCode = 1; ${say(FULL)}`))).toBe("failed: exit code 1, signal none, stderr:\n    Error: one\n    two")
  })

  it("a signal, the memory, the time limit and a full buffer are stops, each by its name", () => {
    expect(judged(child(`${say(FULL)} process.kill(process.pid, "SIGKILL")`))).toBe("stopped: a.ts: ended by SIGKILL (the kernel sends it when memory runs out); exit code none, signal SIGKILL, stderr empty")
    expect(judged(child("process.exit(137)"))).toContain("stopped: a.ts: ended by SIGKILL")
    expect(judged(child("process.abort()"))).toContain("stopped: a.ts: ended by SIGABRT (node sends it when its heap is full)")
    expect(judged(child(`${say(FULL)} setInterval(() => {}, 1000)`, { timeout: 300 }), 300)).toContain("stopped: a.ts: ended by the time limit of 0.3 s")
    expect(judged(child(say("x".repeat(5000)), { maxBuffer: 1000 }))).toContain("stopped: a.ts: ended because its output passed the limit of the buffer")
    expect(judged(spawnSync("/no/such/program", [], { encoding: "utf8", timeout: 100_000, killSignal: "SIGKILL" }))).toContain("stopped: a.ts: not run: spawnSync /no/such/program ENOENT")
  })

  it("exit code 0 with no result, a part of one, or that of another module is a stop", () => {
    for (const text of ["", "\n", FULL.slice(0, -1), `${FULL}${FULL}`, FULL.replace("a.ts", "b.ts"), FULL.replace("true", "false"), FULL.replace("[]", "null"), "null"])
      expect(judged(child(say(text))), text).toContain("stopped: a.ts: exit code 0 without a whole result")
  })

  it("requireEnded lets each exit code of a program pass", () => {
    for (const code of [0, 1, 2, 4]) expect(() => requireEnded(child(`process.exit(${code})`), "x")).not.toThrow()
  })
})

/** The ids of the stand-ins for the TypeScript server, one on a line. */
const started = path.join(scratch, "servers")
const alive = (pid: number): boolean => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

/** The real census in a repository of its own, whose front end is a stand-in that does what the name of the module says. Its server is one
 * too, and ends as the real one does when its input closes, so also after a worker that was killed: what traces a test file
 * (`scripts/test-record.mjs`) waits for every process that the file started, and one that stays makes it wait for ever. */
function census(...names: readonly string[]) {
  const dir = mkdtempSync(path.join(scratch, "repo-"))
  const write = (rel: string, text: string): void => {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    writeFileSync(path.join(dir, rel), text)
  }
  mkdirSync(path.join(dir, "scripts", "lib"), { recursive: true })
  for (const file of ["tsl-census.mjs", "lib/handed-over.mjs", "lib/qadi-snapshot.mjs", "lib/worker-result.mjs"]) cpSync(path.join(REPO, "scripts", file), path.join(dir, "scripts", file))
  write("package.json", '{ "type": "module" }')
  write("src/extract.ts", "export const extractCensus = () => ({ summary: { declared: 1, extracted: 1 } })\n")
  write(
    "packages/front/src/extract.ts",
    `import { spawn } from "node:child_process"
import { appendFileSync } from "node:fs"
export async function extractProgram(_tsconfig: string, { onlyModule }: { onlyModule: string }) {
  const kind = onlyModule.replace(/.*\\/|\\.ts$/g, "")
  // \`serverExits\` ends as the real server does on SIGTERM: with an exit code, and the code sees no signal.
  const server = spawn(process.execPath, ["-e", kind === "serverExits" ? "process.exit(1)" : "process.stdin.resume().on('end', () => process.exit())"], { stdio: ["pipe", "ignore", "ignore"] })
  server.unref()
  server.stdin.unref()
  appendFileSync(${JSON.stringify(started)}, server.pid + "\\n")
  if (kind === "line") console.error("context canceled")
  if (kind === "killed") process.kill(process.pid, "SIGKILL")
  if (kind === "empty") process.exit(0)
  if (kind.startsWith("server") && kind !== "serverExits") process.kill(server.pid!, "SIGKILL")
  // As the front end closes it (T-P6-602), and also a server that is dead by then: nobody has read its end yet.
  if (!kind.startsWith("server") || kind === "serverEnds") server.kill("SIGKILL")
  if (kind === "serverEnds" || kind === "serverExits") throw Object.assign(new Error("the server ended"), { name: "CheckerEndedError" })
  if (kind === "fails" || kind === "serverThrows") throw new Error("the extraction of " + kind)
  return { program: { typescriptVersion: "7", modules: [{ path: onlyModule }] }, outcomes: [{ decl: "v:x", status: "extracted", codes: [] }] }
}
`,
  )
  write("qadi/packages/core/tsconfig.src.json", "{}")
  write("qadi/tsconfig.base.json", "{}")
  for (const name of names) write(`qadi/packages/core/src/${name}.ts`, "export const x = 1\n")
  const out = path.join(dir, "out.json")
  const run = runCommand(process.execPath, ["--experimental-strip-types", path.join(dir, "scripts", "tsl-census.mjs"), "--out", out], {
    env: { ...process.env, TMPDIR: dir, GIT_CEILING_DIRECTORIES: scratch, QADI_SRC: path.join(dir, "qadi/packages/core/src") },
  })
  return { ...run, written: existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : null }
}

describe("tsl-census.mjs", () => {
  afterEach(async () => {
    const servers = readFileSync(started, "utf8").trim().split("\n").map(Number)
    rmSync(started)
    try {
      await vi.waitFor(() => expect(servers.filter(alive), "a stand-in for the server outlives its worker").toEqual([]), { timeout: 5000 })
    } finally {
      for (const pid of servers.filter(alive)) process.kill(pid, "SIGKILL")
    }
  })

  it("a good run with the line of the server is a good module; a failed extraction is a row with its log, and the census ends with 1", () => {
    expect(census("good", "line").code).toBe(0)
    const run = census("fails", "good", "line")
    expect(run.code, run.stderr).toBe(1)
    expect(run.written.modules.map((m: { source: string; extracted: number | null; panic?: string }) => [m.source, m.extracted, m.panic])).toEqual([
      ["fails.ts", null, "extraction-failed"],
      ["good.ts", 1, undefined],
      ["line.ts", 1, undefined],
    ])
    expect(run.stdout).toMatch(/fails\.ts degraded \(extraction-failed\): exit code 1, signal none, stderr:\n[^]*Error: the extraction of fails/)
    // Check-step 71 prints this and not the rest of what the census says.
    const degraded = degradedOf(run.stdout)
    expect(degraded[0]).toMatch(/fails\.ts degraded \(extraction-failed\): exit code 1/)
    expect(degraded.some((line) => line.trim() === "Error: the extraction of fails")).toBe(true)
    expect(degraded.slice(1).every((line) => line.startsWith("    "))).toBe(true)
    // The step is red for it, though the committed file had the same row (T-P6-684).
    const text = JSON.stringify(run.written)
    expect(verdictOf(text, { replay: run.written, replayText: text })).toBe("lost")
    expect(["same", "other"].map((replayText) => verdictOf("same", { replay: { summary: { panicTotal: 0 } }, replayText }))).toEqual(["fresh", "old"])
  })

  // `serverMisses`: the front end contains a failed query, so a killed server can leave answers that look whole.
  it.each([
    ["killed", "ended by SIGKILL"],
    ["serverThrows", "ended by SIGKILL"],
    ["serverMisses", "ended by SIGKILL"],
    ["serverEnds", "ended by SIGKILL"],
    ["serverExits", "its TypeScript server ended before the work was done"],
    ["empty", "exit code 0 without a whole result"],
  ])("a worker that gives no answer (%s) stops the census: the module, the cause, and no file", (name, cause) => {
    const run = census("good", name)
    expect([run.code, run.written], run.stderr).toEqual([1, null])
    expect(run.stderr).toContain(`tsl-census: stopped, no file written: packages/core/src/${name}.ts: ${cause}`)
    if (cause === "ended by SIGKILL" && name !== "killed") expect(run.stderr).toContain("the TypeScript server was ended by SIGKILL")
    expect(run.stdout).not.toContain("degraded")
  })
})

/** T-P6-625: `extract` and `verify` end with a code of their own when their server was ended, and that made a library look worse than it is. */
describe("tsl-census.mjs --corpus generality", () => {
  const LIBRARY = "std-semver@f834d02" // It is scored, so it is verified too.
  const OUTCOME = { decl: "t:a.ts#T", status: "typeOnly", codes: [], span: { file: "a.ts", start: 0, end: 1, line: 1, col: 1 } }
  const EXTRACTED = `${JSON.stringify({ outcomes: [OUTCOME], diagnostics: [] })}\nextract: 1 declaration`
  /** What the stand-in for a command does: it prints, writes its files and ends with this code. */
  type Answer = { readonly code: number; readonly stdout?: string; readonly stderr?: string }

  /** The real census of one library, whose commands are stand-ins with these answers. Without an answer the command must not run. */
  async function generality(answers: { readonly extract: Answer; readonly verify?: Answer; readonly compare?: Answer }) {
    const root = mkdtempSync(path.join(scratch, "generality-"))
    const write = (rel: string, text: string, mode?: number): void => {
      mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
      writeFileSync(path.join(root, rel), text, { mode })
    }
    const program = withContentHash({ schemaVersion: SCHEMA_VERSION, project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7" }, dependencies: {}, modules: [], diagnostics: [] })
    const { files } = tsirGoldenFiles({ program, outcomes: [], realmReliances: [] }, { prefix: "", source: "x", scope: "." })
    write(`fixtures/generality/${LIBRARY}/tsconfig.ts-lean.json`, "{}")
    write(`fixtures/generality/${LIBRARY}/a.ts`, "export type T = 1\n")
    write("node_modules/.bin/tsc", "#!/bin/sh\n", 0o755)
    // What says whether the score is valid (T-P6-320): the list of the two suites, and the plan with gate 0.
    write("packages/translate/test/fixtures/unsound-programs/expected-failures.json", "{}")
    write(".plan/phases/P6/tasks/T-P6-316.md", "---\nid: T-P6-316\nstatus: todo\n---\n")
    write("package.json", '{ "type": "module" }')
    write(
      "packages/cli/src/main.ts",
      `import { mkdirSync, writeFileSync } from "node:fs"
const [command, ...args] = process.argv.slice(2)
const { code, stdout = "", stderr = "" } = (${JSON.stringify(answers)} as any)[command!]
if (command === "extract") {
  const out = args[args.indexOf("--out") + 1]!
  mkdirSync(out, { recursive: true })
  for (const [name, text] of Object.entries(${JSON.stringify(files)})) writeFileSync(out + "/" + name, text as string)
}
if (command === "verify" && code === 0) {
  const workspace = args[args.indexOf("--workspace") + 1]!
  mkdirSync(workspace + "/tsir", { recursive: true })
  writeFileSync(workspace + "/tsir/manifest.json", '{ "refused": [], "typeSpans": [] }')
  writeFileSync(args[args.indexOf("--report") + 1]!, '{ "declarations": [] }')
}
process.stdout.write(stdout)
process.stderr.write(stderr)
process.exitCode = code
`,
    )
    write("scripts/tsl-census-against-node.mjs", `const { code, stderr = "" } = ${JSON.stringify(answers.compare ?? null)}\nprocess.stderr.write(stderr)\nprocess.exitCode = code\n`)
    const said: string[] = []
    const spies = (["log", "error"] as const).map((way) => vi.spyOn(console, way).mockImplementation((line) => void said.push(String(line))))
    try {
      const code = await runGeneralityCensus({ repoRoot: root, check: false })
      const file = path.join(root, ".reports/tsl/census/generality/census.json")
      return { code, said: said.join("\n"), row: existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).libraries[0] : null }
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  }

  const ENDED: Answer = { code: NO_RESULT_EXIT, stderr: "error: no result: the TypeScript process was ended" }
  it.each([
    ["extract", { extract: ENDED }],
    ["verify", { extract: { code: 0, stdout: EXTRACTED }, verify: ENDED }],
    ["compared with Node", { extract: { code: 0, stdout: EXTRACTED }, verify: { code: 0 }, compare: ENDED }],
  ] as const)("a server that was ended under `%s` stops the census: the library, the cause, and no file", async (command, answers) => {
    const { code, said, row } = await generality(answers)
    expect([code, row], said).toEqual([1, null])
    expect(said).toContain(`tsl-census --corpus generality: stopped, no file written: ${LIBRARY}, ${command}: its TypeScript server ended before the work was done; exit code 5, signal none, stderr:\n    error: no result`)
  })

  it("a refused project stays a row, and so does a library that verify gives no report of", async () => {
    const refused = await generality({ extract: { code: 2, stdout: JSON.stringify({ projectErrors: [{ code: "TSL-E001" }] }) } })
    expect(refused.row, refused.said).toMatchObject({ name: LIBRARY, problem: "project refused by extract (exit 2)" })
    const unverified = await generality({ extract: { code: 0, stdout: EXTRACTED }, verify: { code: 2, stderr: "no lake" } })
    expect(unverified.row, unverified.said).toMatchObject({ name: LIBRARY, problem: null, declarations: 1, typeOnly: 1, tslC3: null })
  })

  // T-P6-671. The script is the real one; the comparison and the zones are stand-ins, and what each does goes by the zone of its process.
  it.each<[string, string, string, number, string]>([
    ["the server ends in the run in UTC", "throw new NoResult('ended')", "return RESULT", NO_RESULT_EXIT, "ended"],
    ["the server ends in the run of a zone", "return RESULT", "throw new NoResult('ended')", NO_RESULT_EXIT, "in Europe/Paris: its TypeScript server ended before the work was done"],
    ["the run of a zone is killed", "return RESULT", "process.kill(process.pid, 'SIGKILL'); await new Promise(() => setInterval(() => {}, 1000))", NO_RESULT_EXIT, "in Europe/Paris: ended by SIGKILL"],
    ["any other error in UTC", "throw new Error('a defect')", "return RESULT", 1, "a defect"],
    ["any other error in a zone", "return RESULT", "throw new Error('a defect')", 1, "in Europe/Paris: a defect"],
    ["none", "return RESULT", "return RESULT", 0, ""],
  ])("the exit code of the comparison with Node: %s", (_, utc, zone, expected, cause) => {
    const root = mkdtempSync(path.join(scratch, "against-node-"))
    const write = (rel: string, text: string): void => {
      mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
      writeFileSync(path.join(root, rel), text)
    }
    for (const file of ["scripts/tsl-census-against-node.mjs", "scripts/lib/handed-over.mjs", "scripts/lib/worker-result.mjs"]) cpSync(path.join(REPO, file), path.join(root, file))
    write("package.json", '{ "type": "module" }')
    write("packages/cli/src/pipeline/defects.ts", `export class NoResult extends Error {}\nexport const NO_RESULT_EXIT = ${NO_RESULT_EXIT}\n`)
    write("packages/drt/src/index.ts", 'export const ZONE_ENV = "TSL_ZONE"\nexport const zoneOf = async (name: string) => ({ name, table: "0" })\n')
    write("packages/cli/src/pipeline/against-node.ts", `import { NoResult } from "./defects.ts"
const RESULT = { readsLocalTime: true, declarations: [], trouble: [] }
export async function compareProjectWithNode() {
  if (process.env.TZ === "UTC") { ${utc} } else { ${zone} }
}
void NoResult
`)
    const out = path.join(root, "out.json")
    const run = runCommand(process.execPath, ["--experimental-strip-types", "--no-warnings", path.join(root, "scripts/tsl-census-against-node.mjs"), "tsconfig.json", out], { cwd: root, env: { ...process.env, TZ: "UTC" } })
    expect([run.code, existsSync(out)], run.stderr).toEqual([expected, expected === 0])
    expect(run.stderr).toContain(cause)
  })
})
