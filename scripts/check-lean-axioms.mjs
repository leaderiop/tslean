/* The Lean merge gate (DoD row "no axiom, sorry, admit, native_decide"):
 * `node scripts/check-lean-axioms.mjs <LeanLibrary>`, run in the root of the
 * Lake package that declares the library, after the library is built.
 *
 * Soundness rests on the ENVIRONMENT, not on the text (T-P2-45): the built
 * library is imported without running any of its code, every declaration
 * outside the Lean toolchain is replayed through the kernel into an
 * environment holding only the toolchain, its axioms are collected
 * transitively, and compiler overrides / elaboration-time user code are
 * refused (`packages/cli/src/lean/kernel-audit.ts`, shared with `ts-lean verify`).
 * A declaration that reached the `.olean` without the kernel checking it
 * (`set_option debug.skipKernelTC true`, `addDecl` from a `run_cmd`, an
 * edited `.olean`) is caught by the replay whatever its source looks like.
 *
 * Constants are read from each module's own `.olean` data, not only from the
 * merged environment, so a module that re-declares a toolchain constant (the
 * import accepts a theorem over an axiom of the same statement and calls it
 * the toolchain's) is refused rather than trusted.
 *
 * The source scan is the second line: it names the file and line, and it
 * refuses the mechanisms that get around the kernel or run user code while the
 * library is elaborated, even when their effect happens to be invisible in the
 * environment. It reads the library's files and the source of every module
 * outside the toolchain the library imports, lexed the way Lean lexes them
 * (`lexLean`, `packages/cli/src/lean/source-scan.ts`: interpolated-string bodies are code; a literal whose extent
 * depends on the grammar is scanned under both readings). Principled
 * allowlist: an audited library may declare syntax
 * (`syntax`, `macro`, `macro_rules`, `notation`: they only rewrite syntax, and
 * what they expand to is elaborated, kernel-checked and replayed); it may not
 * run meta code (`elab`, `elab_rules`, `run_cmd`, `run_elab`, `run_meta`,
 * `run_tac`, `by_elab`, `#eval`, `initialize`, `simproc`, elaborator
 * attributes), bypass or trust the compiler (`native_decide`, `decide +native`,
 * `implemented_by`, `extern`, `export`, `csimp`, `unsafe`), or set an option
 * outside `ALLOWED_OPTIONS` (in particular any `debug.*` option).
 *
 * This file is a shell (T-PIPE-02): the audit is `auditLibrary` in
 * `packages/cli/src/lean/audit.ts`, which returns typed findings (`ts-lean
 * verify` reads them in process); this prints them, one per line on stderr, in
 * the order the audit reports them, and the success line on stdout. Exit 0
 * clean, 1 findings, a compiled file that its build did not make, or an audit
 * that did not complete, 2 usage.
 *
 * `--text <LeanLibrary>…` is the source scan alone, of the files of these
 * libraries: it needs no build and no Lean, takes seconds, and names every
 * finding (T-P6-753). It comes before the
 * builds so that nobody waits minutes for a word. It takes the place of
 * nothing: the audit reads the sources of the imported modules too. */

import "./lib/handed-over.mjs"
import { LeanToolchainError, LeanToolchainMissing, processToolchain, readLakefile, resolveLake } from "../packages/cli/src/lean/index.ts"
import { alteredLine, alteredModules, auditLibrary, formatAuditFinding, scanSources, sourceFiles, withCompiledJudge } from "../packages/cli/src/lean/judge.ts"

const fail = (message) => {
  console.error(`check-lean-axioms: ${message}`)
  process.exitCode = 1
}

if (process.argv[2] === "--text") {
  const known = readLakefile(process.cwd()).libraries
  const asked = process.argv.slice(3)
  const files = new Set()
  if (asked.length === 0) {
    console.error("usage: node scripts/check-lean-axioms.mjs --text <LeanLibrary>…")
    process.exit(2)
  }
  for (const name of asked) {
    const library = known.find((each) => each.name === name)
    const own = library === undefined ? [] : sourceFiles(library, process.cwd())
    if (own.length === 0) fail(library === undefined ? `library ${name} is not declared in lakefile.toml` : `no Lean sources found for ${name}`)
    for (const file of own) files.add(file)
  }
  const findings = scanSources([...files].sort(), process.cwd())
  for (const finding of findings) fail(formatAuditFinding(finding))
  console.log(`check-lean-axioms: the text of ${files.size} source files, before any build: ${findings.length === 0 ? "clean" : `${findings.length} finding(s)`}`)
  process.exit()
}

const library = process.argv[2]
if (library === undefined || !/^[A-Z][A-Za-z0-9_.]*$/.test(library)) {
  console.error("usage: node scripts/check-lean-axioms.mjs <LeanLibrary>")
  process.exit(2)
}

try {
  const audit = auditLibrary(await withCompiledJudge(processToolchain(resolveLake()), process.cwd()), process.cwd(), library)
  for (const finding of audit.findings) fail(formatAuditFinding(finding))
  // What Lean loaded is what the builds made: Lake believes whatever lies there (T-P6-615, T-P6-636). Looked at after Lean has read it.
  const altered = alteredLine(alteredModules(process.cwd(), audit.summary?.moduleNames ?? []), "what was audited may not be what the source says")
  if (altered !== null) fail(altered)
  if (audit.clean && altered === null) {
    const s = audit.summary
    console.log(
      `check-lean-axioms: ${library}: ${audit.sourceFiles} source files; ${s.declarations} declarations in ${s.modules} modules outside the toolchain, ` +
        `${s.replayed} kernel-replayed (${s.skipped} partial/unsafe, outside the logic) in ${s.replayMs} ms, our own program ${audit.loaded ? "compiled" : "read as text"}; clean`,
    )
  }
} catch (error) {
  if (!(error instanceof LeanToolchainMissing || error instanceof LeanToolchainError)) throw error
  fail(error.message)
}
