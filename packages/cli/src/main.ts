/** ts-lean CLI entry point. Discovers `commands/<name>.ts` at runtime so
 * later subcommands add a file without touching shared code (review B4). */

import { readdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const commandsDir = join(import.meta.dirname, "commands")

async function loadCommand(name: string): Promise<{ run: (argv: readonly string[]) => Promise<number> } | undefined> {
  const file = join(commandsDir, `${name}.ts`)
  try {
    return await import(pathToFileURL(file).href)
  } catch {
    return undefined
  }
}

function commandNames(): string[] {
  try {
    return readdirSync(commandsDir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => f.replace(".ts", ""))
      .sort()
  } catch {
    return []
  }
}

async function main(argv: readonly string[]): Promise<number> {
  const [cmd, ...rest] = argv
  if (cmd === undefined || cmd === "--help" || cmd === "-h") {
    console.log(`ts-lean — TypeScript → Lean extraction pipeline

Usage: ts-lean <command> [options]

Commands: ${commandNames().join(", ")}`)
    return cmd === undefined ? 2 : 0
  }
  const entry = await loadCommand(cmd)
  if (entry === undefined) {
    console.error(`error: unknown command "${cmd}"`)
    console.error(`Commands: ${commandNames().join(", ")}`)
    return 2
  }
  return entry.run(rest)
}

/** Resolves once everything written to `stream` before it is flushed. On a
 * pipe, Node writes stdout/stderr asynchronously, and `process.exit` drops
 * whatever is still queued: `ts-lean extract --json | …` lost everything past
 * the first 64 KiB (found by T-P2-12's census, which reads that JSON). */
const drained = (stream: typeof process.stdout): Promise<void> => new Promise((done) => stream.write("", () => done()))

const exitCode = await main(process.argv.slice(2))
await Promise.all([drained(process.stdout), drained(process.stderr)])
process.exit(exitCode)
