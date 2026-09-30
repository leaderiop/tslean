/* The Lean merge gate (DoD row "no axiom, sorry, admit, native_decide"):
 * `node scripts/check-lean-axioms.mjs <LeanLibrary>`, run in the root of the
 * Lake package that declares the library, after the library is built.
 *
 * Soundness rests on the ENVIRONMENT, not on the text (T-P2-45): the built
 * library is imported without running any of its code, every declaration
 * outside the Lean toolchain is replayed through the kernel into an
 * environment holding only the toolchain, its axioms are collected
 * transitively, and compiler overrides / elaboration-time user code are
 * refused (`packages/cli/src/kernel-audit.ts`, shared with `ts-lean verify`).
 * A declaration that reached the `.olean` without the kernel checking it
 * (`set_option debug.skipKernelTC true`, `addDecl` from a `run_cmd`, an
 * edited `.olean`) is caught by the replay whatever its source looks like.
 *
 * The source scan is the second line: it names the file and line, and it
 * refuses the mechanisms that get around the kernel or run user code while the
 * library is elaborated, even when their effect happens to be invisible in the
 * environment. Principled allowlist: an audited library may declare syntax
 * (`syntax`, `macro`, `macro_rules`, `notation`: they only rewrite syntax, and
 * what they expand to is elaborated, kernel-checked and replayed); it may not
 * run meta code (`elab`, `elab_rules`, `run_cmd`, `run_elab`, `run_meta`,
 * `run_tac`, `by_elab`, `#eval`, `initialize`, `simproc`, elaborator
 * attributes), bypass or trust the compiler (`native_decide`, `decide +native`,
 * `implemented_by`, `extern`, `export`, `csimp`, `unsafe`), or set an option
 * outside `ALLOWED_OPTIONS` (in particular any `debug.*` option). */

import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { kernelAuditProgram, parseKernelAudit } from "../packages/cli/src/kernel-audit.ts"

/** Words refused anywhere outside comments and literals: keywords (not as a
 * field name `x.axiom`), and API names, qualified or not (`Lean.addDecl`). */
const FORBIDDEN_TOKEN = new RegExp(
  "(?<![\\w.'!?])(?:" +
    [
      // Unproved assumptions and trusting the compiler.
      "axiom", "sorry", "admit", "native_decide",
      // Compiled code that is not the kernel definition.
      "unsafe", "implemented_by", "extern", "csimp",
      // User code run while the library is elaborated or imported.
      "run_cmd", "run_elab", "run_meta", "run_tac", "by_elab", "elab", "elab_rules", "initialize", "builtin_initialize",
      "simproc", "dsimproc", "simproc_decl", "dsimproc_decl",
    ].join("|") +
    ")(?![\\w'!?])|(?<![\\w'!?])(?:" +
    [
      "sorryAx", "ofReduceBool", "ofReduceNat", "trustCompiler", "reduceBool", "reduceNat",
      // Environment surgery and the kernel bypass itself.
      "addDecl\\w*", "addAndCompile\\w*", "modifyEnv", "setEnv", "skipKernelTC",
    ].join("|") +
    ")(?![\\w'!?])|#eval!?(?![\\w'!?])|\\+\\s*native(?![\\w'!?])|(?<![\\w.])native\\s*:=",
  "gu",
)

/** Attributes refused inside `@[…]` and `attribute […]`. */
const FORBIDDEN_ATTRIBUTE = /(?<![\w.])(?:implemented_by|extern|export|csimp|init|builtin_\w+|command_elab|term_elab|tactic|simproc|sevalproc|delab|app_delab)(?![\w'!?])/u

/** Options an audited library may set (`set_option`): resource limits,
 * implicit-binder policy, linters, pretty-printing and tracing. None of them
 * changes what the kernel checks; everything else (`debug.*`, `Elab.*`,
 * `compiler.*`, `interpreter.*`, `bootstrap.*`, …) is refused. */
const ALLOWED_OPTIONS = [
  /^maxHeartbeats$/, /^maxRecDepth$/, /^synthInstance\.maxHeartbeats$/, /^synthInstance\.maxSize$/,
  /^autoImplicit$/, /^relaxedAutoImplicit$/, /^linter\.[\w.]+$/, /^pp\.[\w.]+$/, /^trace\.[\w.]+$/,
]

/** Lakefile keys that would set options or load code for the build outside
 * the sources the scan reads. */
const FORBIDDEN_LAKEFILE_KEY = /^\s*\[?\s*(leanOptions|moreLeanArgs|weakLeanArgs|moreServerOptions|moreServerArgs|moreGlobalServerArgs|plugins|dynlibs|loadDynlibs)\b/m

function fail(message) {
  console.error(`check-lean-axioms: ${message}`)
  process.exitCode = 1
}

function libraryConfig(library) {
  const lakefile = readFileSync("lakefile.toml", "utf8")
  for (const block of lakefile.split(/^\s*\[\[lean_lib\]\]\s*$/m).slice(1)) {
    const name = /^\s*name\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1]
    if (name !== library) continue
    return {
      name,
      srcDir: /^\s*srcDir\s*=\s*"([^"]+)"\s*$/m.exec(block)?.[1] ?? ".",
    }
  }
  throw new Error(`library ${library} is not declared in lakefile.toml`)
}

