// DoD 3 — every ```typescript fence in spec/ compiles (SPD-C1 #4).
// Runs the installed `tsc` CLI (TypeScript 7 / tsgo — the JS API surface was
// removed in 7.0, so gates drive the stable CLI, not ts.transpileModule).
// DP-0 posture: --noResolve (syntax + local semantics, imports unresolved —
// there are no package types yet). Upgrade to full resolution + path mapping
// at DP-1; recorded standing gap in spec/process/definitions-of-done.md.
// ```ts fences are reference-only by convention and are not compiled
// (qadi AGENTS §12 fence-language rule; the lesson of its CCR-QD-077).
import "../../scripts/lib/handed-over.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { walk, extractFences, fail } from "./lib/gate.mjs";

const fences = [];
for (const f of walk("spec", ".md")) {
  const lines = fs.readFileSync(f, "utf8").split("\n");
  for (const b of extractFences(lines, "typescript")) {
    fences.push({ file: f, line: b.line, body: b.body.join("\n") });
  }
}
if (fences.length === 0) {
  console.log("check-doc-examples: 0 typescript fences OK");
  process.exit(0);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "el-doc-examples-"));
try {
  const files = fences.map((b, i) => {
    const p = path.join(tmp, `fence-${String(i).padStart(3, "0")}.ts`);
    fs.writeFileSync(p, b.body);
    return p;
  });
  let out = "";
  try {
    execFileSync("pnpm", ["exec", "tsc", "--noEmit", "--noResolve", "--strict", "--target", "es2022", ...files], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    out = `${e.stdout ?? ""}${e.stderr ?? ""}`;
  }
  // tsc 7 emits classic format: <relative-path>(line,col): error TSxxxx: message
  for (const m of out.matchAll(/fence-(\d+)\.ts\((\d+),(\d+)\): error (TS\d+): (.*)/g)) {
    const b = fences[Number(m[1])];
    fail(`${b.file}:${b.line + Number(m[2]) - 1}:${m[3]} ${m[4]} ${m[5].trim()}`);
  }
  if (process.exitCode === 1) {
    console.error("check-doc-examples: tsc output:\n" + out);
  } else {
    console.log(`check-doc-examples: ${fences.length} typescript fences OK (tsc 7, --noResolve, DP-0 posture)`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
