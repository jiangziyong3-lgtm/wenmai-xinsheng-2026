// =============================================================
// 事件包清单工具。对 packs/ 下每个有 manifest.json 的包：
//   node tools/pack.mjs              重新算 files（roots 下每个文件的路径、字节数、sha256）、totalBytes、generated，
//                                    写回 manifest.json（别的字段原样保留），再生成同内容的 manifest.js
//                                    （浏览器加载的是 manifest.js：双击打开时是 file://，读不了 json）
//   node tools/pack.mjs --check      只核对、不写：清单和文件对不上、manifest.js 不是由 manifest.json 生成的，
//                                    逐条列出来，退出码 1；全对退出码 0
//   --time <ISO 时间>                generated 用这个时间（不给就用现在）
//   --root <文件夹>                  在别的文件夹里做（默认是仓库根目录；tools/check.mjs 在临时文件夹里用）
// files 的规矩：路径相对仓库根目录、用 / 分隔、按路径排序；不含这个包自己的 manifest.json、manifest.js，
// 不含名字以 . 开头的文件和文件夹。roots 里的文件夹不存在（比如现在还没有 town/）不算错：跳过并说明。
// tools/check.mjs 也用这里导出的 manifestJs()。
// =============================================================
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// manifest.json 的写法：每个字段一行；files 每个文件一行（好看出哪个文件变了）
export function formatManifest(m) {
  const lines = Object.keys(m).map(k => {
    const v = m[k];
    if (k === 'files' && Array.isArray(v) && v.length) {
      return '  "files": [\n' + v.map(f => '    ' + JSON.stringify(f)).join(',\n') + '\n  ]';
    }
    return '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v, null, 2).replace(/\n/g, '\n  ');
  });
  return '{\n' + lines.join(',\n') + '\n}\n';
}

// manifest.js 的全文（由 manifest.json 的内容决定，一个字节都不能差）
export function manifestJs(m) {
  return '// 由 tools/pack.mjs 根据同一文件夹里的 manifest.json 生成，不要手改：改 manifest.json 以后运行 node tools/pack.mjs。\n'
    + 'window.SH = window.SH || {};\n'
    + 'SH.registerPack(' + formatManifest(m).trimEnd() + ');\n';
}

const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const isoNow = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

// 一个包 roots 下的所有文件 → { files, totalBytes, notes }
export function scanPack(root, packRel, manifest) {
  const skip = new Set([packRel + '/manifest.json', packRel + '/manifest.js']);
  const found = new Map();
  const notes = [];
  const walk = (abs, rel) => {
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const r = rel + '/' + e.name;
      if (e.isDirectory()) walk(join(abs, e.name), r);
      else if (e.isFile() && !skip.has(r)) found.set(r, join(abs, e.name));
      else if (e.isSymbolicLink()) notes.push(`${r} 是链接，没有算进去`);
    }
  };
  for (const r of Array.isArray(manifest.roots) ? manifest.roots : []) {
    if (typeof r !== 'string' || !r || r.startsWith('/') || r.includes('\\') || r.split('/').some(s => s === '' || s === '.' || s === '..')) {
      notes.push(`roots 里的 ${JSON.stringify(r)} 不是仓库里的相对路径，跳过`);
      continue;
    }
    const abs = join(root, ...r.split('/'));
    if (!existsSync(abs)) { notes.push(`${r} 不存在，跳过`); continue; }
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, r);
    else if (st.isFile() && !skip.has(r) && !r.split('/').pop().startsWith('.')) found.set(r, abs);
  }
  const files = [...found.keys()].sort().map(path => {
    const buf = readFileSync(found.get(path));
    return { path, bytes: buf.length, sha256: sha256(buf) };
  });
  return { files, totalBytes: files.reduce((a, f) => a + f.bytes, 0), notes };
}

