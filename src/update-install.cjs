const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');

const run = promisify(execFile);
const bundleId = 'app.songlens.desktop';

function installedPath(app, platform, portable) {
  if (!app.isPackaged) return null;
  if (platform === 'win32' && portable && path.isAbsolute(portable) && /\.exe$/i.test(portable)) return portable;
  if (platform === 'darwin') {
    const bundle = path.resolve(app.getPath('exe'), '../..', '..');
    if (bundle.endsWith('.app')) return bundle;
  }
  return null;
}

async function prepareMac(file, stage, version) {
  const extracted = path.join(stage, 'extract');
  await fs.mkdir(extracted);
  await run('/usr/bin/ditto', ['-x', '-k', file, extracted], { timeout: 120_000 });
  const bundle = path.join(extracted, 'SongLens.app');
  if (!(await fs.lstat(bundle)).isDirectory() || await fs.realpath(bundle) !== bundle) {
    throw new Error('Update archive did not contain the expected application');
  }
  const plist = path.join(bundle, 'Contents', 'Info.plist');
  for (const [key, expected] of Object.entries({
    CFBundleIdentifier: bundleId, CFBundleShortVersionString: version, CFBundleExecutable: 'SongLens',
  })) {
    const { stdout } = await run('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, plist], { timeout: 10_000 });
    if (stdout.trim() !== expected) throw new Error(`Update application has unexpected ${key}`);
  }
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { timeout: 60_000 });
  return bundle;
}

async function launch(command, args) {
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', reject);
  });
  child.unref();
}

async function scheduleInstall({ platform, target, file, version, digest, result, resources, restart }) {
  target = await fs.realpath(target);
  const actual = await fs.lstat(target);
  if (platform === 'win32' ? !actual.isFile() : !actual.isDirectory()) throw new Error('Invalid installed application path');
  const stage = await fs.mkdtemp(path.join(path.dirname(target), '.songlens-update-'));
  try {
    if (platform === 'win32') {
      const executable = path.join(stage, 'update.exe');
      await fs.copyFile(file, executable);
      const handle = await fs.open(executable, 'r');
      try {
        const { buffer } = await handle.read(Buffer.alloc(2), 0, 2, 0);
        if (buffer.toString() !== 'MZ') throw new Error('Update package is not a Windows executable');
      } finally { await handle.close(); }
      // Copy the helper outside the temporary portable extraction directory.
      const helper = path.join(path.dirname(result), 'songlens-update.exe');
      await fs.copyFile(path.join(resources, 'songlens-update.exe'), helper);
      await launch(helper, [String(process.pid), target, stage, result, restart ? '1' : '0', digest]);
    } else {
      const bundle = await prepareMac(file, stage, version);
      const helper = path.join(stage, 'songlens-update');
      await fs.copyFile(path.join(resources, 'songlens-update'), helper);
      await fs.chmod(helper, 0o700);
      await launch(helper, [String(process.pid), target, bundle, stage, result, restart ? '1' : '0']);
    }
  } catch (error) {
    await fs.rm(stage, { recursive: true, force: true });
    throw error;
  }
}

module.exports = { installedPath, scheduleInstall };
