for (const f of ["main", "other"]) { let r: unknown; try { r = (await import(`./${f}.ts`)).total(1) } catch (e) { r = String(e) } console.log(`${f}.ts total(1):`, r) }
