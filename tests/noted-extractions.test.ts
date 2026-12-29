import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { askedOf, canonicalText, noteInto, readNotes, withoutPlaceInHash } from "../scripts/lib/noted-extractions.mjs"
import { buildTracer, readLog, runAlone, testFiles, withScratch } from "../scripts/lib/test-record.mjs"
import { outputOf } from "./support/run-command.mjs"

/**
 * T-P6-520: the extractions of a run are noted, and what is noted can stand for them. The danger is a run that saw more of the front end than its
 * notes say, so each row leaves something out and expects that there is no answer.
 */
vi.setConfig({ testTimeout: 120_000 })

const REPO = path.resolve(import.meta.dirname, "..")
const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "tsl-noted-")))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

interface Event {
  readonly serves?: true
  readonly loaded?: true
  readonly broken?: true
  readonly ask?: number
  readonly answer?: number
  readonly ms?: number
  readonly none?: string
  readonly name?: string
  readonly hash?: string
  readonly request?: { readonly door: string; readonly options: object; readonly program?: { readonly files: Record<string, string> } }
}

const requested = (n: number, name = `p${n}`, hash = "h", ms = 10): Event[] => [{ ask: n }, { answer: n, ms, name, hash, request: { door: "extractTypeValid", options: {} } }]
const one = (...events: Event[]) => new Map([["7", [[{ loaded: true } as Event, ...events]]]])
const SEVEN = new Set(["7"])

describe("what a record keeps of the notes", () => {
  it("each program once, with what it gave; nothing when the front end was not loaded", () => {
    expect(askedOf(one(...requested(0), ...requested(1), ...requested(2, "p0")), SEVEN, 1000)).toMatchObject({ ms: 30, requests: [{ name: "p0", hash: "h" }, { name: "p1", hash: "h" }] })
    expect(askedOf(new Map(), new Set(), 1000)).toBeNull()
  })

  it("nothing of a run in which a process opened the front end and made no notes, or did not say that it was loaded", () => {
    const said = { none: "a process opened the front end and made no notes" }
    expect(askedOf(one(...requested(0)), new Set(["7", "8"]), 1000)).toEqual(said)
    expect(askedOf(new Map([["7", [requested(0)]]]), SEVEN, 1000)).toEqual(said)
    // The tracer could not read the number of the process.
    expect(askedOf(one(...requested(0)), new Set([""]), 1000)).toEqual(said)
  })

  it("what vitest's own process opened is for a worker, and one of them has to have loaded it", () => {
    const [both, serves] = [new Set(["7", "8"]), [[{ serves: true } as Event]]]
    const worker = [[{ loaded: true } as Event, ...requested(0)]]
    expect(askedOf(new Map([["7", serves], ["8", worker]]), both, 1000)).toMatchObject({ requests: [{ name: "p0" }] })
    expect(askedOf(new Map([["7", serves], ["8", worker]]), SEVEN, 1000)).toMatchObject({ requests: [{ name: "p0" }] })
    const said = { none: "a process opened the front end and made no notes" }
    expect(askedOf(new Map([["7", serves]]), SEVEN, 1000)).toEqual(said)
    expect(askedOf(new Map([["7", serves], ["9", worker]]), both, 1000)).toEqual(said)
    expect(askedOf(new Map([["7", [[]]], ["8", worker]]), both, 1000)).toEqual(said)
  })

  it("nothing when a request has no answer, in whatever thread it was", () => {
    expect(askedOf(one(...requested(0), { ask: 1 }), SEVEN, 1000)).toEqual({ none: "an extraction was interrupted" })
    // Each thread counts its requests from 0: the answer of one is none for the other.
    const threads = new Map([["7", [[{ loaded: true } as Event, ...requested(0)], [{ loaded: true } as Event, { ask: 0 }]]]])
    expect(askedOf(threads, SEVEN, 1000)).toEqual({ none: "an extraction was interrupted" })
  })

  it("nothing when two requests of a thread have one number: the second would hide the first, also one that was interrupted", () => {
    const said = { none: "two extractions have one number" }
    expect(askedOf(one(...requested(0, "p"), ...requested(0, "q")), SEVEN, 1000)).toEqual(said)
    expect(askedOf(one({ ask: 0 }, ...requested(0, "q")), SEVEN, 1000)).toEqual(said)
  })

  it("nothing when a request cannot be made again, or gave two results", () => {
    expect(askedOf(one({ ask: 0 }, { answer: 0, ms: 1, none: "why" }), SEVEN, 1000)).toEqual({ none: "why" })
    expect(askedOf(one(...requested(0, "p", "a"), ...requested(1, "p", "b")), SEVEN, 1000)).toEqual({ none: "one program was extracted twice with different results" })
  })

  it("nothing when the extractions took half of the run or more, or no time is noted", () => {
    const most = { none: "the extractions are most of the run" }
    expect(askedOf(one(...requested(0, "p", "h", 499)), SEVEN, 1000)).toMatchObject({ ms: 499 })
    expect(askedOf(one(...requested(0, "p", "h", 500)), SEVEN, 1000)).toEqual(most)
    expect(askedOf(one({ ask: 0 }, { answer: 0, name: "p", hash: "h" }), SEVEN, 1000)).toEqual(most)
  })

  it("nothing when a process was ended in the middle of a line, wherever the line ends", () => {
    const whole = `${[{ loaded: true }, ...requested(0)].map((event) => JSON.stringify(event)).join("\n")}\n`
    const folder = path.join(dir, "cut")
    for (let end = 0; end < whole.length; end++) {
      rmSync(folder, { recursive: true, force: true })
      mkdirSync(folder)
      writeFileSync(path.join(folder, "7-0.jsonl"), whole.slice(0, end))
      const asked = askedOf(readNotes(folder), SEVEN, 1000)
      // Whole up to a line that says it all: nothing had been asked yet.
      if (end === whole.indexOf("\n") + 1) expect(asked).toEqual({ ms: 0, requests: [] })
      else expect(asked, whole.slice(0, end)).toEqual({ none: expect.any(String) })
    }
    appendFileSync(path.join(folder, "7-0.jsonl"), whole.slice(-1))
    expect(askedOf(readNotes(folder), SEVEN, 1000)).toMatchObject({ requests: [{ name: "p0" }] })
  })
})

