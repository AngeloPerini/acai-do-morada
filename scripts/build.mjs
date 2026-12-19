import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const root = process.cwd();
const output = resolve(root, 'dist');
mkdirSync(output, { recursive: true });
const tailwind = spawnSync(process.execPath, [require.resolve('tailwindcss/lib/cli.js'), '-i', 'styles.css', '-o', 'dist/styles.css', '--minify'], { cwd: root, stdio: 'inherit' });
if (tailwind.status !== 0) process.exit(tailwind.status ?? 1);

for (const file of ['data.js', 'order.js', 'app.js']) cpSync(resolve(root, file), resolve(output, file));
cpSync(resolve(root, 'images'), resolve(output, 'images'), { recursive: true });
cpSync(resolve(root, 'public', 'images'), resolve(output, 'images'), { recursive: true });
writeFileSync(resolve(output, 'index.html'), readFileSync(resolve(root, 'code.html')));
writeFileSync(resolve(output, '.nojekyll'), '');

const fonts = {
  'alata.woff2': '@fontsource/alata/files/alata-latin-400-normal.woff2',
  'instrument-sans-400.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2',
  'instrument-sans-500.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-500-normal.woff2',
  'instrument-sans-600.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff2',
  'instrument-sans-700.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff2',
  'source-code-pro.woff2': '@fontsource/source-code-pro/files/source-code-pro-latin-600-normal.woff2',
  'material-symbols-outlined.woff2': 'material-symbols/material-symbols-outlined.woff2'
};
mkdirSync(resolve(output, 'fonts'), { recursive: true });
for (const [name, module] of Object.entries(fonts)) cpSync(require.resolve(module), resolve(output, 'fonts', name));
console.log('Site estático gerado em dist/.');