function checkLakefile() {
  let clean = true
  if (existsSync("lakefile.lean")) {
    fail("lakefile.lean: a Lean lakefile runs arbitrary code at configuration time; the audited package uses lakefile.toml only")
    clean = false
  }
  const key = FORBIDDEN_LAKEFILE_KEY.exec(readFileSync("lakefile.toml", "utf8"))
  if (key !== null) {
    fail(`lakefile.toml: ${key[1]} is not allowed (options and plugins would apply outside the sources this audit reads)`)
    clean = false
  }
  return clean
}

function walkLeanFiles(target, files = []) {
  const info = statSync(target, { throwIfNoEntry: false })
  if (info === undefined) return files
  if (info.isFile()) {
    if (target.endsWith(".lean")) files.push(target)
    return files
  }
  for (const entry of readdirSync(target).sort()) walkLeanFiles(path.join(target, entry), files)
  return files
}

function sourceFiles({ name, srcDir }) {
  const modulePath = name.split(".").join(path.sep)
  return [
    ...walkLeanFiles(path.join(srcDir, `${modulePath}.lean`)),
    ...walkLeanFiles(path.join(srcDir, modulePath)),
  ].sort()
}

const IDENT_CHAR = /[\p{L}\p{N}_'!?₀-ₜ]/u
const CHAR_LITERAL = /^'(?:\\(?:x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\\'"ntr0])|[^\\'\n])'/u

/** Blank comments, string/char literals and «escaped» identifiers (so that a
 * keyword-named identifier is not a keyword), keeping every newline so line
 * numbers survive. Handles nested block comments, raw strings `r#"…"#` and
 * character literals such as `'"'`, which would otherwise open a phantom
 * string that hides the code after it from the scan. */
function stripCommentsAndLiterals(source) {
  let output = ""
  let index = 0
  const blank = (text) => text.replace(/[^\n]/gu, (c) => " ".repeat(c.length))

  while (index < source.length) {
    const current = source[index]
    const next = source[index + 1]

    if (current === "-" && next === "-") {
      const end = source.indexOf("\n", index)
      const stop = end === -1 ? source.length : end
      output += blank(source.slice(index, stop))
      index = stop
      continue
    }
    if (current === "/" && next === "-") {
      let depth = 0
      let at = index
      while (at < source.length) {
        if (source[at] === "/" && source[at + 1] === "-") {
          depth += 1
          at += 2
        } else if (source[at] === "-" && source[at + 1] === "/") {
          depth -= 1
          at += 2
          if (depth === 0) break
        } else {
          at += 1
        }
      }
      output += blank(source.slice(index, at))
      index = at
      continue
    }
    const previous = index > 0 ? source[index - 1] : ""
    if (current === "r" && !IDENT_CHAR.test(previous)) {
      const raw = /^r(#*)"/.exec(source.slice(index, index + 64))
      if (raw !== null) {
        const close = `"${raw[1]}`
        const end = source.indexOf(close, index + raw[0].length)
        const stop = end === -1 ? source.length : end + close.length
        output += blank(source.slice(index, stop))
        index = stop
        continue
      }
    }
    if (current === '"') {
      let at = index + 1
      while (at < source.length && source[at] !== '"') at += source[at] === "\\" ? 2 : 1
      const stop = Math.min(at + 1, source.length)
      output += blank(source.slice(index, stop))
      index = stop
      continue
    }
    if (current === "'" && !IDENT_CHAR.test(previous)) {
      const char = CHAR_LITERAL.exec(source.slice(index, index + 16))
      if (char !== null) {
        output += blank(char[0])
        index += char[0].length
        continue
      }
    }
    if (current === "«") {
      const end = source.indexOf("»", index)
      const stop = end === -1 ? source.length : end + 1
      output += source.slice(index, stop).replace(/[^\n]/gu, (c) => "_".repeat(c.length))
      index = stop
      continue
    }
    output += current
    index += 1
  }

  return output
}

function lineOf(source, offset) {
  return source.slice(0, offset).split("\n").length
}

function scanSources(files) {
  let clean = true
  const report = (file, source, offset, message) => {
    fail(`${file}:${lineOf(source, offset)}: ${message}`)
    clean = false
  }
  for (const file of files) {
    const source = stripCommentsAndLiterals(readFileSync(file, "utf8"))
    for (const match of source.matchAll(FORBIDDEN_TOKEN)) {
      report(file, source, match.index, `forbidden Lean token ${JSON.stringify(match[0].replace(/\s+/g, " "))}`)
    }
    for (const match of source.matchAll(/@\[([^\]]*)\]|(?<![\w.])attribute\s*\[([^\]]*)\]/gu)) {
      const attribute = FORBIDDEN_ATTRIBUTE.exec(match[1] ?? match[2] ?? "")
      if (attribute !== null) report(file, source, match.index, `forbidden Lean attribute ${JSON.stringify(attribute[0])}`)
    }
    for (const match of source.matchAll(/(?<![\w.])set_option\s+(\S+)/gu)) {
      const option = match[1]
      if (!ALLOWED_OPTIONS.some((allowed) => allowed.test(option))) {
        report(file, source, match.index, `forbidden Lean option ${JSON.stringify(option)} (allowed: resource limits, implicit binders, linter.*, pp.*, trace.*)`)
      }
    }
  }
  return clean
}

