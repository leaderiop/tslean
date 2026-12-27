import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"
import { REPO, packRecording, recordingFile } from "../packages/translate/test/support/recorded-program.ts"
import { check, shareOf, survey } from "../scripts/record-tsir.mjs"
import { SHARES } from "./support/recorded-shares.ts"
import { CONFIG, DIRECTORY, LIST, NAME, copy, scratch, text, useScratch } from "./support/recorded-tsir-copy.ts"

/** T-P6-431: the shares together are every recording, and none is missing or unused. */
useScratch()

it("each share has its file, and no file has another share", () => {
  const files = readdirSync(join(REPO, "tests")).filter((name) => name.startsWith("recorded-tsir-fresh")).sort()
  expect(files).toEqual(Array.from({ length: SHARES }, (_, i) => `recorded-tsir-fresh-${i + 1}.test.ts`))
  for (const [i, file] of files.entries()) expect(readFileSync(join(REPO, "tests", file), "utf8"), file).toBe(`import { checkShare } from "./support/recorded-shares.ts"\n\ncheckShare(${i + 1})\n`)
})

it("each recording is one that is asked for, and falls on one share", () => {
  const { wanted, ...wrong } = survey(DIRECTORY)
  expect(wrong).toEqual({ unused: [], missing: [], deadLists: [], broken: [] })
  const shares = Array.from({ length: SHARES }, (_, i) => [...survey(DIRECTORY, undefined, { number: i + 1, of: SHARES }).wanted.keys()])
  expect(shares.flat().sort()).toEqual([...wanted.keys()].sort())
  expect(shares.flat().map(recordingFile).sort()).toEqual(readdirSync(DIRECTORY).filter((file) => file.endsWith(".json.gz")).sort())
  expect(wanted.size).toBeGreaterThanOrEqual(3)
})

it("a stale and a missing recording are a fault of the share of their program, and of no other", { timeout: 120_000 }, async () => {
  const dir = copy()
  const faults = async () => Promise.all(Array.from({ length: SHARES }, async (_, i) => (await check(dir, 1, { number: i + 1, of: SHARES })).problems))
  const only = (text: string) => Array.from({ length: SHARES }, (_, i) => (i + 1 === shareOf({ tsconfig: CONFIG }, SHARES) ? [expect.stringContaining(text)] : []))
  writeFileSync(join(dir, recordingFile(NAME)), packRecording(text(dir).replace(/"name":"after"/, '"name":"afterwards"')))
  expect(await faults()).toEqual(only('"afterwards" is now "after"'))
  rmSync(join(dir, recordingFile(NAME)))
  expect(await faults()).toEqual(only("missing recording of "))
})

it("each share sees a damaged recording of its own, and none of another", { timeout: 120_000 }, async () => {
  const dir = scratch()
  mkdirSync(join(dir, "requests/translate"), { recursive: true })
  const own = Array.from({ length: SHARES }, (_, i) => [...survey(DIRECTORY, undefined, { number: i + 1, of: SHARES }).wanted].find(([, { request }]) => request !== undefined)!)
  writeFileSync(join(dir, LIST), JSON.stringify(own.map(([, { request }]) => request)))
  for (const [name] of own) writeFileSync(join(dir, recordingFile(name)), "damaged")
  for (const [i, [name]] of own.entries()) {
    const { problems } = await check(dir, 1, { number: i + 1, of: SHARES })
    expect(problems, `share ${i + 1}`).toEqual([expect.stringContaining(recordingFile(name))])
  }
})