describe("the text of a result", () => {
  it("tells apart whatever a test can tell apart", () => {
    const shared = { a: 1 }
    const values = [{}, { a: undefined }, { a: null }, { a: 0 }, { a: -0 }, { a: Number.NaN }, { a: "0" }, { a: 0n }, { a: [] }, { a: {} }, { a: [undefined] }, { a: new Array(1) }, { a: 1, b: 2 }, { b: 2, a: 1 }, [shared, shared], [{ a: 1 }, { a: 1 }], Object.create(null)]
    const texts = values.map((value) => canonicalText(value))
    expect(new Set(texts).size).toBe(values.length)
    expect(canonicalText({ a: [1, "x"], b: { c: true } })).toBe(canonicalText({ a: [1, "x"], b: { c: true } }))
  })

  it("tells a map and a set from every other value with the same content, and one order of their entries from another (T-P6-667)", () => {
    const [x, y] = [{ a: 1 }, { a: 1 }]
    const values: readonly unknown[] = [
      {}, [], new Map(), new Set(), "Map()", "Set()", { a: 1 }, [["a", 1]], ["a"], ["a", 1], new Map([["a", 1]]), new Set(["a"]), new Set([["a", 1]]), new Set(["a", 1]), new Set([1, "a"]), { 0: "a" }, new Map([[0, "a"]]), new Map([["0", "a"]]),
      new Map([["a", 1], ["b", 2]]), new Map([["b", 2], ["a", 1]]), new Map([["a", undefined]]), new Map([["a", new Map([["b", 2]])]]), new Map([["a", { b: 2 }]]), new Map([["a=>1,b", 2]]),
      new Map([["k", x], ["l", x]]), new Map([["k", x], ["l", y]]), new Map([[x, x]]), new Map([[x, y]]), new Set([x, y]), [x, new Set([x])], [x, new Set([y])],
    ]
    expect(new Set(values.map((value) => canonicalText(value))).size).toBe(values.length)
    const listed = (): unknown => ({ exports: new Map([["a.ts", new Map([["f", "g"]])]]), plain: new Set(["t:a.ts#A"]) })
    expect(canonicalText(listed())).toBe(canonicalText(listed()))
    expect(canonicalText(new Map([["/here/a.ts", new Set(["/here/b.ts"])]]), (text) => text.replace("/here", "<root>"))).toBe('Map("<root>/a.ts"=>Set("<root>/b.ts"))')
  })

  it("ends with an object that holds itself", () => {
    const loop: { self?: unknown } = {}
    loop.self = loop
    expect(canonicalText(loop)).toBe('{"self":#0}')
    const map = new Map<string, unknown>()
    const set = new Set<unknown>([map])
    map.set("own", map).set("set", set)
    expect(canonicalText(map)).toBe('Map("own"=>#0,"set"=>Set(#0))')
  })

  it.each<[string, unknown]>([
    ["a function", { f: () => 1 }],
    ["a class that is a map", { m: new (class Own extends Map {})() }],
    ["a class that is a set", new Set([new (class Own extends Set {})()])],
    ["a map with a key of its own", Object.assign(new Map(), { own: 1 })],
    ["a set with a hidden key", Object.defineProperty(new Set(), "own", { value: 1 })],
    ["a map with a key of its own that is a symbol", Object.assign(new Map(), { [Symbol("s")]: 1 })],
    ["a weak map", { m: new WeakMap() }],
    ["a function in a map", new Map([["f", () => 1]])],
    ["a date that is a key", new Map([[new Date(0), 1]])],
    ["a class in a set", new Set([new (class Own {})()])],
    ["a class", new (class Own {})()],
    ["a date", { d: new Date(0) }],
    ["a symbol", { s: Symbol("s") }],
    ["a key that is a symbol", { [Symbol("s")]: 1 }],
    ["a value that is made when it is read", { get late() { return 1 } }],
    ["a hidden key", Object.defineProperty({}, "hidden", { value: 1 })],
  ])("is none for %s", (_, value) => {
    expect(() => canonicalText(value)).toThrow("its result holds")
  })
})

