# Panel de administración (documento histórico)

> Estado actual y referencia técnica vigente: [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md) y [`AGENTS.md`](../../AGENTS.md). El panel ya está implementado y desplegado; este archivo conserva el registro de la construcción inicial.

Branch `feat/admin-panel` · delivery: ask-on-risk · tests: `npm run build`, `npm test`, `npm run check:links`

## Specs
S1-S11: see `odd/admin-design.md` (binding design and foundation contracts).

## Tasks
- T1 Foundation (S6, S8, S11, content in database): delegated, done, commit cc5f271, 94/94. Independent verification pending.
- T2 Backups and schedule (S3, S9): pending.
- T3 Users and dashboard (S1, S2): pending.
- T4 Content, certificates, inconsistencies (S5): pending.
- T5 Export/import and settings (S4, S7): pending.

## Log
L1 User's request: the eleven-section admin panel message (2026-12-17); content decision: "Pasarlo a base de datos".
L2 Favicon requested; final ask: "usa un favicon que no sea oficila, sino creado por nosotros". Done.
L3 Data copy taken before the upgrade: backups/course-antes-del-panel.db. RDD is off globally.
L4 Merged B-E (panel/*), fixed ignored backups API folder, certificate PDF brand mismatch, nav entry, select overflow. Browser-checked: all pages load, backup created, suspend blocks login, reset link round trip. Independent verification of the whole panel in progress.
