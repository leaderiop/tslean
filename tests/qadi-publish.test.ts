// T-P6-584: what is written, compared and recorded after the measurement of qadi. No row needs qadi or Lean; the records are real ones.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { CLOSE, FIGURE_DOCUMENTS, FIGURE_FILE, OPEN } from "../scripts/lib/qadi-figure.mjs"
import { UNPUBLISHED, publishOrCheck, publishedText } from "../scripts/lib/qadi-publish.mjs"
import { leftFiles } from "../scripts/lib/left-files.mjs"
import { openRecord } from "../scripts/lib/step-record.mjs"

const made: string[] = []
afterAll(() => { for (const root of made) rmSync(root, { recursive: true, force: true }) })

const census = (extracted = 120, verdict = "pass") => ({
  qadi: { project: "packages/core/tsconfig.src.json", sha: "0123456789abcdef" },
  verify: { verdict },
  summary: { declarations: 1000, extracted, typeOnly: 300, reexport: 60, refused: 520, values: { translated: 110, leanChecked: 105 }, types: { leanChecked: 90 }, proven: 0 },
})
type Census = ReturnType<typeof census>
type Known = ((inputs: object) => boolean) | null

/** A repository whose documents have empty marks, with the runs over it. */
function repository() {
  const root = mkdtempSync(join(tmpdir(), "qadi-publish-"))
  made.push(root)
  const put = (name: string, text: string): void => {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  for (const name of FIGURE_DOCUMENTS) put(name, `before\n${OPEN}\n${CLOSE}\nafter\n`)
  put("input.txt", "")
  const cache = join(root, "cache")
  /** One run: `result` is what the measurement gives when Lean has to be asked, or the error it throws. */
  const run = async (options: { check?: boolean; pinned?: boolean; result?: object | Error; fresh?: boolean } = {}) => {
    const written: string[] = []
    const said: string[] = []
    let asked = 0
    const outcome = await publishOrCheck({
      root, pinned: options.pinned ?? true, check: options.check ?? false,
      measure: async (known: Known) => {
        asked += 1
        if (known?.({ files: ["input.txt"], values: {} }) === true) return { census: null, problems: [], log: [], known: true }
        if (options.result instanceof Error) throw options.result
        return { census: null, problems: [], log: [], ...options.result }
      },
      open: (inputs: object) => openRecord({ file: "lean", path: fileURLToPath(import.meta.url), inputs }, { root, env: { XDG_CACHE_HOME: cache, ...(options.fresh === true ? { TSL_CHECK_FRESH: "1" } : {}) } }),
      write: (name: string, text: string) => { written.push(name); put(name, text) },
      say: () => {}, complain: (line: string) => void said.push(line),
    }).catch((error: Error) => error.message)
    return { outcome, written, said: said.join("\n"), asked }
  }
  const records = (): number => (existsSync(join(cache, "tslean/check-steps")) ? readdirSync(join(cache, "tslean/check-steps")).length : 0)
  const publish = (what: Census = census()) => run({ result: { census: what } })
  return { root, put, run, records, publish, read: (name: string) => readFileSync(join(root, name), "utf8") }
}
const CHECK = { check: true, result: { census: census() } }
const spoiled = (text: string): string => text.replace("120", "121")

describe("--translate", () => {
  it("writes the file and the documents; a second time the file only", async () => {
    const repo = repository()
    expect(await repo.publish()).toMatchObject({ outcome: 0, written: [FIGURE_FILE, ...FIGURE_DOCUMENTS] })
    expect(repo.read(FIGURE_FILE)).toBe(publishedText(census()))
    for (const name of FIGURE_DOCUMENTS) expect(repo.read(name).replaceAll("\n", " ")).toMatch(/^before .*of 1000 declarations, 120 functions.* after $/)
    expect(await repo.publish()).toMatchObject({ outcome: 0, written: [FIGURE_FILE] })
    // The first run found no file with this text, so it says nothing of it; the second did.
    expect(repo.records()).toBe(1)
    // The next takes the answer of Lean from there, and repairs a document without asking (T-P6-684).
    const name = FIGURE_DOCUMENTS[0]!
    const right = repo.read(name)
    repo.put(name, spoiled(right))
    expect(await repo.run({ result: new Error("Lean was asked") })).toMatchObject({ outcome: 0, written: [name] })
    expect(repo.read(name)).toBe(right)
  })

  it("the answer of Lean for one text is not taken for another", async () => {
    const repo = repository()
    await repo.publish()
    await repo.publish()
    repo.put(FIGURE_FILE, spoiled(repo.read(FIGURE_FILE)))
    expect(await repo.publish()).toMatchObject({ outcome: 0, written: [FIGURE_FILE] })
    expect(repo.read(FIGURE_FILE)).toBe(publishedText(census()))
  })

  it("of another source than the pinned commit goes to .tmp alone", async () => {
    expect(await repository().run({ pinned: false, result: { census: census() } })).toMatchObject({ outcome: 0, written: [UNPUBLISHED] })
  })

  it("writes nothing when a document has lost its marks", async () => {
    const repo = repository()
    repo.put(FIGURE_DOCUMENTS[1]!, "no marks\n")
    expect(await repo.publish()).toMatchObject({ outcome: expect.stringContaining("must have the marks"), written: [] })
  })

  it("is red and writes nothing when the measurement has a problem or throws", async () => {
    const repo = repository()
    expect(await repo.run({ result: { problems: ["verify wrote no report"] } })).toMatchObject({ outcome: 1, written: [], said: expect.stringContaining("verify wrote no report") })
    expect(await repo.run({ result: { census: census(), problems: ["a contradiction"] } })).toMatchObject({ outcome: 1, written: [] })
    expect(await repo.run({ result: new Error("no lake") })).toMatchObject({ outcome: "no lake", written: [] })
  })
})

describe("--translate --check", () => {
  it("all equal: green, recorded and nothing written; the next one takes the record", async () => {
    const repo = repository()
    await repo.publish()
    expect(await repo.run(CHECK)).toEqual({ outcome: 0, written: [], said: "", asked: 1 })
    expect(repo.records()).toBe(1)
    expect(await repo.run({ check: true, result: new Error("Lean was asked") })).toMatchObject({ outcome: 0, written: [] })
    expect(repo.records()).toBe(1)
  })

  it("the file is stale or missing: red, and nothing is recorded", async () => {
    const repo = repository()
    await repo.publish(census(121))
    const stale = { outcome: 1, written: [], said: expect.stringMatching(/qadi-e2e\.json is stale; .*This run says:\nqadi at commit/s) }
    expect(await repo.run(CHECK)).toMatchObject(stale)
    rmSync(join(repo.root, FIGURE_FILE))
    expect(await repo.run(CHECK)).toMatchObject(stale)
    expect(repo.records()).toBe(0)
  })

  it("the file and the documents changed together after a green run: Lean is asked, red", async () => {
    const repo = repository()
    await repo.publish()
    await repo.run(CHECK)
    await repo.run({ fresh: true, result: { census: census(121) } })
    expect(repo.read(FIGURE_FILE)).toBe(publishedText(census(121)))
    expect(await repo.run(CHECK)).toMatchObject({ outcome: 1, said: expect.stringContaining("is stale") })
    // The new files are left for whoever takes them, and nothing is written (T-P6-684).
    expect(leftFiles(repo.root, "88-qadi-e2e-fresh")).toEqual([...FIGURE_DOCUMENTS, FIGURE_FILE].sort())
    expect(repo.read(`.tmp/made/88-qadi-e2e-fresh/${FIGURE_FILE}`)).toBe(publishedText(census()))
  })

  it("a document is stale: red with its name, Lean's answer known or not", async () => {
    const repo = repository()
    await repo.publish()
    const name = FIGURE_DOCUMENTS[1]!
    repo.put(name, spoiled(repo.read(name)))
    const stale = { outcome: 1, written: [], said: expect.stringContaining(`the number of qadi in ${name} is not the one of ${FIGURE_FILE}`) }
    expect(await repo.run(CHECK)).toMatchObject(stale)
    expect(repo.records()).toBe(1)
    expect(await repo.run({ check: true, result: new Error("Lean was asked") })).toMatchObject(stale)
  })

  it("a verdict that is not pass is compared and never recorded", async () => {
    const repo = repository()
    await repo.publish(census(120, "fail"))
    expect(await repo.run({ check: true, result: { census: census(120, "fail") } })).toMatchObject({ outcome: 0 })
    expect(repo.records()).toBe(0)
  })

  it.each([
    ["the file is not what Lean gives", { census: census(121) }, 1],
    ["the verdict is not pass", { census: { ...census(), verify: { verdict: "fail" } } }, 1],
    ["the measurement has a problem", { problems: ["verify met an error of ts-lean (exit 4)"] }, 1],
    ["a census comes with a problem", { census: census(), problems: ["a contradiction"] }, 1],
    ["the measurement throws", new Error("no lake"), "no lake"],
  ])("a run that asks Lean again and ends red leaves no green record that counts: %s", async (_, result, outcome) => {
    const repo = repository()
    await repo.publish()
    await repo.run(CHECK)
    expect(repo.records()).toBe(1)
    expect(await repo.run({ check: true, fresh: true, result })).toMatchObject({ outcome, written: [] })
    // The record is still there, with the mark of the red run on it (T-P6-589): it does not count, and Lean is asked again.
    expect(await repo.run({ check: true, result })).toMatchObject({ outcome })
  })

  it("another source than the pinned commit is not measured", async () => {
    expect(await repository().run({ ...CHECK, pinned: false })).toMatchObject({ outcome: 1, written: [], asked: 0, said: expect.stringContaining("QADI_SRC") })
  })
})
