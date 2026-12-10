import { build } from 'esbuild';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const { metafile } = await build({
  entryPoints: ['src/renderer.js'],
  outfile: 'src/generated/renderer.js',
  bundle: true,
  format: 'iife',
  jsx: 'automatic',
  minify: true,
  metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});

const packages = new Set();
for (const file of Object.keys(metafile.inputs)) {
  const match = file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if (match) packages.add(match[1]);
}
const notices = [];
for (const dir of [...packages].sort()) {
  const licenses = (await readdir(dir)).filter(file => /^licen[cs]e(?:$|\.)/i.test(file));
  for (const license of licenses) {
    notices.push(dir.split('node_modules/').at(-1) + '\n' + await readFile(dir + '/' + license, 'utf8'));
  }
}
await writeFile('src/generated/UI-LICENSES.txt', notices.join('\n\n'));
