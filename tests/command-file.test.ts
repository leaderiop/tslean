import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"
import { jsonFrom, textFrom } from "./support/command-file.ts"

let dir = ""
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-command-file-"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const thrown = (read: () => unknown): string => {
  try {
    read()
  } catch (error) {
    return (error as Error).message
  }
  return "nothing"
}

it("a report that is missing: the message has the exit code and all that the command said (T-P6-753)", () => {
  const path = join(dir, "r.json")
  const long = "x".repeat(5000)
  for (const read of [textFrom, jsonFrom]) {
    expect(thrown(() => read({ code: 1, stdout: `first line\n${long}`, stderr: "no lake" }, path))).toBe(`${path} was not written. The command ended by itself, with exit code 1\n--- its standard output\nfirst line\n${long}\n--- its standard error\nno lake`)
  }
  expect(thrown(() => textFrom({ code: 0, stdout: "" }, path))).toBe(`${path} was not written. The command ended by itself, with exit code 0, and said nothing`)
})

it("a report that was cut off, and one that cannot be read, say so in the same way", () => {
  const path = join(dir, "r.json")
  writeFileSync(path, '{"a": 1')
  expect(textFrom({ code: 0, stdout: "" }, path)).toBe('{"a": 1')
  expect(thrown(() => jsonFrom({ code: 4, stdout: "stopped" }, path))).toMatch(/r\.json is no whole JSON \(.+\)\. The command ended by itself, with exit code 4\n--- its standard output\nstopped$/)
  expect(thrown(() => textFrom({ code: 4, stdout: "stopped" }, dir))).toMatch(/ cannot be read \(.*EISDIR.*\)\. The command ended by itself, with exit code 4/)
  writeFileSync(path, '{"a": 1}')
  expect(jsonFrom({ code: 0, stdout: "" }, path)).toEqual({ a: 1 })
})