// 核对一个包：返回问题列表（空 = 全对）
function checkPack(root, packRel, m, jsText) {
  const problems = [];
  const { files, totalBytes } = scanPack(root, packRel, m);
  const listed = new Map((Array.isArray(m.files) ? m.files : []).map(f => [f && f.path, f]));
  const onDisk = new Map(files.map(f => [f.path, f]));
  for (const f of files) {
    const g = listed.get(f.path);
    if (!g) problems.push(`${f.path}：文件夹里有，清单里没有`);
    else if (g.bytes !== f.bytes || g.sha256 !== f.sha256) problems.push(`${f.path}：内容和清单不一样（清单 ${g.bytes} 字节，现在 ${f.bytes} 字节）`);
  }
  for (const p of listed.keys()) if (!onDisk.has(p)) problems.push(`${p}：清单里有，文件夹里没有`);
  if (!problems.length && JSON.stringify(m.files) !== JSON.stringify(files)) problems.push('files 的顺序或写法和重新算的不一样');
  if (m.totalBytes !== totalBytes) problems.push(`totalBytes：清单写 ${m.totalBytes}，实际 ${totalBytes}`);
  if (jsText === null) problems.push(`${packRel}/manifest.js：没有这个文件`);
  else if (jsText !== manifestJs(m)) problems.push(`${packRel}/manifest.js：不是由现在的 manifest.json 生成的`);
  return problems;
}

function parseArgs(argv) {
  const o = { check: false, time: null, root: REPO };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') o.check = true;
    else if (a === '--time') o.time = argv[++i];
    else if (a === '--root') o.root = resolve(argv[++i] || '');
    else throw new Error('不认识的参数：' + a);
  }
  if (o.time !== null) {
    const t = Date.parse(o.time || '');
    if (!o.time || Number.isNaN(t)) throw new Error('--time 后面要跟一个 ISO 时间，比如 2026-12-18T10:30:00Z');
    o.time = new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
  }
  return o;
}

function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); return 1; }
  const packsDir = join(o.root, 'packs');
  if (!existsSync(packsDir)) { console.error('没有 packs 文件夹：' + packsDir); return 1; }
  const ids = readdirSync(packsDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.') && existsSync(join(packsDir, e.name, 'manifest.json')))
    .map(e => e.name).sort();
  if (!ids.length) { console.error('packs 下面没有带 manifest.json 的包'); return 1; }

  let bad = 0;
  for (const id of ids) {
    const packRel = 'packs/' + id;
    const jsonFile = join(packsDir, id, 'manifest.json');
    const jsFile = join(packsDir, id, 'manifest.js');
    let m;
    try { m = JSON.parse(readFileSync(jsonFile, 'utf8')); } catch (e) { console.error(`✗ ${packRel}/manifest.json 读不出来：${e.message}`); bad++; continue; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) { console.error(`✗ ${packRel}/manifest.json 不是一个对象`); bad++; continue; }
    const idNote = m.id === id ? [] : [`清单里的 id 是 ${JSON.stringify(m.id)}，和文件夹名 ${id} 不一样`];

    if (o.check) {
      const jsText = existsSync(jsFile) ? readFileSync(jsFile, 'utf8') : null;
      const problems = [...idNote, ...checkPack(o.root, packRel, m, jsText)];
      const { notes } = scanPack(o.root, packRel, m);
      if (problems.length) {
        bad++;
        console.log(`✗ ${packRel}：清单和文件对不上`);
        for (const p of problems) console.log('    ' + p);
      } else console.log(`✓ ${packRel}：清单和文件一致（${m.files.length} 个文件，${m.totalBytes} 字节）`);
      for (const n of notes) console.log('    说明：' + n);
      continue;
    }

    const { files, totalBytes, notes } = scanPack(o.root, packRel, m);
    m.files = files;
    m.totalBytes = totalBytes;
    m.generated = o.time || isoNow();
    writeFileSync(jsonFile, formatManifest(m));
    writeFileSync(jsFile, manifestJs(m));
    console.log(`${packRel}：写好了 manifest.json 和 manifest.js（${files.length} 个文件，${totalBytes} 字节，generated ${m.generated}）`);
    for (const n of idNote) { console.log('    ✗ ' + n + '（地图会把这个包当成没安装）'); bad++; }
    for (const n of notes) console.log('    说明：' + n);
  }
  return bad ? 1 : 0;
}

const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && same(resolve(process.argv[1]), fileURLToPath(import.meta.url))) process.exitCode = main();
