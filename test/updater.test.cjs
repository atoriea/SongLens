const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const test = require('node:test');
const { assetSuffix, createUpdater, selectUpdate } = require('../src/updater.cjs');

const content = 'SongLens release';
const digest = value => createHash('sha256').update(value).digest('hex');
const version = '1.10.0';
const download = (arch = 'Windows-x64.exe') => 'https://github.com/atoriea/SongLens/releases/download/v' + version + '/SongLens-' + version + '-' + arch;
const cdn = 'https://release-assets.githubusercontent.com/songlens-test';
function release(variant, fields = {}) {
  return {
    tag_name: 'v' + version, draft: false, prerelease: false,
    assets: [{
      name: `SongLens-${version}-${variant}`, state: 'uploaded',
      browser_download_url: download(variant), digest: 'sha256:' + digest(content), size: Buffer.byteLength(content), ...fields,
    }],
  };
}

test('only newer stable releases with the matching verified platform asset can update', () => {
  const suffix = assetSuffix('darwin', 'arm64');
  assert.equal(suffix, 'macOS-arm64.zip');
  assert.equal(assetSuffix('darwin', 'x64'), 'macOS-x64.zip');
  assert.equal(assetSuffix('win32', 'arm64'), null);
  assert.equal(selectUpdate(release(suffix), '1.9.9', suffix).version, version);
  assert.equal(selectUpdate(release(suffix), '2.0.0', suffix), null);
  assert.equal(selectUpdate(release(suffix), version, suffix), null);
  assert.equal(selectUpdate({ ...release(suffix), prerelease: true }, '1.8.1', suffix), null);
  assert.equal(selectUpdate({ ...release(suffix), draft: true }, '1.8.1', suffix), null);
  assert.throws(() => selectUpdate(release('macOS-x64.zip'), '1.8.1', suffix), /verified asset/);
  assert.throws(() => selectUpdate(release(suffix, { digest: null }), '1.8.1', suffix), /verified asset/);
  assert.throws(() => selectUpdate(release(suffix, { browser_download_url: 'https://example.com/update' }), '1.8.1', suffix), /verified asset/);
});

test('download checks coalesce, validate the GitHub CDN transfer and reuse the verified cache', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'songlens-update-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const target = path.join(directory, 'SongLens.exe');
  const urls = [], states = [];
  const request = async url => {
    urls.push(url);
    if (url.startsWith('https://api.github.com/')) return Response.json(release('Windows-x64.exe'));
    if (url === download()) return Response.redirect(cdn);
    assert.equal(url, cdn);
    return new Response(content);
  };
  const make = () => createUpdater({
    version: '1.9.0', platform: 'win32', arch: 'x64', target, directory,
    request, onState: state => states.push(state.phase),
  });
  const first = make();
  const checking = first.check();
  assert.equal(first.check(), checking);
  await checking;
  assert.equal(first.state().phase, 'ready');
  assert.ok(states.includes('downloading'));
  assert.equal(await fs.readFile(path.join(directory, 'download'), 'utf8'), content);
  assert.equal(urls.length, 3);
  first.stop();

  const second = make();
  await second.check();
  assert.equal(second.state().phase, 'ready');
  assert.equal(urls.length, 4);
  second.stop();
});

test('failed integrity and redirect checks leave no partial file and allow retry', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'songlens-update-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  // Expected failures exercise the retry path without cluttering the test output.
  t.mock.method(console, 'error', () => {});
  let response = () => new Response('X'.repeat(content.length));
  const request = async url => {
    if (url.startsWith('https://api.github.com/')) return Response.json(release('Windows-x64.exe'));
    assert.equal(url, download());
    return response();
  };
  const updater = createUpdater({
    version: '1.9.0', platform: 'win32', arch: 'x64', target: 'SongLens.exe', directory, request, onState() {},
  });
  await updater.check();
  assert.equal(updater.state().phase, 'error');
  assert.deepEqual(await fs.readdir(directory), []);
  response = () => Response.redirect('https://example.com/update');
  await updater.check();
  assert.equal(updater.state().phase, 'error');
  assert.deepEqual(await fs.readdir(directory), []);
  response = () => new Response(content);
  await updater.check();
  assert.equal(updater.state().phase, 'ready');
  updater.stop();
});

test('the Windows installer waits for SongLens to exit and replaces the same portable path', {
  skip: process.platform !== 'win32', timeout: 15_000,
}, async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'songlens update 한글-'));
  const target = path.join(directory, "SongLens's portable.exe");
  const cache = path.join(directory, 'cache');
  const result = path.join(cache, 'install-failed');
  const file = path.join(cache, 'download');
  const portable = Buffer.from('MZ SongLens release');
  await fs.mkdir(cache);
  await Promise.all([fs.writeFile(target, 'installed'), fs.writeFile(file, portable)]);
  const resources = path.resolve(__dirname, '../vendor/update');
  execFileSync(process.execPath, [path.resolve(__dirname, '../scripts/build-win-updater.cjs')], { windowsHide: true });
  const worker = `
    const { scheduleInstall } = require(process.argv[1]);
    process.once('message', () => process.disconnect());
    scheduleInstall(JSON.parse(process.argv[2])).then(() => process.send('ready'))
      .catch(error => { console.error(error); process.exit(1); });
  `;
  const parent = spawn(process.execPath, [
    '-e', worker, path.resolve(__dirname, '../src/update-install.cjs'),
    JSON.stringify({ platform: 'win32', target, file, result, resources, restart: false, digest: digest(portable) }),
  ], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  t.after(async () => {
    if (parent.exitCode == null && parent.signalCode == null) parent.kill();
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 3 });
  });
  assert.equal((await once(parent, 'message'))[0], 'ready');
  await delay(1_000);
  assert.equal(await fs.readFile(target, 'utf8'), 'installed');
  const exited = once(parent, 'exit');
  parent.send('exit');
  assert.equal((await exited)[0], 0);
  for (let poll = 0; poll < 60; poll++) {
    if (!(await fs.readdir(directory)).some(name => name.startsWith('.songlens-update-'))) break;
    await delay(100);
  }
  assert.deepEqual(await fs.readFile(target), portable);
  assert.deepEqual(await fs.readdir(directory), ['cache', path.basename(target)]);
  await assert.rejects(fs.access(result), { code: 'ENOENT' });
});
