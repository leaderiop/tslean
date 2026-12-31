import { readFileSync } from "node:fs"

/** How a command ended, as `runCli`, `runInStore` and `verifyInProcess` give it. One that a signal or a time limit ended is not given at all: `runCommand` throws, and names it. */
export interface Ended {
  readonly code: number
  readonly stdout: string
  readonly stderr?: string
}

function without(run: Ended, path: string, cause: unknown): Error {
  const said = ([["standard output", run.stdout], ["standard error", run.stderr ?? ""]] as const).filter(([, text]) => text !== "").map(([name, text]) => `\n--- its ${name}\n${text}`)
  const why = cause instanceof SyntaxError ? `is no whole JSON (${cause.message})` : (cause as { code?: string }).code === "ENOENT" ? "was not written" : `cannot be read (${String(cause)})`
  return new Error(`${path} ${why}. The command ended by itself, with exit code ${run.code}${said.length === 0 ? ", and said nothing" : said.join("")}`, { cause })
}

/** The text of a file that `run` should have written. Without it the test says how the command ended and all that it said: the missing file alone hides why (T-P6-753). */
export function textFrom(run: Ended, path: string): string {
  try {
    return readFileSync(path, "utf8")
  } catch (error) {
    throw without(run, path, error)
  }
}

/** The JSON in such a file. */
export function jsonFrom<T>(run: Ended, path: string): T {
  const text = textFrom(run, path)
  try {
    return JSON.parse(text) as T
  } catch (error) {
    throw without(run, path, error)
  }
}
