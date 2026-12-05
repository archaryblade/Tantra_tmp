(function () {
  'use strict';

  var DB_NAME = 'tantra-doom-cache';
  var STORE_NAME = 'assets';
  var WAD_KEY = 'freedoom1.wad';
  var ORIGIN = window.location.origin;

  var canvas = document.getElementById('canvas');
  var overlay = document.getElementById('overlay');
  var statusEl = document.getElementById('status');
  var substatusEl = document.getElementById('substatus');

  var trackedContexts = [];
  var muted = false;
  var tornDown = false;
  var engineScriptEl = null;

  var NativeAudioContext = window.AudioContext || window.webkitAudioContext;
  if (NativeAudioContext) {
    var WrappedAudioContext = function () {
      var args = Array.prototype.slice.call(arguments);
      var ctx =
        args.length > 0
          ? new (Function.prototype.bind.apply(NativeAudioContext, [null].concat(args)))()
          : new NativeAudioContext();
      trackedContexts.push(ctx);
      if (typeof ctx.resume === 'function') {
        var origResume = ctx.resume.bind(ctx);
        ctx.resume = function () {
          if (muted) return Promise.resolve();
          return origResume.apply(this, arguments);
        };
      }
      if (muted && typeof ctx.suspend === 'function') {
        try {
          ctx.suspend();
        } catch (_) {}
      }
      return ctx;
    };
    WrappedAudioContext.prototype = NativeAudioContext.prototype;
    try {
      window.AudioContext = WrappedAudioContext;
      if (window.webkitAudioContext) {
        window.webkitAudioContext = WrappedAudioContext;
      }
    } catch (_) {}
  }

  function setOverlay(text, subtext, hide) {
    if (statusEl && typeof text === 'string') statusEl.textContent = text;
    if (substatusEl && typeof subtext === 'string') substatusEl.textContent = subtext;
    if (overlay) {
      if (hide) overlay.classList.add('hidden');
      else overlay.classList.remove('hidden');
    }
  }

  function postParent(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, ORIGIN);
      }
    } catch (_) {}
  }

  function clearBrowserDoomCache() {
    var tasks = [];
    if (typeof indexedDB !== 'undefined') {
      tasks.push(
        new Promise(function (resolve) {
          try {
            var req = indexedDB.deleteDatabase(DB_NAME);
            req.onsuccess = function () { resolve(); };
            req.onerror = function () { resolve(); };
            req.onblocked = function () { resolve(); };
          } catch (_) {
            resolve();
          }
        })
      );
    }
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      tasks.push(
        caches
          .keys()
          .then(function (keys) {
            return Promise.all(
              keys
                .filter(function (k) {
                  return /doom|freedoom/i.test(k);
                })
                .map(function (k) {
                  return caches.delete(k);
                })
            );
          })
          .catch(function () {})
      );
    }
    return Promise.all(tasks).catch(function () {});
  }

  function cacheWadInIdb(bytes) {
    if (typeof indexedDB === 'undefined') return Promise.resolve();
    return new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = function () {
          try {
            var db = req.result;
            var tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put(bytes, WAD_KEY);
            tx.oncomplete = function () {
              db.close();
              resolve();
            };
            tx.onerror = function () {
              db.close();
              resolve();
            };
          } catch (_) {
            resolve();
          }
        };
        req.onerror = function () { resolve(); };
      } catch (_) {
        resolve();
      }
    });
  }

  function resumeAudio() {
    if (muted) return;
    var sdlCtx = window.Module && window.Module.SDL2 && window.Module.SDL2.audioContext;
    var all = sdlCtx && trackedContexts.indexOf(sdlCtx) === -1 ? trackedContexts.concat([sdlCtx]) : trackedContexts;
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c && c.state === 'suspended' && typeof c.resume === 'function') {
        try {
          c.resume().catch(function () {});
        } catch (_) {}
      }
    }
  }

  function setAudioMuted(nextMuted) {
    muted = Boolean(nextMuted);
    var sdlCtx = window.Module && window.Module.SDL2 && window.Module.SDL2.audioContext;
    var all = sdlCtx && trackedContexts.indexOf(sdlCtx) === -1 ? trackedContexts.concat([sdlCtx]) : trackedContexts;
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (!c) continue;
      try {
        if (muted && typeof c.suspend === 'function') {
          c.suspend().catch(function () {});
        } else if (!muted && typeof c.resume === 'function') {
          c.resume().catch(function () {});
        }
      } catch (_) {}
    }
  }

  function teardown() {
    if (tornDown) return;
    tornDown = true;

    try {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    } catch (_) {}

    try {
      if (window.Module && typeof window.Module.pauseMainLoop === 'function') {
        window.Module.pauseMainLoop();
      }
    } catch (_) {}

    var sdlCtx = window.Module && window.Module.SDL2 && window.Module.SDL2.audioContext;
    var all = sdlCtx && trackedContexts.indexOf(sdlCtx) === -1 ? trackedContexts.concat([sdlCtx]) : trackedContexts;
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c && typeof c.close === 'function' && c.state !== 'closed') {
        try {
          c.close().catch(function () {});
        } catch (_) {}
      }
    }
    trackedContexts = [];

    try {
      if (window.Module && window.Module.FS && typeof window.Module.FS.unlink === 'function') {
        try { window.Module.FS.unlink('/freedoom1.wad'); } catch (_) {}
        try { window.Module.FS.unlink('/default.cfg'); } catch (_) {}
      }
    } catch (_) {}

    if (engineScriptEl && engineScriptEl.parentNode) {
      try { engineScriptEl.parentNode.removeChild(engineScriptEl); } catch (_) {}
    }

    clearBrowserDoomCache().finally(function () {
      postParent({ type: 'tantra-doom-teardown-complete' });
    });
  }

  window.addEventListener(
    'keydown',
    function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (document.pointerLockElement) {
          try {
            if (typeof document.exitPointerLock === 'function') {
              document.exitPointerLock();
            }
          } catch (_) {}
          return;
        }
        postParent({ type: 'tantra-doom-escape' });
      }
    },
    true
  );

  window.addEventListener('message', function (ev) {
    if (ev.origin !== ORIGIN || !ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'tantra-doom-teardown') {
      teardown();
    } else if (ev.data.type === 'tantra-doom-mute') {
      setAudioMuted(Boolean(ev.data.muted));
    } else if (ev.data.type === 'tantra-doom-focus') {
      if (canvas) canvas.focus();
    }
  });

  window.addEventListener('pagehide', teardown);

  function requestCanvasPointerLock() {
    if (!canvas) return;
    canvas.focus();
    resumeAudio();
    if (!tornDown && !document.pointerLockElement && typeof canvas.requestPointerLock === 'function') {
      try {
        var lockResult = canvas.requestPointerLock();
        if (lockResult && typeof lockResult.catch === 'function') {
          lockResult.catch(function () {});
        }
      } catch (_) {}
    }
  }

  if (canvas) {
    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });
    canvas.addEventListener('mousedown', requestCanvasPointerLock);
    canvas.addEventListener('click', requestCanvasPointerLock);
  }

  Promise.all([
    fetch('/api/easter-egg/wad', { cache: 'no-store' }).then(function (res) {
      if (!res.ok) {
        throw new Error(res.status === 410 ? 'Easter egg permanently disabled.' : 'Failed to load Freedoom IWAD.');
      }
      return res.arrayBuffer();
    }),
    fetch('/api/easter-egg/default.cfg', { cache: 'no-store' }).then(function (res) {
      return res.ok ? res.text() : '';
    }),
  ])
    .then(function (results) {
      if (tornDown) return;
      var wadBytes = new Uint8Array(results[0]);
      var cfgText = results[1] || '';
      setOverlay('Booting Freedoom Phase 1...', 'Initializing WebAssembly Doom runtime...', false);

      return cacheWadInIdb(wadBytes).then(function () {
        if (tornDown) return;

        window.Module = {
          noInitialRun: true,
          canvas: canvas,
          locateFile: function (fileName) {
            if (fileName === 'websockets-doom.wasm') {
              return '/api/easter-egg/websockets-doom.wasm';
            }
            return '/api/easter-egg/' + fileName;
          },
          preRun: [
            function () {
              try {
                window.Module.FS.writeFile('/freedoom1.wad', wadBytes);
                if (cfgText) {
                  window.Module.FS.writeFile('/default.cfg', cfgText);
                }
              } catch (err) {
                postParent({ type: 'tantra-doom-error', message: String(err) });
              }
            },
          ],
          onRuntimeInitialized: function () {
            if (tornDown) return;
            setOverlay('', '', true);
            if (canvas) canvas.focus();
            postParent({ type: 'tantra-doom-ready' });
            try {
              window.callMain(['-iwad', 'freedoom1.wad', '-window', '-nogui', '-nomusic', '-config', 'default.cfg']);
            } catch (err) {
              if (!tornDown) {
                postParent({ type: 'tantra-doom-error', message: String(err) });
              }
            }
          },
          print: function () {},
          printErr: function () {},
          setStatus: function () {},
        };

        engineScriptEl = document.createElement('script');
        engineScriptEl.src = '/api/easter-egg/engine.js';
        engineScriptEl.onerror = function () {
          postParent({ type: 'tantra-doom-error', message: 'Failed to load WASM Doom engine.' });
        };
        document.body.appendChild(engineScriptEl);
      });
    })
    .catch(function (err) {
      if (tornDown) return;
      var msg = err && err.message ? err.message : String(err);
      setOverlay('Unable to launch Freedoom', msg, false);
      postParent({ type: 'tantra-doom-error', message: msg });
    });
})();
