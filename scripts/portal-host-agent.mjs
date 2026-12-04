#!/usr/bin/env node
/**
 * Tantra Nous — Companion Host Input Bridge Agent
 *
 * Connects to a Tantra Nous `/ws/portal` room with a one-time pairing token
 * and translates sanitized pointer / keyboard / paste commands into native OS
 * input when explicitly armed (`--arm`). Starts disarmed by default (`--dry-run`)
 * unless `--arm` is passed, and automatically disarms on any `panic_disarm`.
 *
 * Requirements: Node.js >= 22.18 (uses built-in global WebSocket).
 * Optional native tools on host:
 *   - Linux X11: `xdotool` (and `xclip` / `xsel` for fast text paste)
 *   - Linux Wayland: `ydotool`
 *   - macOS: `osascript` / Accessibility permission
 *   - Windows: PowerShell (`user32.dll` SendInput + System.Windows.Forms)
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import process from 'node:process';

function parseArgs(argv) {
  const out = {
    url: 'ws://127.0.0.1:3000/ws/portal',
    room: '',
    token: '',
    arm: false,
    screenW: 1920,
    screenH: 1080,
    offsetX: 0,
    offsetY: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) out.url = argv[++i];
    else if (arg === '--room' && argv[i + 1]) out.room = argv[++i].toUpperCase();
    else if (arg === '--token' && argv[i + 1]) out.token = argv[++i];
    else if (arg === '--arm') out.arm = true;
    else if (arg === '--dry-run') out.arm = false;
    else if (arg === '--screen-w' && argv[i + 1]) out.screenW = Math.max(320, Number(argv[++i]) || 1920);
    else if (arg === '--screen-h' && argv[i + 1]) out.screenH = Math.max(240, Number(argv[++i]) || 1080);
    else if (arg === '--offset-x' && argv[i + 1]) out.offsetX = Number(argv[++i]) || 0;
    else if (arg === '--offset-y' && argv[i + 1]) out.offsetY = Number(argv[++i]) || 0;
  }
  return out;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.room || !opts.token) {
  console.error('Usage: node portal-host-agent.mjs --url ws://127.0.0.1:3000/ws/portal --room <ROOM> --token <TOKEN> [--arm] [--screen-w 1920 --screen-h 1080]');
  process.exit(1);
}

let armed = Boolean(opts.arm);

function hasCmd(cmd) {
  try {
    const probe = process.platform === 'win32' ? 'where' : 'which';
    return spawnSync(probe, [cmd], { stdio: 'ignore' }).status === 0;
  } catch {
    return false;
  }
}

function detectDisplayGeometry() {
  if (process.platform === 'linux' && hasCmd('xdotool')) {
    try {
      const out = execFileSync('xdotool', ['getdisplaygeometry'], { encoding: 'utf8' }).trim();
      const [w, h] = out.split(/\s+/).map(Number);
      if (w > 0 && h > 0) {
        opts.screenW = w;
        opts.screenH = h;
      }
    } catch {
      // Keep configured geometry
    }
  }
}

detectDisplayGeometry();

const linuxBackend =
  process.platform === 'linux'
    ? hasCmd('xdotool')
      ? 'xdotool'
      : hasCmd('ydotool')
        ? 'ydotool'
        : 'none'
    : process.platform === 'darwin'
      ? 'osascript'
      : process.platform === 'win32'
        ? 'powershell'
        : 'none';

const getDryRun = () => !armed || linuxBackend === 'none';

let psChild = null;
function sendWinCommand(line) {
  if (!psChild) {
    const initScript = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class WinInput {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
}
"@
function Invoke-MouseBtn([string]$btn, [bool]$down, [bool]$up) {
  $df = 0x02; $uf = 0x04
  if ($btn -eq "right") { $df = 0x08; $uf = 0x10 }
  elseif ($btn -eq "middle") { $df = 0x20; $uf = 0x40 }
  if ($down) { [WinInput]::mouse_event([uint32]$df,0,0,0,[UIntPtr]::Zero) }
  if ($up) { [WinInput]::mouse_event([uint32]$uf,0,0,0,[UIntPtr]::Zero) }
}
while ($line = [Console]::In.ReadLine()) {
  $parts = $line -split "\\t", 5
  $cmd = $parts[0]
  if ($cmd -eq "MOVE") { [WinInput]::SetCursorPos([int]$parts[1], [int]$parts[2]) | Out-Null }
  elseif ($cmd -eq "CLICK") { [WinInput]::SetCursorPos([int]$parts[1], [int]$parts[2]) | Out-Null; Invoke-MouseBtn $parts[3] $true $true }
  elseif ($cmd -eq "DBLCLICK") { [WinInput]::SetCursorPos([int]$parts[1], [int]$parts[2]) | Out-Null; Invoke-MouseBtn $parts[3] $true $true; Invoke-MouseBtn $parts[3] $true $true }
  elseif ($cmd -eq "DOWN") { [WinInput]::SetCursorPos([int]$parts[1], [int]$parts[2]) | Out-Null; Invoke-MouseBtn $parts[3] $true $false }
  elseif ($cmd -eq "UP") { [WinInput]::SetCursorPos([int]$parts[1], [int]$parts[2]) | Out-Null; Invoke-MouseBtn $parts[3] $false $true }
  elseif ($cmd -eq "WHEEL") { [WinInput]::mouse_event(0x0800,0,0,[int]$parts[1],[UIntPtr]::Zero) }
  elseif ($cmd -eq "KEY") {
    $bytes = [Convert]::FromBase64String($parts[1])
    $keys = [Text.Encoding]::UTF8.GetString($bytes)
    [System.Windows.Forms.SendKeys]::SendWait($keys)
  }
  elseif ($cmd -eq "TEXT") {
    $bytes = [Convert]::FromBase64String($parts[1])
    $txt = [Text.Encoding]::UTF8.GetString($bytes)
    [System.Windows.Forms.Clipboard]::SetText($txt)
    [System.Windows.Forms.SendKeys]::SendWait("^v")
  }
}
`;
    psChild = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', initScript], {
      stdio: ['pipe', 'ignore', 'inherit'],
    });
  }
  psChild.stdin?.write(`${line}\n`);
}

function mapKeyForXdotool(key) {
  const map = {
    Enter: 'Return',
    Escape: 'Escape',
    Backspace: 'BackSpace',
    Tab: 'Tab',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'Page_Up',
    PageDown: 'Page_Down',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ' ': 'space',
  };
  return map[key] || key;
}

function mapKeyForYdotool(key) {
  const special = {
    Escape: 1,
    ' ': 57,
    Backspace: 14,
    Tab: 15,
    Enter: 28,
    Delete: 111,
    Insert: 110,
    Home: 102,
    End: 107,
    PageUp: 104,
    PageDown: 109,
    ArrowUp: 103,
    ArrowLeft: 105,
    ArrowRight: 106,
    ArrowDown: 108,
    F1: 59,
    F2: 60,
    F3: 61,
    F4: 62,
    F5: 63,
    F6: 64,
    F7: 65,
    F8: 66,
    F9: 67,
    F10: 68,
    F11: 87,
    F12: 88,
  };
  if (special[key] !== undefined) return special[key];
  const alphaCodes = {
    a: 30, b: 48, c: 46, d: 32, e: 18, f: 33, g: 34, h: 35, i: 23, j: 36,
    k: 37, l: 38, m: 50, n: 49, o: 24, p: 25, q: 16, r: 19, s: 31, t: 20,
    u: 22, v: 47, w: 17, x: 45, y: 21, z: 44,
    '1': 2, '2': 3, '3': 4, '4': 5, '5': 6, '6': 7, '7': 8, '8': 9, '9': 10, '0': 11,
    '-': 12, '=': 13, '[': 26, ']': 27, ';': 39, "'": 40, '`': 41, '\\': 43,
    ',': 51, '.': 52, '/': 53,
  };
  return alphaCodes[String(key).toLowerCase()] ?? null;
}

function mapKeyForWinSendKeys(evt) {
  const specialMap = {
    Enter: '{ENTER}',
    Escape: '{ESC}',
    Backspace: '{BACKSPACE}',
    Tab: '{TAB}',
    Delete: '{DELETE}',
    Insert: '{INSERT}',
    Home: '{HOME}',
    End: '{END}',
    PageUp: '{PGUP}',
    PageDown: '{PGDN}',
    ArrowUp: '{UP}',
    ArrowDown: '{DOWN}',
    ArrowLeft: '{LEFT}',
    ArrowRight: '{RIGHT}',
    ' ': ' ',
  };
  let body = specialMap[evt.key];
  if (!body) {
    if (/^F([1-9]|1[0-2])$/.test(evt.key)) {
      body = `{${evt.key}}`;
    } else if (evt.key.length === 1) {
      body = evt.key.replace(/[+^%~(){}[\]]/g, '{$&}');
    } else {
      return null;
    }
  }
  const mods = `${evt.ctrl ? '^' : ''}${evt.alt ? '%' : ''}${evt.shift ? '+' : ''}`;
  return `${mods}${body}`;
}

function mapKeyCodeForMac(key) {
  const map = {
    Enter: 36,
    Escape: 53,
    Backspace: 51,
    Tab: 48,
    Delete: 117,
    Home: 115,
    End: 119,
    PageUp: 116,
    PageDown: 121,
    ArrowUp: 126,
    ArrowDown: 125,
    ArrowLeft: 123,
    ArrowRight: 124,
    ' ': 49,
    F1: 122,
    F2: 120,
    F3: 99,
    F4: 118,
    F5: 96,
    F6: 97,
    F7: 98,
    F8: 100,
    F9: 101,
    F10: 109,
    F11: 103,
    F12: 111,
  };
  return map[key] ?? null;
}

function runMacMouseJxa(action, x, y, button = 'left', deltaY = 0) {
  const btnConst =
    button === 'right'
      ? '$.kCGMouseButtonRight'
      : button === 'middle'
        ? '$.kCGMouseButtonCenter'
        : '$.kCGMouseButtonLeft';
  const downType =
    button === 'right'
      ? '$.kCGEventRightMouseDown'
      : button === 'middle'
        ? '$.kCGEventOtherMouseDown'
        : '$.kCGEventLeftMouseDown';
  const upType =
    button === 'right'
      ? '$.kCGEventRightMouseUp'
      : button === 'middle'
        ? '$.kCGEventOtherMouseUp'
        : '$.kCGEventLeftMouseUp';
  const safeX = Number(x) || 0;
  const safeY = Number(y) || 0;
  const safeWheel = Math.max(-20, Math.min(20, Math.round(-(Number(deltaY) || 0) / 40)));

  let script = "ObjC.import('CoreGraphics');";
  if (action === 'move') {
    script += `var p={x:${safeX},y:${safeY}};var e=$.CGEventCreateMouseEvent(null,$.kCGEventMouseMoved,p,${btnConst});$.CGEventPost($.kCGHIDEventTap,e);`;
  } else if (action === 'down') {
    script += `var p={x:${safeX},y:${safeY}};var e=$.CGEventCreateMouseEvent(null,${downType},p,${btnConst});$.CGEventPost($.kCGHIDEventTap,e);`;
  } else if (action === 'up') {
    script += `var p={x:${safeX},y:${safeY}};var e=$.CGEventCreateMouseEvent(null,${upType},p,${btnConst});$.CGEventPost($.kCGHIDEventTap,e);`;
  } else if (action === 'click' || action === 'dblclick') {
    script += `var p={x:${safeX},y:${safeY}};var d=$.CGEventCreateMouseEvent(null,${downType},p,${btnConst});var u=$.CGEventCreateMouseEvent(null,${upType},p,${btnConst});$.CGEventPost($.kCGHIDEventTap,d);$.CGEventPost($.kCGHIDEventTap,u);`;
    if (action === 'dblclick') {
      script += `var d2=$.CGEventCreateMouseEvent(null,${downType},p,${btnConst});$.CGEventSetIntegerValueField(d2,$.kCGMouseEventClickState,2);var u2=$.CGEventCreateMouseEvent(null,${upType},p,${btnConst});$.CGEventSetIntegerValueField(u2,$.kCGMouseEventClickState,2);$.CGEventPost($.kCGHIDEventTap,d2);$.CGEventPost($.kCGHIDEventTap,u2);`;
    }
  } else if (action === 'wheel') {
    script += `var e=$.CGEventCreateScrollWheelEvent(null,$.kCGScrollEventUnitLine,1,${safeWheel});$.CGEventPost($.kCGHIDEventTap,e);`;
  }
  execFileSync('osascript', ['-l', 'JavaScript', '-e', script]);
}

function toPixelCoords(nx, ny) {
  const clampedX = Math.max(0, Math.min(1, Number(nx) || 0));
  const clampedY = Math.max(0, Math.min(1, Number(ny) || 0));
  return {
    x: Math.round(opts.offsetX + clampedX * opts.screenW),
    y: Math.round(opts.offsetY + clampedY * opts.screenH),
  };
}

function injectInput(evt) {
  if (!evt || typeof evt !== 'object') return;

  if (evt.type === 'panic_disarm') {
    armed = false;
    console.warn('[agent] PANIC DISARM received — native injection halted.');
    return;
  }

  if (!armed || linuxBackend === 'none') {
    if (evt.type !== 'pointer_move') {
      console.log(`[dry-run] ${evt.type}`, evt);
    }
    return;
  }

  try {
    if (linuxBackend === 'xdotool') {
      if (evt.type === 'pointer_move') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        execFileSync('xdotool', ['mousemove', '--sync', String(x), String(y)]);
      } else if (evt.type === 'click' || evt.type === 'dblclick') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        const btn = evt.button === 'right' ? '3' : evt.button === 'middle' ? '2' : '1';
        execFileSync('xdotool', ['mousemove', '--sync', String(x), String(y)]);
        execFileSync('xdotool', [
          'click',
          ...(evt.type === 'dblclick' ? ['--repeat', '2'] : []),
          btn,
        ]);
      } else if (evt.type === 'pointer_down' || evt.type === 'pointer_up') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        const btn = evt.button === 'right' ? '3' : evt.button === 'middle' ? '2' : '1';
        execFileSync('xdotool', ['mousemove', '--sync', String(x), String(y)]);
        execFileSync('xdotool', [evt.type === 'pointer_down' ? 'mousedown' : 'mouseup', btn]);
      } else if (evt.type === 'wheel') {
        const clicks = Math.max(1, Math.min(6, Math.round(Math.abs(evt.deltaY || 120) / 100)));
        const btn = (evt.deltaY || 0) >= 0 ? '5' : '4';
        execFileSync('xdotool', ['click', '--repeat', String(clicks), btn]);
      } else if (evt.type === 'key_down' && typeof evt.key === 'string') {
        const mods = [
          ...(evt.ctrl ? ['ctrl'] : []),
          ...(evt.alt ? ['alt'] : []),
          ...(evt.shift ? ['shift'] : []),
        ];
        const mapped = mapKeyForXdotool(evt.key);
        const combo = mods.length > 0 ? `${mods.join('+')}+${mapped}` : mapped;
        if (evt.key.length === 1 && mods.length === 0) {
          execFileSync('xdotool', ['type', '--clearmodifiers', '--delay', '4', '--', evt.key]);
        } else {
          execFileSync('xdotool', ['key', combo]);
        }
      } else if (evt.type === 'text_paste' && typeof evt.text === 'string') {
        execFileSync('xdotool', ['type', '--clearmodifiers', '--delay', '4', '--', evt.text]);
      }
      return;
    }

    if (linuxBackend === 'ydotool') {
      const btnBase = evt.button === 'right' ? 1 : evt.button === 'middle' ? 2 : 0;
      if (evt.type === 'pointer_move') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        execFileSync('ydotool', ['mousemove', '--absolute', '-x', String(x), '-y', String(y)]);
      } else if (evt.type === 'click' || evt.type === 'dblclick') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        const code = `0x${(0xc0 | btnBase).toString(16)}`;
        execFileSync('ydotool', ['mousemove', '--absolute', '-x', String(x), '-y', String(y)]);
        execFileSync('ydotool', [
          'click',
          ...(evt.type === 'dblclick' ? ['--repeat', '2'] : []),
          code,
        ]);
      } else if (evt.type === 'pointer_down' || evt.type === 'pointer_up') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        const flag = evt.type === 'pointer_down' ? 0x40 : 0x80;
        const code = `0x${(flag | btnBase).toString(16)}`;
        execFileSync('ydotool', ['mousemove', '--absolute', '-x', String(x), '-y', String(y)]);
        execFileSync('ydotool', ['click', code]);
      } else if (evt.type === 'wheel') {
        const steps = Math.max(1, Math.min(6, Math.round(Math.abs(evt.deltaY || 120) / 100)));
        const dy = (evt.deltaY || 0) >= 0 ? -steps : steps;
        execFileSync('ydotool', ['mousemove', '-w', '--', '0', String(dy)]);
      } else if (evt.type === 'key_down' && typeof evt.key === 'string') {
        const modCodes = [
          ...(evt.ctrl ? [29] : []),
          ...(evt.alt ? [56] : []),
          ...(evt.shift ? [42] : []),
          ...(evt.meta ? [125] : []),
        ];
        if (evt.key.length === 1 && modCodes.length === 0) {
          execFileSync('ydotool', ['type', '--', evt.key]);
        } else {
          const kc = mapKeyForYdotool(evt.key);
          if (kc !== null) {
            const seq = [
              ...modCodes.map((m) => `${m}:1`),
              `${kc}:1`,
              `${kc}:0`,
              ...modCodes.reverse().map((m) => `${m}:0`),
            ];
            execFileSync('ydotool', ['key', ...seq]);
          }
        }
      } else if (evt.type === 'text_paste' && typeof evt.text === 'string') {
        execFileSync('ydotool', ['type', '--', evt.text]);
      }
      return;
    }

    if (linuxBackend === 'powershell') {
      const btn = evt.button === 'right' || evt.button === 'middle' ? evt.button : 'left';
      if (evt.type === 'pointer_move') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        sendWinCommand(`MOVE\t${x}\t${y}`);
      } else if (evt.type === 'click') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        sendWinCommand(`CLICK\t${x}\t${y}\t${btn}`);
      } else if (evt.type === 'dblclick') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        sendWinCommand(`DBLCLICK\t${x}\t${y}\t${btn}`);
      } else if (evt.type === 'pointer_down') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        sendWinCommand(`DOWN\t${x}\t${y}\t${btn}`);
      } else if (evt.type === 'pointer_up') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        sendWinCommand(`UP\t${x}\t${y}\t${btn}`);
      } else if (evt.type === 'wheel') {
        sendWinCommand(`WHEEL\t${-(Number(evt.deltaY) || 0)}`);
      } else if (evt.type === 'key_down' && typeof evt.key === 'string') {
        const mapped = mapKeyForWinSendKeys(evt);
        if (mapped) {
          sendWinCommand(`KEY\t${Buffer.from(mapped, 'utf8').toString('base64')}`);
        }
      } else if (evt.type === 'text_paste' && typeof evt.text === 'string') {
        sendWinCommand(`TEXT\t${Buffer.from(evt.text, 'utf8').toString('base64')}`);
      }
      return;
    }

    if (linuxBackend === 'osascript') {
      const btn = evt.button === 'right' || evt.button === 'middle' ? evt.button : 'left';
      if (evt.type === 'pointer_move') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        runMacMouseJxa('move', x, y, btn);
      } else if (evt.type === 'click' || evt.type === 'dblclick') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        runMacMouseJxa(evt.type, x, y, btn);
      } else if (evt.type === 'pointer_down' || evt.type === 'pointer_up') {
        const { x, y } = toPixelCoords(evt.nx, evt.ny);
        runMacMouseJxa(evt.type === 'pointer_down' ? 'down' : 'up', x, y, btn);
      } else if (evt.type === 'wheel') {
        runMacMouseJxa('wheel', 0, 0, 'left', evt.deltaY);
      } else if (evt.type === 'text_paste' && typeof evt.text === 'string') {
        execFileSync('pbcopy', [], { input: evt.text, encoding: 'utf8' });
        execFileSync('osascript', [
          '-e',
          'tell application "System Events" to keystroke "v" using command down',
        ]);
      } else if (evt.type === 'key_down' && typeof evt.key === 'string') {
        const usingMods = [
          ...(evt.ctrl ? ['control down'] : []),
          ...(evt.alt ? ['option down'] : []),
          ...(evt.shift ? ['shift down'] : []),
          ...(evt.meta ? ['command down'] : []),
        ];
        const usingClause = usingMods.length > 0 ? ` using {${usingMods.join(', ')}}` : '';
        const kc = mapKeyCodeForMac(evt.key);
        if (kc !== null) {
          execFileSync('osascript', [
            '-e',
            `tell application "System Events" to key code ${kc}${usingClause}`,
          ]);
        } else if (evt.key.length === 1) {
          const escaped = evt.key.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          execFileSync('osascript', [
            '-e',
            `tell application "System Events" to keystroke "${escaped}"${usingClause}`,
          ]);
        }
      }
    }
  } catch (err) {
    console.warn('[agent] input step failed:', err?.message || err);
  }
}

console.log(
  `Tantra Nous Host Agent starting (platform=${process.platform}, backend=${linuxBackend}, screen=${opts.screenW}x${opts.screenH}, armed=${!getDryRun()})`
);

const TERMINAL_WS_CLOSE_CODES = new Set([4000, 4002, 4003, 4009]);

function connect() {
  const ws = new WebSocket(opts.url);

  ws.addEventListener('open', () => {
    const dryRun = getDryRun();
    ws.send(
      JSON.stringify({
        type: 'auth',
        roomId: opts.room,
        role: 'agent',
        token: opts.token,
        platform: `${process.platform}/${linuxBackend}`,
        armed: !dryRun,
        dryRun,
      })
    );
  });

  ws.addEventListener('message', (msgEvent) => {
    try {
      const msg = JSON.parse(String(msgEvent.data));
      if (msg.type === 'auth_ok') {
        console.log(`[agent] Authenticated to room ${opts.room}`);
      } else if (msg.type === 'portal_input' && msg.event) {
        injectInput(msg.event);
        if (msg.event.type === 'panic_disarm') {
          ws.send(
            JSON.stringify({
              type: 'agent_status',
              armed: false,
              dryRun: true,
              platform: `${process.platform}/${linuxBackend}`,
            })
          );
        }
      } else if (msg.type === 'agent_arm') {
        armed = Boolean(msg.armed) && linuxBackend !== 'none';
        ws.send(
          JSON.stringify({
            type: 'agent_status',
            armed,
            dryRun: !armed,
            platform: `${process.platform}/${linuxBackend}`,
          })
        );
        console.log(`[agent] Armed state changed -> ${armed}`);
      }
    } catch {
      // Ignore malformed payloads
    }
  });

  ws.addEventListener('close', (ev) => {
    if (TERMINAL_WS_CLOSE_CODES.has(ev.code)) {
      console.warn(`[agent] Connection closed permanently (code=${ev.code}${ev.reason ? `, reason=${ev.reason}` : ''}). Exiting.`);
      process.exit(ev.code === 4000 || ev.code === 4009 ? 0 : 1);
      return;
    }
    console.log(`[agent] Disconnected (code=${ev.code}). Reconnecting in 2.5s...`);
    setTimeout(connect, 2500);
  });

  ws.addEventListener('error', (err) => {
    console.warn('[agent] WebSocket error:', err?.message || 'connection issue');
  });
}

connect();
