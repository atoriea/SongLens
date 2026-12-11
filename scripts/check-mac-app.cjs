const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { version } = require('../package.json');

async function verify() {
  const app = process.argv[2];
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'songlens-smoke-'));
  const child = spawn(path.join(app, 'Contents/MacOS/SongLens'), ['--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile],
    { stdio: 'inherit' });
  const closed = new Promise(resolve => child.once('close', resolve));
  let socket;
  let lastError = '';
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      assert.equal(child.exitCode, null, 'The packaged application exited on startup');
      const endpoint = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      if (endpoint) {
        const pages = await (await fetch('http://127.0.0.1:' + endpoint.split('\n')[0] + '/json/list')).json();
        const desktop = pages.find(page => page.url.includes('surface=desktop'));
        if (desktop && pages.some(page => page.url.includes('surface=overlay'))) {
          if (!socket || socket.readyState !== WebSocket.OPEN) {
            socket = new WebSocket(desktop.webSocketDebuggerUrl);
            await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
          }
          const reply = new Promise(resolve => { socket.onmessage = event => resolve(JSON.parse(event.data)); });
          socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: {
            expression: "document.readyState === 'complete' ? window.songLens?.model() : undefined",
            awaitPromise: true, returnByValue: true,
          } }));
          const response = await reply;
          const model = response.result?.result?.value;
          if (model) {
            assert.equal(model.kind, 'desktop');
            assert.equal(model.recognition.phase, 'idle');
            assert.equal(model.update.version, version);
            assert.ok(model.update.phase !== 'disabled');
            console.log('Packaged desktop, quick panel, recognition and update IPC are ready.');
            return;
          }
          lastError = response.result?.exceptionDetails?.exception?.description ?? response.error?.message ?? '';
        }
      }
      await delay(300);
    }
    throw new Error('Timed out loading the packaged windows and IPC' + (lastError ? ': ' + lastError : ''));
  } finally {
    socket?.close();
    child.kill();
    await closed;
    await fs.rm(profile, { recursive: true, force: true });
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
