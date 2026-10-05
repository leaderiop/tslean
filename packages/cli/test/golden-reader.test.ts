import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { goldenFileName } from "@ts-lean/tsir"
import { readTsirGoldens } from "../src/corpus.ts"

/** `readTsirGoldens(dir)` is the fs adapter over the tsir decoder (T-PIPE-10): its refusals are the decoder's,
 * prefixed with the directory the user passed (`extract`/`verify` print them). One refusal of each kind. */
const REPO = join(import.meta.dirname, "..", "..", "..")
const GOOD = join(REPO, "fixtures", "golden", "tsir")

const inTempCopy = (body: (dir: string) => void): void => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-golden-reader-"))
  try {
    for (const f of readdirSync(GOOD)) writeFileSync(join(dir, f), readFileSync(join(GOOD, f), "utf8"))
    body(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const refusal = (dir: string): string => {
  try {
    readTsirGoldens(dir)
  } catch (e) {
    return (e as Error).message
  }
  throw new Error("readTsirGoldens did not refuse")
}

describe("readTsirGoldens over a directory", () => {
  it("reads the committed goldens", () => {
    expect(readTsirGoldens(GOOD).modules.length).toBeGreaterThan(0)
  })

  it("prefixes a manifest refusal (version) with the directory", () => {
    inTempCopy((dir) => {
      const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"))
      writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...manifest, goldenVersion: "tsir-goldens/0" }))
      expect(refusal(dir)).toBe(`${dir}/manifest.json: golden format "tsir-goldens/0" is not tsir-goldens/1`)
    })
  })

  it("prefixes a strict-decoder refusal with the directory", () => {
    inTempCopy((dir) => {
      const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"))
      writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...manifest, extra: 1 }))
      expect(refusal(dir)).toBe(`${dir}/manifest.json: manifest: undeclared key "extra"`)
    })
  })

  it("prefixes an orphan module document with the directory", () => {
    inTempCopy((dir) => {
      writeFileSync(join(dir, "zz__orphan.tsir.json"), "{}")
      expect(refusal(dir)).toBe(`${dir}/zz__orphan.tsir.json: module document not named by manifest.json`)
    })
  })

  it("prefixes a module document refusal with the directory", () => {
    inTempCopy((dir) => {
      const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { modules: string[] }
      const file = goldenFileName(manifest.modules[0]!)
      writeFileSync(join(dir, file), '{"bogus":1}')
      expect(refusal(dir).startsWith(`${dir}/${file}: `)).toBe(true)
    })
  })
})
