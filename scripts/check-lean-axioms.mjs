import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const ALLOWED_AXIOMS = new Set(["propext", "Classical.choice", "Quot.sound"])
const FORBIDDEN_TOKEN = /\b(?:axiom|sorry|admit|native_decide)\b/g
const DECLARATION_MARKER = "TSL_DECL "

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

function stripCommentsAndLiterals(source) {
  let output = ""
  let index = 0
  let blockDepth = 0
  let lineComment = false
  let quote = null
  let escaped = false

  while (index < source.length) {
    const current = source[index]
    const next = source[index + 1]

    if (lineComment) {
      if (current === "\n") {
        lineComment = false
        output += "\n"
      } else {
        output += " "
      }
      index += 1
      continue
    }

    if (blockDepth > 0) {
      if (current === "/" && next === "-") {
        blockDepth += 1
        output += "  "
        index += 2
      } else if (current === "-" && next === "/") {
        blockDepth -= 1
        output += "  "
        index += 2
      } else {
        output += current === "\n" ? "\n" : " "
        index += 1
      }
      continue
    }

    if (quote !== null) {
      if (escaped) {
        escaped = false
      } else if (current === "\\") {
        escaped = true
      } else if (current === quote) {
        quote = null
      }
      output += current === "\n" ? "\n" : " "
      index += 1
      continue
    }

    if (current === "-" && next === "-") {
      lineComment = true
      output += "  "
      index += 2
    } else if (current === "/" && next === "-") {
      blockDepth = 1
      output += "  "
      index += 2
    } else if (current === '"') {
      quote = current
      output += " "
      index += 1
    } else {
      output += current
      index += 1
    }
  }

  return output
}

function scanForbiddenTokens(files) {
  let clean = true
  for (const file of files) {
    const source = stripCommentsAndLiterals(readFileSync(file, "utf8"))
    for (const match of source.matchAll(FORBIDDEN_TOKEN)) {
      const line = source.slice(0, match.index).split("\n").length
      fail(`${file}:${line}: forbidden Lean token ${JSON.stringify(match[0])}`)
      clean = false
    }
  }
  return clean
}

function runLean(file) {
  const lake = path.join(process.env.HOME ?? "", ".elan/bin/lake")
  const result = spawnSync(lake, ["env", "lean", file], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
  return {
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    status: result.error === undefined ? (result.status ?? 1) : 1,
    error: result.error,
  }
}

function enumerateDeclarations(library, tempDir) {
  const file = path.join(tempDir, "ListDeclarations.lean")
  writeFileSync(
    file,
    `import ${library}\nimport Lean.Elab.Command\n\nopen Lean Elab Command\n\nelab \"#tsl_list_declarations\" : command => do\n  for (name, _) in (\u2190 getEnv).constants.toList do\n    if (\`${library}).isPrefixOf name then\n      logInfo m!\"${DECLARATION_MARKER}{name}\"\n\n#tsl_list_declarations\n`,
  )
  const result = runLean(file)
  if (result.error !== undefined) throw result.error
  if (result.status !== 0) throw new Error(`could not enumerate declarations:\n${result.output}`)

  const prefix = `${library}.`
  return [...new Set(
    result.output
      .split(/\r?\n/)
      .filter((line) => line.includes(DECLARATION_MARKER))
      .map((line) => line.slice(line.indexOf(DECLARATION_MARKER) + DECLARATION_MARKER.length).trim())
      .filter((name) => name.startsWith(prefix)),
  )].sort()
}

function auditDeclarationAxioms(library, declarations, tempDir) {
  if (declarations.length === 0) return true
  const file = path.join(tempDir, "PrintAxioms.lean")
  writeFileSync(file, `import ${library}\n\n${declarations.map((name) => `#print axioms ${name}`).join("\n")}\n`)
  const result = runLean(file)
  if (result.error !== undefined) throw result.error
  if (result.status !== 0) throw new Error(`could not print declaration axioms:\n${result.output}`)

  let clean = true
  const reportPattern = /'([^']+)' depends on axioms: \[([^\]]*)\]/g
  for (const match of result.output.matchAll(reportPattern)) {
    const declaration = match[1]
    const axioms = match[2]
      .split(",")
      .map((axiom) => axiom.trim())
      .filter(Boolean)
    for (const axiom of axioms) {
      if (ALLOWED_AXIOMS.has(axiom)) continue
      fail(`${declaration} depends on disallowed axiom ${axiom}`)
      clean = false
    }
  }
  return clean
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

  const sourceClean = scanForbiddenTokens(files)
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "tslean-axioms-"))
  try {
    const declarations = enumerateDeclarations(library, tempDir)
    const axiomsClean = auditDeclarationAxioms(library, declarations, tempDir)
    if (sourceClean && axiomsClean) {
      console.log(`check-lean-axioms: ${library}: ${files.length} source files, ${declarations.length} declarations, clean`)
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
