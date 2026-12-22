// Prepara www/ per l'app: stessa pagina del sito, con lo script avviato dall'adattatore nativo.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const html = readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) throw new Error(`Atteso un solo script in index.html, trovati ${scripts.length}`);

rmSync('www', { recursive: true, force: true });
mkdirSync('www');
writeFileSync('www/index.html', html.replace(scripts[0][0], () => '<script type="module" src="native.js"></script>'));
writeFileSync('www/app.js', scripts[0][1]);
await build({ entryPoints: ['native/main.js'], outfile: 'www/native.js', bundle: true, format: 'esm', target: 'safari16', minify: true });
