import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const root = process.cwd();
const output = resolve(root, 'dist');
// dist/ é gerado por completo; limpar evita publicar arquivos de builds antigos.
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
const styles = [['styles.css'], ['admin.css', '--content', './admin.html,./admin/*.js']];
for (const [file, ...options] of styles) {
  const tailwind = spawnSync(process.execPath, [require.resolve('tailwindcss/lib/cli.js'), '-i', file, '-o', `dist/${file}`, '--minify', ...options], { cwd: root, stdio: 'inherit' });
  if (tailwind.status !== 0) process.exit(tailwind.status ?? 1);
}

for (const file of ['data.js', 'catalog.js', 'order.js', 'effects.js', 'pwa.js', 'remote.js', 'app.js']) cpSync(resolve(root, file), resolve(output, file));
cpSync(resolve(root, 'public'), output, { recursive: true });
writeFileSync(resolve(output, 'index.html'), readFileSync(resolve(root, 'code.html')));
cpSync(resolve(root, 'admin'), resolve(output, 'admin'), { recursive: true });
cpSync(resolve(root, 'admin.html'), resolve(output, 'admin', 'index.html'));
writeFileSync(resolve(output, '.nojekyll'), '');

const fonts = {
  'alata.woff2': '@fontsource/alata/files/alata-latin-400-normal.woff2',
  'instrument-sans-400.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2',
  'instrument-sans-500.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-500-normal.woff2',
  'instrument-sans-600.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff2',
  'instrument-sans-700.woff2': '@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff2',
  'source-code-pro.woff2': '@fontsource/source-code-pro/files/source-code-pro-latin-600-normal.woff2'
};
mkdirSync(resolve(output, 'fonts'), { recursive: true });
for (const [name, module] of Object.entries(fonts)) cpSync(require.resolve(module), resolve(output, 'fonts', name));
console.log('Site estático gerado em dist/.');