describe("the notes of the front end", () => {
  let runs = 0
  /** Runs `body` in a process of its own, with a program in `at`, and gives its notes, also when the process ends badly. */
  function noted(body: string, source = "export function f(x: number): number { return x + 1 }\n", strict = true): Event[] {
    const at = path.join(dir, `run-${runs++}`)
    const notes = path.join(at, "notes")
    const program = path.join(at, "program")
    mkdirSync(notes, { recursive: true })
    mkdirSync(program)
    writeFileSync(path.join(program, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict, types: [] }, files: ["a.ts"] }))
    writeFileSync(path.join(program, "a.ts"), source)
    const text = `
      import { writeFileSync } from "node:fs"
      const { extractProgram, extractTypeValid } = await import(${JSON.stringify(path.join(REPO, "packages/front/src/extract.ts"))})
      const root = ${JSON.stringify(program)}
      ${body}`
    writeFileSync(path.join(at, "body.mjs"), text)
    try {
      outputOf(process.execPath, [path.join(at, "body.mjs")], { cwd: REPO, env: { ...process.env, TMPDIR: at, NODE_OPTIONS: noteInto(notes) } })
    } catch (error) {
      if (!body.includes("SIGKILL")) throw error
    }
    return [...readNotes(notes).values()].flat(2) as Event[]
  }
  const answers = (events: readonly Event[]) => events.filter((event) => event.answer !== undefined)

  it("hold a program that a test wrote, with its files, each door and its options", () => {
    const events = noted(`
      await extractTypeValid("tsconfig.json", { repoRoot: root })
      await extractTypeValid("tsconfig.json", { repoRoot: root })
      await extractTypeValid("tsconfig.json", { repoRoot: root, schemaDomains: true })
      await extractProgram("tsconfig.json", { repoRoot: root })
      await extractProgram("tsconfig.json", { repoRoot: root, onlyModule: "a.ts" })`)
    expect(events[0]).toEqual({ loaded: true })
    const all = answers(events)
    expect(all.map((event) => event.none)).toEqual([undefined, undefined, undefined, undefined, undefined])
    expect(Object.keys(all[0]!.request!.program!.files).sort()).toEqual(["a.ts", "tsconfig.json"])
    expect(all[1]).toMatchObject({ name: all[0]!.name, hash: all[0]!.hash })
    expect(new Set(all.map((event) => event.name)).size).toBe(4)
    expect(all[2]!.hash, "the schema domains are a part of the result").not.toBe(all[0]!.hash)
    expect(JSON.stringify(all)).not.toContain(dir)
  })

  it("count the requests of a thread that loads the front end twice, as after `vi.resetModules()`", () => {
    const events = noted(`
      await extractTypeValid("tsconfig.json", { repoRoot: root })
      const again = await import(${JSON.stringify(path.join(REPO, "packages/front/src/extract.ts"))} + "?second")
      writeFileSync(root + "/a.ts", "export const other = 1\\n")
      await again.extractTypeValid("tsconfig.json", { repoRoot: root })`)
    expect(events.filter((event) => event.loaded).length).toBe(2)
    expect(events.map((event) => event.ask).filter((ask) => ask !== undefined)).toEqual([0, 1])
    expect(askedOf(new Map([["7", [events]]]), SEVEN, 1e9)).toHaveProperty("requests.length", 2)
  })

  it.runIf(process.platform === "linux")("are kept by a test of this repository that imports the front end itself, from the process that runs it", async () => {
    const file = "packages/smt/test/exponentiation.test.ts"
    const settings = (await testFiles(REPO)).get(file)!
    const run = await withScratch(REPO, () => runAlone({ root: REPO, file, settings, tracer: buildTracer(dir) }))
    expect(run.green, run.output).toBe(true)
    const { loading } = readLog(run.log!, { root: REPO, own: [run.own], gitFolders: [], tools: [] })
    const says = (what: "serves" | "loaded" | "answer") => [...run.notes!].filter(([, threads]) => (threads as Event[][]).flat().some((event) => event[what] !== undefined)).map(([pid]) => pid)
    // Vitest reads the modules in one process and runs the test in another.
    expect(says("serves")).toHaveLength(1)
    expect(says("loaded")).toHaveLength(1)
    expect(says("answer")).toEqual(says("loaded"))
    expect(says("loaded")).not.toEqual(says("serves"))
    const asked = askedOf(run.notes!, loading!, 1e9)
    expect(asked).toMatchObject({ requests: [{ hash: expect.stringMatching(/^[0-9a-f]{64}$/) }] })
  })

  it("have another name for another program, and another hash for another result", () => {
    const [before] = answers(noted(`await extractTypeValid("tsconfig.json", { repoRoot: root })`))
    const [after] = answers(noted(`await extractTypeValid("tsconfig.json", { repoRoot: root })`, "export function f(x: number): number { return x + 2 }\n"))
    expect(after!.name).not.toBe(before!.name)
    expect(after!.hash).not.toBe(before!.hash)
  })

  it("are the same for one program in two folders, also when its configuration is given by its whole path, which its content hash covers", () => {
    const [here, there] = [1, 2].map(() => answers(noted(`await extractProgram(root + "/tsconfig.json", { repoRoot: root })`))[0]!)
    expect(here!.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(there).toMatchObject({ name: here!.name, hash: here!.hash })
    const [one, other] = ["a".repeat(64), "b".repeat(64)]
    const say = (hash: string) => withoutPlaceInHash((text: string) => `${text}!`, { contentHash: one }, () => hash)(`1 ${one}`)
    expect([say(one), say(other)], "a hash that is not that of the rest stays").toEqual(["1 <the content hash>!", `1 ${one}!`])
  })

  it("hold a refusal with its text and place", () => {
    const refused = `await extractTypeValid("tsconfig.json", { repoRoot: root }).catch(() => {})`
    const [text] = answers(noted(refused, 'export const f: number = "x"\n'))
    const [place] = answers(noted(refused, '\nexport const f: number = "x"\n'))
    expect(text!.none ?? place!.none).toBeUndefined()
    expect(place!.hash).not.toBe(text!.hash)
  })

  it.each<[string, string, string]>([
    ["a callback", `await extractTypeValid("tsconfig.json", { repoRoot: root, onLoaded() {} })`, "the option onLoaded"],
    ["options that are an object", `await extractProgram("tsconfig.json", { repoRoot: root, numberInputs: { mode: "off" } })`, "the option numberInputs"],
    ["a program that changes while it is read", `await extractProgram("tsconfig.json", { repoRoot: root, get onlyModule() { writeFileSync(root + "/a.ts", "export const other = " + process.hrtime.bigint()); return undefined } })`, "changed while it ran"],
    ["a program that reads a file its name does not hold", `let reads = 0; await extractProgram("tsconfig.json", { repoRoot: root, get onlyModule() { if (++reads < 2) return undefined; writeFileSync(root + "/late.ts", "export const y = 1"); writeFileSync(root + "/a.ts", 'export { y } from "./late.ts"'); return undefined } })`, "late.ts, which its name does not hold"],
    ["a project that does not open", `await extractProgram("no-such.json", { repoRoot: root }).catch(() => {})`, ""],
  ])("say that %s cannot be asked again", (_, body, reason) => {
    const [answer] = answers(noted(body))
    expect(answer!.hash).toBeUndefined()
    expect(answer!.none).toContain(reason)
  })

  it("show a process that was killed during an extraction", () => {
    const events = noted(`
      await extractTypeValid("tsconfig.json", { repoRoot: root, onLoaded: () => process.kill(process.pid, "SIGKILL") })`)
    expect(events.filter((event) => event.ask !== undefined).length).toBe(1)
    expect(askedOf(new Map([["7", [events]]]), SEVEN, 1e9)).toEqual({ none: "an extraction was interrupted" })
  })

  it("asked again give the same answer, of a program that is gone too; a program of the repository is asked where it is", () => {
    const FIXTURE = "packages/translate/test/fixtures/alias-variant-order/tsconfig.json"
    // Most tests give the configuration by its whole path, and the result holds it as it was given.
    const [own, repository, ownWhole, repositoryWhole] = answers(noted(`await extractTypeValid("tsconfig.json", { repoRoot: root, schemaDomains: true })
      await extractTypeValid(${JSON.stringify(FIXTURE)}, { repoRoot: ${JSON.stringify(REPO)} })
      await extractTypeValid(root + "/tsconfig.json", { repoRoot: root, schemaDomains: true })
      await extractTypeValid(${JSON.stringify(path.join(REPO, FIXTURE))}, { repoRoot: ${JSON.stringify(REPO)} })`))
    expect(repository!.request).toMatchObject({ tsconfig: FIXTURE, in: "" })
    expect(new Set([own, repository, ownWhole, repositoryWhole].flatMap((each) => [each!.name, each!.hash])).size).toBe(8)
    const script = path.join(dir, "again.mjs")
    writeFileSync(script, `
      const { askAgain } = await import(${JSON.stringify(path.join(REPO, "scripts/lib/noted-extractions.mjs"))})
      const answers = []
      for (const request of ${JSON.stringify([own!.request, repository!.request, { ...repository!.request, tsconfig: "packages/no-such/tsconfig.json" }, ownWhole!.request, repositoryWhole!.request])}) answers.push(await askAgain(request))
      console.log(JSON.stringify(answers))`)
    const above = mkdtempSync(path.join(dir, "above-"))
    // The second time as when a recorder measures the test that asks: its notes are there already.
    for (const options of [{}, { NODE_OPTIONS: noteInto(above) }]) {
      const again = JSON.parse(outputOf(process.execPath, [script], { cwd: REPO, env: { ...process.env, TMPDIR: dir, ...options } })) as Event[]
      expect(again[0]).toMatchObject({ name: own!.name, hash: own!.hash })
      expect(again[1]).toMatchObject({ name: repository!.name, hash: repository!.hash })
      expect(again[2]!.hash).toBeUndefined()
      expect(again[3]).toMatchObject({ name: ownWhole!.name, hash: ownWhole!.hash })
      expect(again[4]).toMatchObject({ name: repositoryWhole!.name, hash: repositoryWhole!.hash })
    }
    expect(askedOf(readNotes(above), SEVEN, 1e9), "it says no more than that a process made none").toEqual({ none: "a process opened the front end and made no notes" })
  })
})
