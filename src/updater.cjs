const { createHash } = require('node:crypto');
const { createReadStream, createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { scheduleInstall } = require('./update-install.cjs');

const repository = 'atoriea/SongLens';
const releasePage = 'https://github.com/' + repository + '/releases/latest';
const releaseApi = 'https://api.github.com/repos/' + repository + '/releases/latest';
const versionPattern = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const assetHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);
const maxPackageSize = 2 ** 31 - 1;

function assetSuffix(platform, arch) {
  if (platform === 'win32' && arch === 'x64') return 'Windows-x64.exe';
  if (platform === 'darwin' && ['arm64', 'x64'].includes(arch)) return `macOS-${arch}.zip`;
  return null;
}

function selectUpdate(release, current, suffix) {
  const next = typeof release?.tag_name === 'string' && release.tag_name.startsWith('v')
    ? release.tag_name.slice(1) : '';
  if (release?.draft !== false || release.prerelease !== false || !versionPattern.test(next)) return null;
  const installed = current.split('.').map(Number);
  const latest = next.split('.').map(Number);
  const firstDifferent = latest.findIndex((part, index) => part !== installed[index]);
  if (firstDifferent < 0 || latest[firstDifferent] < installed[firstDifferent]) return null;

  const name = `SongLens-${next}-${suffix}`;
  const url = `https://github.com/${repository}/releases/download/v${next}/${name}`;
  const asset = release.assets?.find(entry => entry.name === name && entry.state === 'uploaded');
  if (!asset || asset.browser_download_url !== url || !/^sha256:[a-f0-9]{64}$/i.test(asset.digest)
    || !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > maxPackageSize) {
    throw new Error('Release is missing a verified asset for this platform');
  }
  return { version: next, url, digest: asset.digest.slice(7).toLowerCase(), size: asset.size };
}

async function fetchAsset(request, url, signal) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await request(url, { signal, redirect: 'manual' });
    if (response.status < 300 || response.status >= 400) {
      if (!response.ok || !response.body) throw new Error(`Update download HTTP ${response.status}`);
      return response.body;
    }
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location) break;
    const next = new URL(location, url);
    if (next.protocol !== 'https:' || next.port || next.username || next.password || !assetHosts.has(next.hostname)) {
      throw new Error('Unexpected update download host');
    }
    url = next.href;
  }
  throw new Error('Update download redirect did not resolve');
}

async function verifyFile(file, asset, signal) {
  const entry = await fs.lstat(file).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (!entry?.isFile() || entry.size !== asset.size) return false;
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest('hex') === asset.digest;
}

async function downloadAsset(request, asset, file, signal, progress) {
  const partial = file + '.part';
  const hash = createHash('sha256');
  let size = 0;
  const measure = new Transform({
    transform(chunk, _encoding, callback) {
      size += chunk.length;
      if (size > asset.size) return callback(new Error('Update download exceeds declared size'));
      hash.update(chunk);
      progress(Math.floor(size * 100 / asset.size));
      callback(null, chunk);
    },
  });
  await fs.rm(partial, { force: true });
  try {
    const body = await fetchAsset(request, asset.url, signal);
    await pipeline(Readable.fromWeb(body), measure, createWriteStream(partial, { flags: 'wx', mode: 0o600 }), { signal });
    if (size !== asset.size || hash.digest('hex') !== asset.digest) throw new Error('Update download failed integrity verification');
    await fs.rename(partial, file);
  } finally {
    await fs.rm(partial, { force: true });
  }
}

function createUpdater({ version, platform, arch, target, directory, resources, onState, request = fetch }) {
  const suffix = assetSuffix(platform, arch);
  const enabled = !!(target && suffix && versionPattern.test(version));
  const file = path.join(directory, 'download');
  const result = path.join(directory, 'install-failed');
  const lifecycle = new AbortController();
  let state = { phase: enabled ? 'idle' : 'disabled', version };
  let pending;
  let update;
  let firstCheck;
  let polling;

  function publish(phase, fields) {
    state = { phase, version, ...fields };
    onState(state);
  }
  async function findUpdate() {
    publish('checking');
    try {
      const response = await request(releaseApi, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' },
        redirect: 'error',
        signal: AbortSignal.any([lifecycle.signal, AbortSignal.timeout(20_000)]),
      });
      if (!response.ok) throw new Error(`Release API HTTP ${response.status}`);
      const asset = selectUpdate(await response.json(), version, suffix);
      if (!asset) {
        await fs.rm(file, { force: true });
        publish('latest');
        return;
      }
      await fs.mkdir(directory, { recursive: true, mode: 0o700 });
      if (!(await verifyFile(file, asset, lifecycle.signal))) {
        await fs.rm(file, { force: true });
        let percent = 0;
        publish('downloading', { nextVersion: asset.version, percent });
        const started = AbortSignal.any([lifecycle.signal, AbortSignal.timeout(20 * 60_000)]);
        await downloadAsset(request, asset, file, started, value => {
          if (value <= percent) return;
          percent = value;
          publish('downloading', { nextVersion: asset.version, percent });
        });
      }
      update = asset;
      publish('ready', { nextVersion: asset.version });
    } catch (error) {
      if (lifecycle.signal.aborted) return;
      console.error('SongLens update:', error.message);
      publish('error');
    }
  }
  function check() {
    if (!enabled || lifecycle.signal.aborted || ['ready', 'installing'].includes(state.phase)) return pending;
    pending ??= findUpdate().finally(() => { pending = undefined; });
    return pending;
  }
  async function prepare(restart) {
    if (state.phase !== 'ready') return false;
    publish('installing', { nextVersion: update.version });
    try {
      if (!await verifyFile(file, update, lifecycle.signal)) throw new Error('Stored update no longer matches the release');
      await scheduleInstall({ platform, target, file, version: update.version, digest: update.digest, result, resources, restart });
      return true;
    } catch (error) {
      console.error('SongLens update install:', error.message);
      publish('installError', { nextVersion: update.version });
      return false;
    }
  }
  async function start() {
    if (!enabled) return;
    const failed = await fs.unlink(result).then(() => true, () => false);
    if (lifecycle.signal.aborted) return;
    if (failed && state.phase === 'idle') publish('installError');
    if (!failed) firstCheck = setTimeout(() => void check(), 8_000);
    polling = setInterval(() => void check(), 6 * 60 * 60_000);
  }
  function stop() {
    clearTimeout(firstCheck);
    clearInterval(polling);
    lifecycle.abort();
  }
  return { start, stop, check, prepare, state: () => state };
}

module.exports = { createUpdater, selectUpdate, assetSuffix, releasePage };
