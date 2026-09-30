import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* The CLI entry point (`src/main.ts`): output written before the exit code is
 * returned reaches a pipe in full. Found by T-P2-12: `process.exit` dropped
 * whatever Node still had queued for a pipe, so `ts-lean extract --json | …`
 * received only the first 64 KiB multiples of the document. */

const REPO = resolve(import.meta.dirname, "../../..")
const CLI = join(REPO, "packages/cli/src/main.ts")

describe("ts-lean entry point", () => {
  it("flushes a large stdout document to a pipe before exiting", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-main-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
      const count = 1500
      writeFileSync(join(dir, "index.ts"), Array.from({ length: count }, (_, i) => `export function f${i}(n: number): number {\n  return n + ${i}\n}\n`).join(""))
      const r = spawnSync(process.execPath, ["--experimental-strip-types", CLI, "extract", "--project", join(dir, "tsconfig.json"), "--json", "--out", join(dir, "tsir")], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
      expect(r.status, r.stderr).toBe(0)
      expect(r.stdout.length).toBeGreaterThan(256 * 1024)
      const summary = r.stdout.lastIndexOf("\nextract: ")
      expect(r.stdout.slice(summary + 1)).toBe(`extract: ${count} declarations, ${count} extracted, 0 refused, 0 error diagnostics\n`)
      const doc = JSON.parse(r.stdout.slice(0, summary)) as { outcomes: { status: string }[] }
      expect(doc.outcomes).toHaveLength(count)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 300000)
})
