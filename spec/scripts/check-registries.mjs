// DoD 1 — registry <-> disk bidirectionality (EL-PROC-01 §6, SPD-C1 #1).
import fs from "node:fs";
import path from "node:path";
import { walk, loadRegistry, fail } from "./lib/gate.mjs";

const SPEC = "spec";
let checked = 0;
for (const reg of walk(SPEC, "index.yaml")) {
  const dir = path.dirname(reg);
  const doc = loadRegistry(reg);
  checked++;
  const onDisk = new Set(
    fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => e.isFile() && e.name.endsWith(".md") && e.name !== "README.md")
      .map(e => e.name)
  );
  const registered = new Set();
  for (const e of doc.entries) {
    if (!fs.existsSync(path.join(dir, e.file))) fail(`${reg}: entry ${e.id} -> "${e.file}" does not exist`);
    else registered.add(e.file);
  }
  for (const f of onDisk) if (!registered.has(f)) fail(`${reg}: orphan document "${f}" not in registry`);
}
console.log(`check-registries: ${checked} registries OK`);
