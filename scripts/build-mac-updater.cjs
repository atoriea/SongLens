const { execFileSync } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '../vendor/update');
mkdirSync(directory, { recursive: true });
execFileSync('/usr/bin/clang', [
  '-std=c11', '-D_DARWIN_C_SOURCE', '-O2', '-Wall', '-Wextra', '-Werror',
  '-arch', process.arch === 'arm64' ? 'arm64' : 'x86_64',
  '-mmacosx-version-min=15.0', path.join(__dirname, 'mac-update.c'),
  '-o', path.join(directory, 'songlens-update'),
], { stdio: 'inherit' });
