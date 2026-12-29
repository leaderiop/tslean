import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { CheckerEndedError, startCheckersWith, withApi } from "../src/tsapi.ts"
import type { CheckerProcess } from "../src/tsapi.ts"
import { channelOf, lastThatMatters, nap, questionsOf, withCheckerEnded } from "./support/ended-checker.ts"
import type { Signal } from "./support/ended-checker.ts"
import { closeKeptChecker, counts, keptProcess, onKeptChecker } from "./support/kept-checker.ts"

// T-P6-578: a TypeScript process that was ended from outside gives no result.

const REPO = join(import.meta.dirname, "../../..")

let dir: string
let config: string
/** The number of the last question that matters. */
let last: number
const extract = () => extractTypeValid(config, { repoRoot: dir })
/** What `run` throws; `undefined` when it does not. */
const thrown = async (run: () => unknown): Promise<unknown> => {
  try {
    await run()
    return undefined
  } catch (error) {
    return error
  }
}

beforeAll(async () => {
  mkdirSync(join(REPO, ".tmp"), { recursive: true })
  dir = mkdtempSync(join(REPO, ".tmp", "tsl-ended-"))
  config = join(dir, "tsconfig.json")
  writeFileSync(config, JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: ["index.ts"] }))
  writeFileSync(join(dir, "index.ts"), "export const total = (xs: readonly number[]): number => xs.length\n")
  last = lastThatMatters((await withCheckerEnded(extract))[0]!)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("an extraction whose TypeScript process was ended", () => {
  it.each(["SIGTERM", "SIGINT", "SIGHUP", "SIGKILL"] as const)("has no result: %s ahead of the last question that matters, and ahead of an early one", async (signal) => {
    for (const at of [last, 2, Math.floor(last / 2)]) {
      const error = await thrown(() => withCheckerEnded(extract, signal, at))
      expect(error).toBeInstanceOf(CheckerEndedError)
      expect((error as Error).message).toBe("the TypeScript process was ended from outside, or ran out of memory; run it again")
    }
  })

  it("asks once for a program, after the last question that matters", async () => {
    const [asked] = (await withCheckerEnded(extract)) as [string[]]
    expect(asked.filter((method) => method === "echo")).toHaveLength(1)
    expect(asked.indexOf("echo")).toBe(last)
  })

  it("is not a project that was refused, whatever the run made of the last answer", async () => {
    const refusing = () =>
      withApi(dir, (session) => {
        session.openProject(config)
        throw new Error("refused")
      })
    expect(await thrown(refusing)).not.toBeInstanceOf(CheckerEndedError)
    expect(await thrown(() => withCheckerEnded(refusing, "SIGTERM", 2))).toBeInstanceOf(CheckerEndedError)
  })
})

it("the answer to the last question is compared: only the text that was asked will do, and it is another one each time", async () => {
  const texts: string[] = []
  const answering = (echo: (text: string) => string) =>
    thrown(() => {
      startCheckersWith((_cwd, start) => {
        const process = start()
        process.client.echo = (text) => {
          texts.push(text)
          return echo(text)
        }
        return process
      })
      try {
        return withApi(dir, (session) => session.openProject(config)?.rootFiles.length)
      } finally {
        startCheckersWith(undefined)
      }
    })
  expect([await answering((text) => text), await answering((text) => text)]).toEqual([undefined, undefined])
  expect(texts[0]).not.toBe(texts[1])
  for (const wrong of ["", texts[0]!]) expect(await answering(() => wrong)).toBeInstanceOf(CheckerEndedError)
})

describe("the process that the tests keep", () => {
  beforeEach(() => vi.stubEnv("TSL_TEST_FRESH", ""))
  afterEach(() => {
    closeKeptChecker()
    vi.unstubAllEnvs()
  })

  it("is asked after each program too, and is replaced once it was ended", async () => {
    await onKeptChecker(extract)
    const started = counts.started
    const process = keptProcess()!
    let end = Number.POSITIVE_INFINITY
    const asked = questionsOf(process, (count) => {
      if (count !== end) return
      channelOf(process).child.kill("SIGTERM")
      nap(50)
    })
    await onKeptChecker(extract)
    // The next run asks as much as this one.
    end = asked.length + lastThatMatters(asked)
    expect(await thrown(() => onKeptChecker(extract))).toBeInstanceOf(CheckerEndedError)
    expect((await onKeptChecker(extract)).outcomes.map((outcome) => outcome.status)).toEqual(["extracted"])
    expect(counts.started - started).toBe(1)
  })
})

/** What the end of `withApi` rests on. When a newer TypeScript is red here, read `assertStillRuns` again before anything else: a cancelled
 * process answers as if nothing had happened, and one question at the end is enough only while the rows below hold. */
describe("what TypeScript does when it is ended", () => {
  /** A process with an open program that `withApi` has not closed. */
  const opened = (): CheckerProcess => {
    let own: CheckerProcess | undefined
    startCheckersWith((_cwd, start) => {
      const process = (own = start())
      return { client: process.client, updateSnapshot: (opening) => process.updateSnapshot(opening), parseConfigFile: (file) => process.parseConfigFile(file), clearSourceFileCache: () => {}, close: () => {} }
    })
    try {
      withApi(dir, (session) => session.openProject(config))
    } finally {
      startCheckersWith(undefined)
    }
    return own!
  }
  /** How many of `most` questions the process answers, asked from `patience` ms after the signal on. */
  const answered = (process: CheckerProcess, signal: Signal, patience: number, most: number): number => {
    channelOf(process).child.kill(signal)
    nap(patience)
    for (let n = 0; n < most; n++) {
      try {
        process.client.echo(`after ${n}`)
      } catch {
        return n
      }
    }
    return most
  }

  it.each([["SIGTERM", 1], ["SIGINT", 1], ["SIGHUP", 0], ["SIGKILL", 0]] as const)("after %s it answers no more than %i", (signal, most) => {
    // A signal needs a moment to arrive: one try that shows it is enough, and a busy machine gets more time.
    let fewest = Number.POSITIVE_INFINITY
    for (const patience of [50, 200, 1000, 5000]) {
      fewest = Math.min(fewest, answered(opened(), signal, patience, 20))
      if (fewest <= most) break
    }
    expect(fewest).toBeLessThanOrEqual(most)
  })

  it("it is asked to release a program when we close it, and that fails too once it was ended", async () => {
    const process = opened()
    const asked = questionsOf(process)
    process.close()
    expect(asked).toEqual(["release"])
    const ended = opened()
    expect(answered(ended, "SIGKILL", 50, 20)).toBeLessThan(20)
    expect(await thrown(() => ended.close())).toBeInstanceOf(Error)
  })
})
