# Tantra Nous

Bilingual (English & Sinhala) smart study, syllabus, past-paper, focus, and training planner.

## Run Locally

**Prerequisites:** Node.js `>=24.0.0` (required by `ts-fsrs`)

1. Install dependencies:
   `npm install`
2. Start the app (binds `127.0.0.1` loopback by default):
   `npm run dev`
3. Optional global CLI (`tantra start`):
   `npm run install-cli`
   Then launch from anywhere with `tantra start` (or `tantra start --bg --open`).

## Network Binding & Security

- By default, the Express server and Vite dev server bind strictly to `127.0.0.1` (loopback only) and reject non-loopback `Host` headers and cross-origin `Origin` writes with HTTP `403`.
- To expose the server on your local network (for example, to access from another device):
  - Pass `--lan` (`npm run start -- --lan` or `tantra start --lan`) or set `TANTRA_ALLOW_LAN=1`, which binds `0.0.0.0`.
  - Pass `--host <addr>` (`server.ts --host <addr>`) to bind a specific interface address.
  - **Warning:** Workspace routes (`/db.json`, `/api/worklog`, `/api/import`) have no authentication; anyone on the same network can read, overwrite, or wipe your workspace when bound to a non-loopback address.

## Desktop Packaging (Linux Sandbox)

- The `.deb` package installs Chromium with the OS sandbox enabled and is the safer choice on Linux.
- The `AppImage` runs with `--no-sandbox` by default because FUSE mounts AppImages `nosuid` and Ubuntu 24.04+ AppArmor restricts unprivileged user namespaces. On systems where user namespaces are permitted, you can opt back into sandboxing with `TANTRA_SANDBOX=1`.
