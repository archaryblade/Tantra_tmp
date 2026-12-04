# Tantra Nous Refactor Report

## Baseline

Recorded prior to any code modifications (`2026-12-02`):

- **Environment**: Node `v22.23.5`, no `.git` repository present in workspace (commits/`git mv` unavailable; standard file moves used instead).
- **Dependencies & Lockfile**:
  - `typescript`: `7.0.2` (matches `^7.0.2`)
  - `vite`: `8.4.1` (matches `^8.3.0`)
  - `electron`: `45.6.0` (matches `^45.5.0`)
  - `esbuild`: `0.28.2`, `tsx`: `4.23.15`, `react`: `19.3.1`
  - Generated `package-lock.json` (`177,315` bytes) via `npm install --package-lock-only --ignore-scripts`.
  - `npm` engine warning observed:
    `npm warn EBADENGINE Unsupported engine { package: 'ts-fsrs@6.0.1', required: { node: '>=24.0.0' }, current: { node: 'v22.23.5', npm: '10.9.9' } }`
- **Commands**:
  - `npm run lint` (`tsc --noEmit`): **PASS** (0 errors, 0 warnings). Note: `tsconfig.json` already has `"strict": true`.
  - `npm test` (`tsx scripts/run-tests.ts`): **PASS** (`ALL 17 TEST SUITES PASSED`). No UI or server integration tests exist yet.
  - `npm run build` (`vite build`): **PASS** (`✓ built in 3.24s`), with warning:
    `[plugin builtin:vite-reporter] (!) Some chunks are larger than 500 kB after minification` (`dist/assets/index--d_Zmo9g.js` `3,379.93 kB`, `dist/assets/ort-wasm-simd-threaded.jsep-6MnTkKum.wasm` `24,911.18 kB`).
  - `npm run desktop:prep` (`node scripts/build-desktop.mjs`): **PASS** (`Prepared Electron app-runtime at /app/applet/dist-electron/app-runtime`).
- **Pre-existing partial completions observed in workspace**:
  - `src/components/SettingsDrawer.tsx` (`310` lines) and `src/components/AcademicSetupModal.tsx` (`489` lines) already split into `src/components/settings/` and `src/components/setup/`.
  - `src/lib/format.ts`, `src/lib/math.ts`, `src/lib/safeStorage.ts` already exist; `JSON.parse(JSON.stringify(` occurrences in `src/` already `0`.
  - `server.ts` already defaults `bindHost` to `127.0.0.1` (using `TANTRA_LAN`), but lacks `TANTRA_ALLOW_LAN`, loopback `Host` header check, non-GET `Origin` check, `bin/tantra.mjs --lan`, and `scripts/server-test.ts`.
- **Codebase baseline counts**:
  - `src/App.tsx`: `3,594` lines
  - `src/components/PlannerView.tsx`: `2,417` lines
  - `src/components/GuidedTaskWizard.tsx`: `2,081` lines
  - `src/components/SettingsDrawer.tsx`: `310` lines (`src/components/settings/`: 5 files)
  - `src/components/AcademicSetupModal.tsx`: `489` lines (`src/components/setup/`: 6 files)
  - `src/lib/migrate.ts`: `1,435` lines
  - `server.ts`: `1,357` lines
  - `src/lib/`: `29` files, `24,143` lines total
  - `mutateDb(` calls in `src/`: `98` total (`61` with callback > 3 lines)
  - `Date.now()` in `src/lib/`: `86`; `new Date()` (argless) in `src/lib/`: `11`
  - `localStorage.` direct accesses in `src/`: `16`
  - `Math.max`/`Math.min` nested clamp-like patterns in `src/`: `34`
  - Repeated Tailwind class runs in `src/`:
    - `flex flex-wrap items-center justify-between gap-2`: `42`
    - `flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100`: `4`
    - `text-[11px] text-slate-500 dark:text-slate-400`: `42`
    - `text-xs text-slate-500 dark:text-slate-400`: `34`
    - `text-xs font-medium text-slate-700 dark:text-slate-300`: `26`
    - `text-lg font-semibold text-slate-900 dark:text-slate-100`: `26`
    - inline `accentColor: 'var(--accent-primary)'`: `0`

## Bugs fixed

_(To be populated as phases complete)_

## Duplication removed

_(To be populated as phases complete)_

## Behavior changes

_(To be populated as phases complete)_

## Decisions

- `.git` is not initialized in `/app/applet`, so per-step git commits and `git mv` are unavailable; file moves use standard filesystem moves and edits are kept minimal and cleanly structured.

## Skipped

_(None yet)_

## Not changed and why

_(To be populated as phases complete)_

## Remaining risks

_(To be populated as phases complete)_

## Follow-up work

_(To be populated as phases complete)_
