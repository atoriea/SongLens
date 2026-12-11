const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { scheduleInstall } = require('../src/update-install.cjs');
const { version } = require('../package.json');

async function verify() {
  const [archive, app] = process.argv.slice(2);
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'songlens-update-smoke-'));
  try {
    const installed = path.join(root, "SongLens's existing path.app");
    const report = path.join(root, 'failed');
    await fs.mkdir(installed);
    await fs.writeFile(path.join(installed, 'previous-version'), 'old');
    const worker = spawn(process.execPath, [
      __filename, '--worker', JSON.stringify({
        platform: 'darwin', target: installed, file: path.resolve(archive), version,
        result: report, resources: path.join(app, 'Contents', 'Resources'), restart: false,
      }),
    ], { stdio: 'inherit' });
    assert.equal((await once(worker, 'exit'))[0], 0);
    for (let retry = 0; retry < 100; retry++) {
      const contents = await fs.readdir(root);
      assert.ok(!contents.includes('failed'), 'Native updater reported a failed installation');
      if (!contents.some(entry => entry.startsWith('.songlens-update-'))) break;
      await delay(100);
    }
    await fs.access(path.join(installed, 'Contents', 'MacOS', 'SongLens'));
    await assert.rejects(fs.access(path.join(installed, 'previous-version')), { code: 'ENOENT' });
    assert.deepEqual(await fs.readdir(root), [path.basename(installed)]);
    console.log('The signed archive atomically replaced the existing application bundle.');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

const task = process.argv[2] === '--worker'
  ? scheduleInstall(JSON.parse(process.argv[3]))
  : verify();
task.catch(error => { console.error(error); process.exitCode = 1; });
