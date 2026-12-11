const { execFileSync } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '../vendor/update');
const compiler = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
mkdirSync(directory, { recursive: true });
execFileSync(compiler, [
  '/nologo', '/optimize+', '/target:winexe', '/platform:x64',
  '/out:' + path.join(directory, 'songlens-update.exe'), path.join(__dirname, 'win-update.cs'),
], { stdio: 'inherit', windowsHide: true });
