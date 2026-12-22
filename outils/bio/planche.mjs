// node outils/bio/planche.mjs <site> <planche> [<planche>…] [clé=valeur…] : planches PNG (Edge sans fenêtre, piloté). planche = [nom:]id,id,-id (tiret = ancienne version). Clés : n c w h a b v top
import { spawn } from 'node:child_process'; import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import os from 'node:os';
const [site, ...reste] = process.argv.slice(2), o = Object.fromEntries(reste.filter(x => /^\w+=/.test(x)).map(x => x.split('='))), L = reste.filter(x => !/^\w+=/.test(x));
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync), dir = path.join(import.meta.dirname, 'planches'); mkdirSync(dir, { recursive: true });
const prof = path.join(os.tmpdir(), 'bio-edge-' + process.pid), port = 9300 + (process.pid % 600), dodo = ms => new Promise(r => setTimeout(r, ms));
const nav = spawn(EDGE, ['--headless=new', '--allow-file-access-from-files', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + prof, '--remote-debugging-port=' + port, 'about:blank'], { stdio: 'ignore' });
let onglets; for (let i = 0; i < 100 && !onglets; i++) { await dodo(100); onglets = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).catch(() => null); }
const ws = new WebSocket(onglets.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r)); let num = 0; const att = {};
ws.onmessage = e => { const m = JSON.parse(e.data); att[m.id]?.(m.result); }; const cdp = (method, params = {}) => new Promise(r => { const id = ++num; att[id] = r; ws.send(JSON.stringify({ id, method, params })); });
for (const p of L) {
  const [nom, ids] = p.includes(':') ? p.split(':') : [p.replace(/,/g, '_').slice(0, 60), p], u = pathToFileURL(path.join(import.meta.dirname, 'planche.html')).href + '?' + new URLSearchParams({ site, q: ids, ...o });
  await cdp('Page.navigate', { url: u }); let d = null; for (let i = 0; i < 400 && !d; i++) { await dodo(100); d = (await cdp('Runtime.evaluate', { expression: 'window.__fini&&location.href.includes(' + JSON.stringify(encodeURIComponent(ids)) + ')?window.__fini:""' })).result.value; }
  if (!d) { console.log('ÉCHEC', nom); continue; } const [w, h] = d.split('x').map(Number);
  const im = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }); const f = path.join(dir, nom + '.png'); writeFileSync(f, Buffer.from(im.data, 'base64')); console.log(f);
}
await Promise.race([cdp('Browser.close'), dodo(1500)]); ws.close(); nav.kill(); await dodo(300); try { rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); } catch {}
process.exit(0);