function runLean(file) {
  const lake = path.join(process.env.HOME ?? "", ".elan/bin/lake")
  const result = spawnSync(lake, ["env", "lean", file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  return {
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    status: result.error === undefined ? (result.status ?? 1) : 1,
    error: result.error,
  }
}

const named = (finding) => `${finding.decl}${finding.module === null ? "" : ` (module ${finding.module})`}`

function kernelAudit(library, tempDir) {
  const file = path.join(tempDir, "KernelAudit.lean")
  writeFileSync(file, kernelAuditProgram(library))
  const result = runLean(file)
  if (result.error !== undefined) throw result.error
  const audit = parseKernelAudit(result.output)
  if (result.status !== 0 || audit.summary === null) {
    const tail = result.output.split(tempDir).join("<audit>").trim().split("\n").slice(-10).join("\n")
    throw new Error(`the kernel audit of ${library} did not complete (exit ${result.status}):\n${tail}`)
  }
  for (const finding of audit.findings) {
    switch (finding.kind) {
      case "uses-axiom":
        fail(`${finding.decl} depends on disallowed axiom ${finding.detail}`)
        break
      case "replay":
        fail(`kernel replay rejected ${named(finding)}: ${finding.detail}`)
        break
      case "axiom":
      case "unsafe":
        fail(`${named(finding)}: ${finding.detail}`)
        break
      default:
        fail(`module ${finding.module}: ${finding.detail}`)
    }
  }
  return { clean: audit.findings.length === 0, summary: audit.summary }
}

function main() {
  const library = process.argv[2]
  if (library === undefined || !/^[A-Z][A-Za-z0-9_.]*$/.test(library)) {
    console.error("usage: node scripts/check-lean-axioms.mjs <LeanLibrary>")
    process.exit(2)
  }

  const config = libraryConfig(library)
  const files = sourceFiles(config)
  if (files.length === 0) throw new Error(`no Lean sources found for ${library}`)

  const lakefileClean = checkLakefile()
  const sourceClean = scanSources(files)
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "tslean-axioms-"))
  try {
    const { clean, summary } = kernelAudit(library, tempDir)
    if (lakefileClean && sourceClean && clean) {
      console.log(
        `check-lean-axioms: ${library}: ${files.length} source files; ${summary.declarations} declarations in ${summary.modules} modules outside the toolchain, ` +
          `${summary.replayed} kernel-replayed (${summary.skipped} partial/unsafe, outside the logic) in ${summary.replayMs} ms; clean`,
      )
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

try {
  main()
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
