import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import {
  formatDailyBackupName,
  formatHourlyBackupName,
  formatWeeklyBackupName,
  rotateDbBackups,
  writePreMigrationBackup,
  writePreMigrationBackupSync,
} from '../server/backups.ts';
import { buildSignedLeaderboardPacket } from '../src/lib/leaderboard.ts';
import { createBlankPlanConfig, createEmptyWorklogDb } from '../src/lib/planImport.ts';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function findNonLoopbackIpv4(): string | null {
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const addr of list) {
      if (addr.family === 'IPv4' && !addr.internal && addr.address) {
        return addr.address;
      }
    }
  }
  return null;
}

function canConnectTcp(host: string, port: number, timeoutMs = 1000): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    const done = (ok: boolean) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs, () => done(false));
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
  });
}

function waitForPort(port: number, host = '127.0.0.1', timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = net.createConnection({ port, host });
      sock.once('connect', () => {
        sock.destroy();
        resolve();
      });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() >= deadline) {
          reject(new Error(`Timed out waiting for ${host}:${port}`));
          return;
        }
        setTimeout(attempt, 120);
      });
    };
    attempt();
  });
}

function httpRequest(options: {
  host?: string;
  port: number;
  method?: string;
  path: string;
  headers?: Record<string, string>;
  body?: unknown;
}): Promise<{ status: number; headers: http.IncomingHttpHeaders; raw: string; json: any }> {
  return new Promise((resolve, reject) => {
    const payload = options.body !== undefined ? JSON.stringify(options.body) : undefined;
    const req = http.request(
      {
        host: options.host || '127.0.0.1',
        port: options.port,
        method: options.method || 'GET',
        path: options.path,
        headers: {
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': String(Buffer.byteLength(payload)),
              }
            : {}),
          ...options.headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json: any = null;
          try {
            json = JSON.parse(raw);
          } catch {
            // Non-JSON response allowed
          }
          resolve({ status: res.statusCode || 0, headers: res.headers, raw, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function stopChild(child: ChildProcess | null) {
  if (!child || child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function runCoreServerTests() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-server-test-'));
  const port = await getFreePort();
  const tsxBin = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');

  let child: ChildProcess | null = null;
  let stderr = '';
  try {
    child = spawn(process.execPath, [tsxBin, 'server.ts', '--port', String(port)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        TANTRA_DATA_DIR: dataDir,
        TANTRA_PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stderr?.on('data', (d) => {
      stderr += String(d);
    });

    await waitForPort(port);

    // 1. GET /api/bootstrap returns db and plan
    const bootRes = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(bootRes.status, 200, `Expected 200 on bootstrap, got ${bootRes.status}: ${bootRes.raw}`);
    assert.ok(bootRes.json && typeof bootRes.json.db === 'object', 'bootstrap must include db');
    assert.ok(bootRes.json && typeof bootRes.json.plan === 'object', 'bootstrap must include plan');
    const initialRev = Number(bootRes.json.db.rev);
    assert.ok(initialRev >= 1, 'initial rev should be >= 1');

    // 2. Network hardening in loopback mode
    const nonLoopbackIp = findNonLoopbackIpv4();
    if (nonLoopbackIp) {
      const reachable = await canConnectTcp(nonLoopbackIp, port);
      assert.equal(
        reachable,
        false,
        `Default loopback server must refuse TCP connections on ${nonLoopbackIp}:${port}`
      );
    }

    const evilHostRes = await httpRequest({
      port,
      path: '/api/bootstrap',
      headers: { Host: 'evil.example' },
    });
    assert.equal(evilHostRes.status, 403, `Expected 403 for evil Host header, got ${evilHostRes.status}`);

    const foreignOriginRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/worklog',
      headers: { Origin: 'https://evil.example' },
      body: bootRes.json.db,
    });
    assert.equal(
      foreignOriginRes.status,
      403,
      `Expected 403 for foreign Origin POST, got ${foreignOriginRes.status}`
    );

    // 3. POST /api/worklog with stale rev returns 409 with current db
    const stalePayload = { ...bootRes.json.db, rev: initialRev + 99 };
    const staleRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/worklog',
      body: stalePayload,
    });
    assert.equal(staleRes.status, 409, `Expected 409 for stale rev, got ${staleRes.status}`);
    assert.equal(staleRes.json?.rev, initialRev);
    assert.ok(staleRes.json?.db && staleRes.json.db.rev === initialRev, '409 must include current db');

    // 4. POST /api/worklog with current rev succeeds and rev increases by 1
    const validPayload = {
      ...bootRes.json.db,
      userProfile: { displayName: 'Integration Tester' },
      rev: initialRev,
    };
    const saveRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/worklog',
      body: validPayload,
    });
    assert.equal(saveRes.status, 200, `Expected 200 on valid save, got ${saveRes.status}: ${saveRes.raw}`);
    assert.equal(saveRes.json?.rev, initialRev + 1);

    // Verify persisted in SQLite tantra.db without rewriting db.json on every edit
    assert.equal(fs.existsSync(path.join(dataDir, 'tantra.db')), true, 'tantra.db SQLite file must exist');
    assert.equal(fs.existsSync(path.join(dataDir, 'db.json')), false, 'db.json must NOT be created/rewritten on normal SQLite edits');
    const bootAfterSave = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(bootAfterSave.status, 200);
    assert.equal(bootAfterSave.json?.db?.rev, initialRev + 1);
    assert.equal(bootAfterSave.json?.db?.userProfile?.displayName, 'Integration Tester');
    const dbJsonExport = await httpRequest({ port, path: '/db.json' });
    assert.equal(dbJsonExport.status, 200);
    assert.equal(dbJsonExport.json?.userProfile?.displayName, 'Integration Tester');

    // 5. POST /api/import with reset_blank resets the workspace
    const resetRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/import',
      body: { mode: 'reset_blank' },
    });
    assert.equal(resetRes.status, 200, `Expected 200 on reset_blank, got ${resetRes.status}`);
    assert.equal(resetRes.json?.db?.userProfile, undefined);
    assert.equal(resetRes.json?.db?.rev, initialRev + 2);

    // 6. Future schemaVersion (v99) returns HTTP 500, leaves db.json byte-identical, and creates no corrupt backup
    const dbFilePath = path.join(dataDir, 'db.json');
    const futurePayload = JSON.stringify({ schemaVersion: 99, rev: 12, futureData: { keep: 'intact' } }, null, 2);
    fs.writeFileSync(dbFilePath, futurePayload, 'utf8');

    const futureBootRes = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(futureBootRes.status, 500, `Expected 500 for v99 bootstrap, got ${futureBootRes.status}`);
    assert.match(String(futureBootRes.json?.error || ''), /schemaVersion 99/);

    const futureDbRes = await httpRequest({ port, path: '/db.json' });
    assert.equal(futureDbRes.status, 500, `Expected 500 for v99 /db.json, got ${futureDbRes.status}`);

    const futureSaveRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/worklog',
      body: { ...validPayload, rev: 12 },
    });
    assert.equal(futureSaveRes.status, 500, `Expected 500 when saving over v99 db.json, got ${futureSaveRes.status}`);

    assert.equal(fs.readFileSync(dbFilePath, 'utf8'), futurePayload, 'v99 db.json must stay byte-identical');
    assert.equal(
      fs.readdirSync(dataDir).some((f) => f.startsWith('db.json.corrupt-')),
      false,
      'v99 db.json must NOT produce a corrupt backup'
    );

    // 7. Corrupt db.json is preserved as db.json.corrupt-* rather than overwritten
    const corruptPayload = '{ this is definitely invalid json !!!';
    fs.writeFileSync(dbFilePath, corruptPayload, 'utf8');

    const corruptRes = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(corruptRes.status, 500, `Expected 500 when live db.json is corrupt, got ${corruptRes.status}`);

    const files = fs.readdirSync(dataDir);
    const corruptBackup = files.find((f) => f.startsWith('db.json.corrupt-'));
    assert.ok(corruptBackup, `Expected db.json.corrupt-* in ${dataDir}, got: ${files.join(', ')}`);
    const preservedContent = fs.readFileSync(path.join(dataDir, corruptBackup), 'utf8');
    assert.equal(preservedContent, corruptPayload);
    // 8. CSP allows https: images & package.json defaults do not hardcode --lan
    const csp = String(bootRes.headers['content-security-policy'] || '');
    assert.match(csp, /img-src[^;]*https:/, `Expected CSP img-src to allow https:, got: ${csp}`);

    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    assert.equal(String(pkg.scripts?.dev || '').includes('--lan'), false, 'package.json dev script must not hardcode --lan');
    assert.equal(String(pkg.scripts?.start || '').includes('--lan'), false, 'package.json start script must not hardcode --lan');

    // 9. /ws/portal multi-viewer targeted WebRTC signaling + socket error resilience
    const portalRes = await httpRequest({ port, method: 'POST', path: '/api/portal/session' });
    assert.equal(portalRes.status, 200);
    const { roomId, hostToken, viewerToken } = portalRes.json;

    const connectWs = (role: string, token: string) =>
      new Promise<{ ws: WebSocket; authOk: any; messages: any[] }>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/portal`);
        const messages: any[] = [];
        ws.on('message', (buf) => {
          const parsed = JSON.parse(buf.toString('utf8'));
          messages.push(parsed);
          if (parsed.type === 'auth_ok') {
            resolve({ ws, authOk: parsed, messages });
          }
        });
        ws.on('open', () => {
          ws.send(JSON.stringify({ type: 'auth', roomId, role, token }));
        });
        ws.on('error', reject);
      });

    const hostConn = await connectWs('host', hostToken);
    const viewer1Conn = await connectWs('viewer', viewerToken);
    const viewer2Conn = await connectWs('viewer', viewerToken);
    const v1Id = viewer1Conn.authOk.viewerId;
    const v2Id = viewer2Conn.authOk.viewerId;
    assert.ok(v1Id && v2Id && v1Id !== v2Id, 'Each viewer must receive a unique viewerId');

    await new Promise((r) => setTimeout(r, 80));
    const hostPeerStates = hostConn.messages.filter((m) => m.type === 'peer_state');
    const latestState = hostPeerStates[hostPeerStates.length - 1]?.state;
    assert.equal(latestState?.viewerCount, 2);
    assert.deepEqual(new Set(latestState?.viewerIds), new Set([v1Id, v2Id]));

    // Targeted offer from host reaches only viewer1
    hostConn.ws.send(
      JSON.stringify({ type: 'rtc_offer', targetViewerId: v1Id, payload: { sdp: 'offer-v1' } })
    );
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(
      viewer1Conn.messages.some((m) => m.type === 'rtc_offer' && m.payload?.sdp === 'offer-v1'),
      'viewer1 must receive targeted rtc_offer'
    );
    assert.equal(
      viewer2Conn.messages.some((m) => m.type === 'rtc_offer'),
      false,
      'viewer2 must NOT receive offer targeted at viewer1'
    );

    // Answer from viewer2 reaches host tagged with viewer2's viewerId
    viewer2Conn.ws.send(JSON.stringify({ type: 'rtc_answer', payload: { sdp: 'ans-v2' } }));
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(
      hostConn.messages.some(
        (m) => m.type === 'rtc_answer' && m.viewerId === v2Id && m.payload?.sdp === 'ans-v2'
      ),
      'host must receive rtc_answer tagged with viewerId'
    );

    // Abrupt socket reset / invalid WS frame must NOT crash server
    await new Promise<void>((resolve) => {
      const rawSock = net.createConnection({ port, host: '127.0.0.1' }, () => {
        rawSock.write(
          `GET /ws/portal HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
        setTimeout(() => {
          rawSock.write(Buffer.from([0xff, 0xff, 0x00, 0x00]));
          rawSock.resetAndDestroy?.() ?? rawSock.destroy();
          resolve();
        }, 50);
      });
      rawSock.on('error', () => resolve());
    });
    await new Promise((r) => setTimeout(r, 80));

    hostConn.ws.close();
    viewer1Conn.ws.close();
    viewer2Conn.ws.close();

    const postWsBoot = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(postWsBoot.status, 200, 'Server must remain healthy after malformed WS socket reset');

    // 9b. GET /api/portal/agent returns companion host agent script
    const agentRes = await httpRequest({ port, path: '/api/portal/agent' });
    assert.equal(agentRes.status, 200, `Expected 200 for /api/portal/agent, got ${agentRes.status}`);
    assert.ok(agentRes.raw.includes('portal-host-agent') || agentRes.raw.includes('WebSocket'), 'Expected agent JS payload');

    // 9c. Video wallpaper registration + Range-capable disk streaming
    const fakeVideoPath = path.join(dataDir, 'sample-loop.mp4');
    const fakeVideoBytes = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    fs.writeFileSync(fakeVideoPath, fakeVideoBytes, 'utf8');
    const regRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/wallpapers/register',
      body: { files: [{ filePath: fakeVideoPath, name: 'Loop Sample' }] },
    });
    assert.equal(regRes.status, 200, `Expected 200 on /api/wallpapers/register, got ${regRes.status}: ${regRes.raw}`);
    const streamUrl = String(regRes.json?.items?.[0]?.url || '');
    assert.ok(streamUrl.startsWith('/api/wallpapers/stream?id='), `Unexpected streamUrl: ${streamUrl}`);

    const fullStreamRes = await httpRequest({ port, path: streamUrl });
    assert.equal(fullStreamRes.status, 200);
    assert.equal(fullStreamRes.raw, fakeVideoBytes);
    assert.equal(fullStreamRes.headers['accept-ranges'], 'bytes');

    const rangeStreamRes = await httpRequest({
      port,
      path: streamUrl,
      headers: { Range: 'bytes=0-15' },
    });
    assert.equal(rangeStreamRes.status, 206, `Expected 206 Partial Content for Range request, got ${rangeStreamRes.status}`);
    assert.equal(rangeStreamRes.headers['content-range'], `bytes 0-15/${fakeVideoBytes.length}`);
    assert.equal(rangeStreamRes.raw, fakeVideoBytes.slice(0, 16));

    // 9d. Tamper-resistant Leaderboard SQLite persistence + >1MB avatar/worklog limit
    const lbPlan = createBlankPlanConfig();
    const lbDb = createEmptyWorklogDb();
    lbDb.userProfile = { displayName: 'Peer Server Test' };
    lbDb.leaderboardPrivacy = {
      shareStudyTime: true,
      shareExercises: false,
      sharePapersXp: true,
      shareInsights: false,
      shareStudyRoom: false,
    };
    const signedPeer = await buildSignedLeaderboardPacket({
      db: lbDb,
      plan: lbPlan,
      seq: 2,
      issuedAt: Date.now(),
    });
    assert.ok(signedPeer, 'Expected buildSignedLeaderboardPacket to produce a signed packet');

    const postPeerRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/leaderboard/peers',
      body: signedPeer,
    });
    assert.equal(postPeerRes.status, 200, `Expected 200 posting valid signed peer, got ${postPeerRes.status}: ${postPeerRes.raw}`);

    const getPeersRes = await httpRequest({ port, path: '/api/leaderboard/peers' });
    assert.equal(getPeersRes.status, 200);
    assert.ok(
      Array.isArray(getPeersRes.json?.peers) &&
        getPeersRes.json.peers.some((p: { pubKey?: string; seq?: number }) => p.pubKey === signedPeer!.pubKey && p.seq === 2),
      'Persisted signed peer must be returned from SQLite'
    );

    const forgedPeerRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/leaderboard/peers',
      body: { ...signedPeer, displayName: 'Forged Name' },
    });
    assert.equal(forgedPeerRes.status, 400, `Tampered peer packet must return 400, got ${forgedPeerRes.status}`);

    const rollbackPeerRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/leaderboard/peers',
      body: signedPeer,
    });
    assert.equal(rollbackPeerRes.status, 409, `Duplicate/rollback sequence must return 409, got ${rollbackPeerRes.status}`);

    // >1MB JSON payload (e.g. avatar/attachments under 5MB ceiling) must NOT fail with 413
    const currentBoot = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(currentBoot.status, 200);
    const largeRes = await httpRequest({
      port,
      method: 'POST',
      path: '/api/worklog',
      body: {
        ...currentBoot.json.db,
        userProfile: {
          ...(currentBoot.json.db?.userProfile || {}),
          displayName: 'Large Save Test',
          targetTrackNote: 'x'.repeat(1_300_000),
        },
        rev: currentBoot.json.db.rev,
      },
    });
    assert.equal(largeRes.status, 200, `Expected >1MB JSON payload to succeed under 5MB limit, got ${largeRes.status}`);
  } catch (err) {
    if (stderr) console.error('Server stderr:\n', stderr);
    throw err;
  } finally {
    await stopChild(child);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  // 10. --lan starts and prints multi-line security warning
  const lanDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-lan-test-'));
  const lanPort = await getFreePort();
  let lanChild: ChildProcess | null = null;
  let lanStderr = '';
  try {
    lanChild = spawn(process.execPath, [tsxBin, 'server.ts', '--port', String(lanPort), '--lan'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        TANTRA_DATA_DIR: lanDir,
        TANTRA_PORT: String(lanPort),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    lanChild.stderr?.on('data', (d) => {
      lanStderr += String(d);
    });
    await waitForPort(lanPort);
    const lanBoot = await httpRequest({ port: lanPort, path: '/api/bootstrap' });
    assert.equal(lanBoot.status, 200);
    assert.match(lanStderr, /\[SECURITY WARNING\]/, 'Expected [SECURITY WARNING] in LAN mode');
    assert.match(lanStderr, /NO authentication/i, 'Expected unauthenticated warning line');
  } finally {
    await stopChild(lanChild);
    fs.rmSync(lanDir, { recursive: true, force: true });
  }

  console.log('PASS: Server integration & security tests (loopback, CSP, WS multi-viewer & error resilience, --lan warning, rev, corrupt preservation)');
}

async function runBackupRetentionTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-backup-test-'));
  try {
    const dbFile = path.join(tmpDir, 'db.json');
    const backupsDir = path.join(tmpDir, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });

    // Legacy flat backup file must never be touched or deleted
    const legacyFlat = path.join(backupsDir, 'db-2026-11-30-1200.json');
    fs.writeFileSync(legacyFlat, '{"legacy":true}', 'utf8');

    // Simulate a 30-hour session starting 2026-12-01T00:10:00Z
    const startMs = Date.UTC(2026, 11, 1, 0, 10, 0);
    for (let h = 0; h < 30; h++) {
      const now = new Date(startMs + h * 3600_000);
      fs.writeFileSync(dbFile, JSON.stringify({ hour: h }), 'utf8');
      await rotateDbBackups(dbFile, backupsDir, now);
    }

    // Also test a second write in the final hour does NOT overwrite the hour-start snapshot
    const finalHour = new Date(startMs + 29 * 3600_000);
    fs.writeFileSync(dbFile, JSON.stringify({ hour: 999 }), 'utf8');
    await rotateDbBackups(dbFile, backupsDir, new Date(finalHour.getTime() + 15 * 60_000));
    const latestHourlyFile = path.join(backupsDir, 'hourly', formatHourlyBackupName(finalHour));
    assert.deepEqual(JSON.parse(fs.readFileSync(latestHourlyFile, 'utf8')), { hour: 29 });

    // Retention assertions: <= 24 hourly files, oldest < 24h before finalHour
    const hourlyFiles = fs.readdirSync(path.join(backupsDir, 'hourly')).sort();
    assert.equal(hourlyFiles.length, 24, `Expected 24 hourly backups, got ${hourlyFiles.length}`);
    const expectedOldestHour = new Date(startMs + (30 - 24) * 3600_000);
    assert.equal(hourlyFiles[0], formatHourlyBackupName(expectedOldestHour));

    // Daily backup from previous day (2026-12-01) still exists alongside 2026-12-02
    const dailyFiles = fs.readdirSync(path.join(backupsDir, 'daily')).sort();
    assert.deepEqual(dailyFiles, [
      formatDailyBackupName(new Date(startMs)),
      formatDailyBackupName(finalHour),
    ]);

    // Weekly Monday naming check (2026-12-01 is Tuesday -> Monday is 2026-11-30)
    const weeklyFiles = fs.readdirSync(path.join(backupsDir, 'weekly')).sort();
    assert.deepEqual(weeklyFiles, [formatWeeklyBackupName(new Date(startMs))]);
    assert.equal(weeklyFiles[0], 'db-week-20261130.json');

    // Legacy flat file untouched
    assert.equal(fs.readFileSync(legacyFlat, 'utf8'), '{"legacy":true}');

    // Pre-migration backups keep newest 5 (both async and sync)
    for (let i = 0; i < 6; i++) {
      await writePreMigrationBackup(dbFile, backupsDir, 1, new Date(startMs + i * 1000));
    }
    const syncPreMig = writePreMigrationBackupSync(dbFile, backupsDir, 1, new Date(startMs + 6 * 1000));
    assert.ok(syncPreMig && fs.existsSync(syncPreMig), 'writePreMigrationBackupSync must create backup');
    const preMigFiles = fs.readdirSync(path.join(backupsDir, 'pre-migration')).sort();
    assert.equal(preMigFiles.length, 5);

    console.log('PASS: Tiered backup retention tests (30h hourly=24, daily prev-day retained, weekly Monday, pre-migration=5, legacy untouched)');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runPortLoopbackTest() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-port-loopback-'));
  const port = await getFreePort();
  const tsxBin = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
  let child: ChildProcess | null = null;
  let stderr = '';
  try {
    const cleanEnv = { ...process.env };
    delete cleanEnv.TANTRA_PORT;
    delete cleanEnv.K_SERVICE;
    delete cleanEnv.CLOUD_RUN_JOB;
    delete cleanEnv.TANTRA_ALLOW_LAN;
    child = spawn(process.execPath, [tsxBin, 'server.ts'], {
      cwd: process.cwd(),
      env: {
        ...cleanEnv,
        NODE_ENV: 'production',
        TANTRA_DATA_DIR: dataDir,
        PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stderr?.on('data', (d) => {
      stderr += String(d);
    });
    await waitForPort(port);
    const bootRes = await httpRequest({ port, path: '/api/bootstrap' });
    assert.equal(bootRes.status, 200, `Expected 200 when PORT=${port} set locally, got ${bootRes.status}`);
    const nonLoopbackIp = findNonLoopbackIpv4();
    if (nonLoopbackIp) {
      const reachable = await canConnectTcp(nonLoopbackIp, port);
      assert.equal(
        reachable,
        false,
        `Local PORT=${port} run must remain bound to 127.0.0.1 and refuse ${nonLoopbackIp}:${port}`
      );
    }
    console.log('PASS: Local PORT env binding stays on 127.0.0.1 loopback by default');
  } finally {
    await stopChild(child);
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (stderr && stderr.toLowerCase().includes('unhandled')) {
      throw new Error(`Unexpected stderr in PORT loopback test: ${stderr}`);
    }
  }
}

async function runDoomEasterEggTests() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-doom-test-'));
  const tsxBin = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');

  const startTestServer = async (port: number) => {
    const child = spawn(process.execPath, [tsxBin, 'server.ts', '--port', String(port)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        TANTRA_DATA_DIR: dataDir,
        TANTRA_PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForPort(port);
    return child;
  };

  let child: ChildProcess | null = null;
  try {
    const port1 = await getFreePort();
    child = await startTestServer(port1);

    const statusBefore = await httpRequest({ port: port1, path: '/api/easter-egg/status' });
    assert.equal(statusBefore.status, 200);
    assert.equal(statusBefore.json?.seen, false);

    const frameRes = await httpRequest({ port: port1, path: '/api/easter-egg/frame' });
    assert.equal(frameRes.status, 200);
    assert.ok(frameRes.raw.includes('/api/easter-egg/player.js'));
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(frameRes.raw), false, 'Frame must have zero inline scripts under production CSP');

    const wasmRes = await httpRequest({ port: port1, path: '/api/easter-egg/websockets-doom.wasm' });
    assert.equal(wasmRes.status, 200);
    assert.equal(wasmRes.headers['content-type'], 'application/wasm');
    assert.equal(wasmRes.raw.slice(0, 4), '\0asm');

    const wadRes = await httpRequest({ port: port1, path: '/api/easter-egg/wad' });
    assert.equal(wadRes.status, 200);
    assert.equal(wadRes.raw.slice(0, 4), 'IWAD', 'Served WAD must be a valid IWAD (Freedoom Phase 1)');

    const extractedWadPath = path.join(dataDir, 'doom', 'freedoom1.wad');
    assert.equal(fs.existsSync(extractedWadPath), true, 'Writable WAD must exist in TANTRA_DATA_DIR/doom before completion');

    const completeRes = await httpRequest({
      port: port1,
      method: 'POST',
      path: '/api/easter-egg/complete',
      body: {},
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.json?.ok, true);
    assert.equal(completeRes.json?.easterEggSeen, true);
    assert.equal(completeRes.json?.wadDeleted, true);
    assert.equal(fs.existsSync(path.join(dataDir, 'doom')), false, 'Writable WAD directory must be deleted after completion');

    for (const p of [
      '/api/easter-egg/wad',
      '/api/easter-egg/frame',
      '/api/easter-egg/player.js',
      '/api/easter-egg/engine.js',
      '/api/easter-egg/websockets-doom.wasm',
      '/api/easter-egg/default.cfg',
    ]) {
      const disabledRes = await httpRequest({ port: port1, path: p });
      assert.equal(disabledRes.status, 410, `Expected 410 Gone for ${p} after completion, got ${disabledRes.status}`);
    }

    // Even after workspace reset, easterEggSeen stays permanently true in SQLite
    const resetRes = await httpRequest({
      port: port1,
      method: 'POST',
      path: '/api/import',
      body: { mode: 'reset_blank' },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.json?.db?.easterEggSeen, true);

    await stopChild(child);
    child = null;

    // Restart server against the same SQLite database and verify permanent disablement persists
    const port2 = await getFreePort();
    child = await startTestServer(port2);
    const bootAfter = await httpRequest({ port: port2, path: '/api/bootstrap' });
    assert.equal(bootAfter.status, 200);
    assert.equal(bootAfter.json?.db?.easterEggSeen, true);

    const statusAfter = await httpRequest({ port: port2, path: '/api/easter-egg/status' });
    assert.equal(statusAfter.status, 200);
    assert.equal(statusAfter.json?.seen, true);

    const wadAfterRestart = await httpRequest({ port: port2, path: '/api/easter-egg/wad' });
    assert.equal(wadAfterRestart.status, 410);

    console.log('PASS: Freedoom Phase 1 WASM Easter egg delivery, writable WAD cleanup & permanent SQLite disablement');
  } finally {
    await stopChild(child);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

async function main() {
  await runCoreServerTests();
  await runPortLoopbackTest();
  await runBackupRetentionTests();
  await runDoomEasterEggTests();
}

main().catch((err) => {
  console.error('SERVER TEST FAILURE:', err);
  process.exit(1);
});
