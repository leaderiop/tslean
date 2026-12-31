import type { LeanDiagnostic } from "./adapter.ts"

/** Parsing what `lake build` and `lake env lean` print (Lean 4.34.0):
 *
 *   lake:   `error: Probe/A.lean:4:15: Type mismatch` (continuation lines follow)
 *   lean:   `/abs/C.lean:3:8: warning: declaration uses `sorry``
 *   lean:   `/abs/C.lean:4:21: error(lean.invalidField): Invalid field …` (lake prints no name)
 *   info:   printed with no header at all (`#eval` output, `logInfo`)
 *   lake progress: `✔ [3/7] Built …`, `trace: …`, `Some required targets logged failures:`
 *
 * A continuation line belongs to the preceding diagnostic until the next
 * diagnostic header, lake progress line, or `error:`/`warning:` line without
 * a location. Plain output (`#eval` / `IO.println` lines) printed right after
 * a diagnostic cannot be told from its continuation, so it joins that
 * diagnostic's message; callers that parse plain output read the messages
 * too (as `verify` does for the introspection). For the same reason a line that a program prints in the shape of a
 * header is read as one: only `lean --json` could tell them apart. So whether a run is good is said by its exit code alone. */

const LAKE_HEADER = /^(error|warning|info): (\S+?\.lean):(\d+):(\d+): (.*)$/
/** The name in brackets, and the end of the place (`-4:25`) that Lean's `includeEndPos` adds. */
const LEAN_HEADER = /^(\S+?\.lean):(\d+):(\d+)(?:-\d+:\d+)?: (error|warning|info)(?:\(([^()\s]+)\))?: (.*)$/
const UNLOCATED = /^(?:error|warning|info): /
const LAKE_LINE = /^(?:[✔✖⚠] \[\d+\/\d+\] |trace: |Build completed|Some required targets logged failures:)/u

const toPosix = (p: string): string => p.split("\\").join("/")

type Severity = LeanDiagnostic["severity"]

export function parseLeanDiagnostics(output: string, workspace: string): { readonly diagnostics: LeanDiagnostic[]; readonly lines: string[] } {
  const prefix = `${toPosix(workspace).replace(/\/+$/, "")}/`
  const relativeFile = (raw: string): string => {
    let file = toPosix(raw)
    if (file.startsWith(prefix)) file = file.slice(prefix.length)
    while (file.startsWith("./")) file = file.slice(2)
    return file
  }
  const diagnostics: LeanDiagnostic[] = []
  const lines: string[] = []
  let open: { file: string; line: number; column: number; severity: Severity; name?: string; message: string[] } | null = null
  let blanks = 0
  const close = (): void => {
    if (open !== null) diagnostics.push({ ...open, message: open.message.join("\n") })
    open = null
    blanks = 0
  }
  for (const raw of output.split(/\r?\n/)) {
    const lake = LAKE_HEADER.exec(raw)
    const lean = lake === null ? LEAN_HEADER.exec(raw) : null
    if (lake !== null || lean !== null) {
      close()
      const [file, line, column, severity, message] = lake !== null ? [lake[2]!, lake[3]!, lake[4]!, lake[1]!, lake[5]!] : [lean![1]!, lean![2]!, lean![3]!, lean![4]!, lean![6]!]
      const name = lean?.[5]
      open = { file: relativeFile(file), line: Number(line), column: Number(column), severity: severity as Severity, ...(name === undefined ? {} : { name }), message: [message] }
      continue
    }
    if (LAKE_LINE.test(raw) || UNLOCATED.test(raw)) {
      close()
      lines.push(raw)
      continue
    }
    if (raw.trim() === "") {
      blanks += 1
      continue
    }
    if (open !== null) {
      for (let i = 0; i < blanks; i += 1) open.message.push("")
      blanks = 0
      open.message.push(raw)
    } else lines.push(raw)
  }
  close()
  return { diagnostics, lines }
}
