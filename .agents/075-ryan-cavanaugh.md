# 075 — Ryan Cavanaugh

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** TS Compiler API architecture
**PRD anchors:** §20.1 extractor, §6.2

## Why this engineer
Cavanaugh's 'Architectural Overview' is the definitive on-ramp to Program/TypeChecker: binder, checker, symbol tables, module resolution. Effect Lean's extractor is a client of exactly this API and inherits its soundness assumptions.

## References for Effect Lean
**Key works**
- [microsoft/TypeScript — Compiler API / wiki ('Architectural Overview' by Ryan Cavanaugh & team)](https://github.com/microsoft/TypeScript/wiki/Architectural-Overview) — GitHub wiki of microsoft/TypeScript, 2017. THE first-read document for anyone writing a tool on Program/TypeChecker: describes parser, checker, binder, symbol tables.
- **TypeScript 2.x–5.x compiler API discussions/issues (Ryan's answers on api-checker usage)** — GitHub issues in microsoft/TypeScript. Definitive answers on how to correctly drive createProgram with module resolution and avoid checker-API pitfalls.

**Repos & tools**
- [microsoft/TypeScript](https://github.com/microsoft/TypeScript) — His primary venue; wiki Architectural Overview lives here.

## Study first
1. TypeScript wiki: Architectural Overview
