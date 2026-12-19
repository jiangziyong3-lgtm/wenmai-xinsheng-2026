// =============================================================
// 打一个能交的完整包：我们的外壳（当前工作区的 index.html、favicon.svg、map/、packs/、quest/）+ 队友的真关城（git 里 origin/codex 的 town/），
// 合到 Competition\存档\完整包_<北京时间>\（根目录就是 index.html，和网站上一样），用真关城从山河图走到结算、回到山河，
// 打成同名的 .zip，再解压到临时文件夹、在解压出来的那份上再走一遍。仓库里的文件一个都不改，不提交、不 push。
//
//   node tools/release.mjs [--town-ref <提交号或分支>]
//       --town-ref：关城用哪个提交，默认 origin/codex（先 git fetch origin codex 拿最新的；取不到就用本地已有的，并说明）
//
// 步骤：① git fetch origin codex
//      ② 取外壳：index.html、favicon.svg（有就取）、map/、packs/、quest/（名字以 . 开头的、.mjs 脚本不带）
//      ③ git archive 取 town/：下面 TOWN_EXCLUDE 里的不带；每个文件都和那个提交里的 blob 逐字节核对
//      ④ 在包里（不是仓库里）重新生成事件包清单：node tools/pack.mjs --root <包>，再 --check
//         （清单的 roots 里有 town，仓库里还没有 town/，所以仓库那份清单没算关城的文件）
//      ⑤ 真关城检查（tools/release/realtown.mjs）：双击打开（file://）和本机同源小网站（tools/serve.mjs，随机端口）各一遍；
//         同源那一遍截两张图到 Competition\小样\完整包\：真关城_进城.png、真关城_结算.png
//      ⑥ 打成 存档\完整包_<时间>.zip（文件直接在压缩包根目录）
//      ⑦ 用 Windows 自带的 tar 解压到临时文件夹，逐个文件和包比对，再用双击打开的方式走一遍；临时文件夹用完删掉
//      ⑧ 打印总结：文件数、大小、页面打开时加载多少字节（关城的大贴图占多少）、各遍过了几项、用的 town 是哪个提交
// 全过退出码 0，否则 1。
// =============================================================
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeZip, readZip } from './release/zip.mjs';
import { checkFolder } from './release/realtown.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMP = resolve(REPO, '..');   // Competition 文件夹
const ARCHIVE = join(COMP, '存档');
const SHOTS = join(COMP, '小样', '完整包');
const GIT = 'C:\\Users\\fqk52\\AppData\\Local\\Programs\\Git\\cmd\\git.exe';
const TAR = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');

// town/ 里运行时不加载的文件，不放进包（依据：队友 reports/Codex/011-README.md 和 README_换AI交接.md 的说法；
// 检查时关城一个文件都没加载失败，就说明它确实用不上这些）
const TOWN_EXCLUDE = {
  'town/guard.glb': '守卒模型的独立导出（给 Blender 用）；队友：游戏不加载它',
  'town/model.html': '单独看模型的页面（跳到 index.html?model，页面里有内联脚本）；不在游戏流程里',
  'town/check.py': '队友自己的测试脚本（要 Python Playwright）',
  'town/preview.jpg': '排错用的截图（队友交接说明：仅供排错）',
  'town/talk.jpg': '排错用的截图',
  'town/turn.jpg': '排错用的截图（三视渲染）',
  'town/defense.jpg': '排错用的截图',
  // 5251cfa 起多出来的、这一版运行时不加载的（release 检查里“包里有、这一遍没加载”列出来的）
  'town/characters/ming_guard.blend': '守卒的 Blender 源文件（制作用）',
  'town/characters/ming_guard.glb': '守卒模型导出（index.html 没有加载 GLTFLoader，游戏不读它）',
  'town/characters/preview.png': '模型预览图',
  'town/lineup.jpg': '排错用的截图（20 人排查图）',
  'town/map.jpg': '排错用的截图',
  'town/platform.jpg': '排错用的截图（云台）',
  'town/vendor/GLTFLoader.js': 'index.html 没有引用；以后关城真要读 .glb 时，检查会报“加载失败”，再从这里去掉',
};

// ---------- 小工具 ----------
const pad2 = n => String(n).padStart(2, '0');
// 文件夹名里的时间按北京时间（这台电脑的时区不是北京）
const stamp = () => { const d = new Date(Date.now() + 8 * 3600000); return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}-${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}`; };
const mb = n => (n / 1048576).toFixed(2) + ' MB';
const sizeText = n => `${n} 字节（${mb(n)}）`;
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const gitBlobId = buf => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');

const results = [];   // { group, ok, label }
function check(group, ok, label, detail) {
  results.push({ group, ok: !!ok, label });
  let line = `  ${ok ? '✓' : '✗'} ${label}`;
  if (!ok && detail !== undefined) line += '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1500).replace(/\n/g, '\n      ');
  console.log(line);
  return !!ok;
}

function git(args, encoding = 'utf8') {
  return spawnSync(GIT, args, { cwd: REPO, encoding, windowsHide: true, maxBuffer: 1024 * 1024 * 1024, timeout: 180000 });
}

// 文件夹里所有文件的相对路径（/ 分隔、排好序）
function listFiles(root) {
  const out = [];
  const walk = (abs, rel) => {
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(join(abs, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  };
  walk(root, '');
  return out.sort();
}
const fileOf = (root, rel) => join(root, ...rel.split('/'));
function writeRel(root, rel, data) {
  const f = fileOf(root, rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, data);
}

function parseArgs(argv) {
  const o = { townRef: 'origin/codex' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--town-ref') { o.townRef = argv[++i]; if (!o.townRef) throw new Error('--town-ref 后面要跟提交号或分支'); }
    else throw new Error('不认识的参数：' + argv[i]);
  }
  return o;
}

async function main() {
  const started = Date.now();
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); return 1; }
  const name = '完整包_' + stamp();
  const pkg = join(ARCHIVE, name), zipPath = join(ARCHIVE, name + '.zip');
  // 总结里要用的（中途停下时 summary() 也能打印已经有的部分）
  let commit = '', townDesc = '?', allFiles = null, totalBytes = 0, zipBytes = null;
  let shellBytes = 0, townBytes = 0, savedBytes = 0;
  const shellFiles = [], townFiles = [], excluded = [], runs = [];
  console.log('打完整包：外壳来自工作区 ' + REPO + '，关城来自 git 的 ' + o.townRef);

  // ---- ① 取队友最新的分支 ----
  console.log('\n== ① git fetch origin codex ==');
  const f = git(['fetch', 'origin', 'codex']);
  if (f.status === 0) console.log('  取到了：' + ((f.stderr || '') + (f.stdout || '')).trim().split('\n').pop());
  else console.log('  ! 没取到（用本地已有的 ' + o.townRef + '）：' + (f.stderr || f.error || '').toString().trim().slice(0, 300));

  const rev = git(['rev-parse', '--verify', '--quiet', o.townRef + '^{commit}']);
  commit = (rev.stdout || '').trim();
  if (rev.status !== 0 || !/^[0-9a-f]{40}$/.test(commit)) { console.error('找不到这个提交：' + o.townRef); return 1; }
  townDesc = git(['log', '-1', '--format=%h（%ci）%s', commit]).stdout.trim();
  console.log('  关城用 ' + o.townRef + ' = ' + commit + '\n  ' + townDesc);

  mkdirSync(ARCHIVE, { recursive: true });
  if (existsSync(pkg) || existsSync(zipPath)) { console.error('已经有同名的了：' + pkg); return 1; }
  mkdirSync(pkg);

  // ---- ② 外壳 ----
  console.log('\n== ② 外壳（工作区）→ ' + pkg + ' ==');
  for (const top of ['index.html', 'favicon.svg']) {
    if (!existsSync(join(REPO, top))) { if (top === 'index.html') { console.error('工作区里没有 index.html'); return 1; } continue; }
    cpSync(join(REPO, top), join(pkg, top));
    shellFiles.push(top);
  }
  for (const dir of ['map', 'packs', 'quest']) {   // quest/：整局框架，关城的 index.html 用 ../quest/ 加载
    if (!existsSync(join(REPO, dir))) { console.error('工作区里没有 ' + dir + '/'); return 1; }
    for (const rel of listFiles(join(REPO, dir))) {
      if (rel.split('/').some(s => s.startsWith('.')) || rel.endsWith('.mjs')) continue;
      writeRel(pkg, dir + '/' + rel, readFileSync(fileOf(join(REPO, dir), rel)));
      shellFiles.push(dir + '/' + rel);
    }
  }
  shellBytes = shellFiles.reduce((a, r) => a + statSync(fileOf(pkg, r)).size, 0);
  console.log(`  ${shellFiles.length} 个文件，${sizeText(shellBytes)}`);

  // ---- ③ 关城 ----
  console.log('\n== ③ 关城：git archive ' + commit.slice(0, 7) + ' town ==');
  const tree = new Map();   // town/… → { oid, size }
  const ls = git(['ls-tree', '-r', '-l', '-z', commit, '--', 'town']);
  for (const rec of (ls.stdout || '').split('\0').filter(Boolean)) {
    const [meta, path] = rec.split('\t');
    const [, type, oid, size] = meta.trim().split(/\s+/);
    if (type === 'blob') tree.set(path, { oid, size: Number(size) });
  }
  if (!check('取文件', ls.status === 0 && tree.has('town/index.html'), `这个提交里有 town/（${tree.size} 个文件）`, ls.stderr)) return summary();
  const ar = spawnSync(GIT, ['-c', 'core.autocrlf=false', 'archive', '--format=zip', commit, 'town'],
    { cwd: REPO, windowsHide: true, maxBuffer: 1024 * 1024 * 1024, timeout: 180000 });
  let entries = [];
  try { entries = readZip(ar.stdout); } catch (e) { check('取文件', false, 'git archive 的输出读得出来', e.message + ' ' + (ar.stderr || '')); return summary(); }
  const badBlob = [];
  for (const e of entries) {
    const t = tree.get(e.name);
    if (!t || gitBlobId(e.data) !== t.oid) badBlob.push(e.name);
    if (TOWN_EXCLUDE[e.name]) { excluded.push({ path: e.name, bytes: e.data.length, why: TOWN_EXCLUDE[e.name] }); continue; }
    writeRel(pkg, e.name, e.data);
    townFiles.push(e.name);
  }
  const missing = [...tree.keys()].filter(p => !entries.some(e => e.name === p));
  check('取文件', badBlob.length === 0 && missing.length === 0, `town/ 的 ${entries.length} 个文件和提交里的 blob 逐字节一样`, { 不一样: badBlob, 缺: missing });
  townBytes = townFiles.reduce((a, r) => a + statSync(fileOf(pkg, r)).size, 0);
  savedBytes = excluded.reduce((a, x) => a + x.bytes, 0);
  console.log(`  放进包里 ${townFiles.length} 个文件，${sizeText(townBytes)}`);
  console.log(`  不带（TOWN_EXCLUDE）${excluded.length} 个，省了 ${sizeText(savedBytes)}：`);
  for (const x of excluded) console.log(`    ${x.path}  ${x.bytes} 字节  ${x.why}`);
  const unknownExclude = Object.keys(TOWN_EXCLUDE).filter(p => !tree.has(p));
  if (unknownExclude.length) console.log('  说明：排除清单里这几个在这个提交里本来就没有：' + unknownExclude.join('、'));

  // ---- ④ 事件包清单（在包里重新生成，再核对） ----
  console.log('\n== ④ 事件包清单（tools/pack.mjs --root 包） ==');
  const pack = args => spawnSync(process.execPath, [join(REPO, 'tools', 'pack.mjs'), ...args], { encoding: 'utf8', windowsHide: true });
  const p1 = pack(['--root', pkg]);
  for (const l of ((p1.stdout || '') + (p1.stderr || '')).trim().split('\n')) console.log('  ' + l.trim());
  const p2 = pack(['--check', '--root', pkg]);
  check('清单', p1.status === 0 && p2.status === 0, '包里的清单重新生成以后 --check 一致（算进了 town/ 的文件）', (p2.stdout || '') + (p2.stderr || ''));

  allFiles = listFiles(pkg);
  totalBytes = allFiles.reduce((a, r) => a + statSync(fileOf(pkg, r)).size, 0);

  // ---- ⑤ 真关城检查 ----
  mkdirSync(SHOTS, { recursive: true });
  const shots = { enter: join(SHOTS, '真关城_进城.png'), settle: join(SHOTS, '真关城_结算.png') };
  for (const s of Object.values(shots)) rmSync(s, { force: true });   // 旧的先删，免得把上一次的当成这一次的
  runs.push({ name: '双击打开（file://）', r: await checkFolder(pkg, { mode: 'file', title: '== ⑤ 真关城 · 双击打开（file://）==' }) });
  runs.push({ name: '本机同源小网站', r: await checkFolder(pkg, { mode: 'http', title: '== ⑤ 真关城 · 本机同源小网站（http）==', shots }) });

  // ---- ⑥ 压缩包 ----
  console.log('\n== ⑥ 压缩包 ==');
  const now = new Date();
  writeFileSync(zipPath, makeZip(allFiles.map(rel => ({ name: rel, data: readFileSync(fileOf(pkg, rel)), date: now }))));
  zipBytes = statSync(zipPath).size;
  console.log(`  ${zipPath}\n  ${allFiles.length} 个文件，压缩包 ${sizeText(zipBytes)}`);

  // ---- ⑦ 解压再测 ----
  const tmp = mkdtempSync(join(tmpdir(), 'shanheji-release-'));
  try {
    console.log('\n== ⑦ 解压到临时文件夹再测 ==');
    const out = join(tmp, 'unzipped');
    mkdirSync(out);
    let how;
    if (existsSync(TAR)) {
      cpSync(zipPath, join(tmp, 'package.zip'));   // 换成英文名再交给 tar（它按系统代码页读参数，中文路径可能读错）
      const t = spawnSync(TAR, ['-xf', 'package.zip', '-C', 'unzipped'], { cwd: tmp, encoding: 'utf8', windowsHide: true, timeout: 180000 });
      how = 'Windows 自带的 tar.exe';
      check('解压', t.status === 0, '用 ' + how + ' 解压', (t.stderr || '') + (t.error || ''));
    } else {
      how = 'tools/release/zip.mjs 的 readZip（这台电脑没有 tar.exe）';
      for (const e of readZip(readFileSync(zipPath))) writeRel(out, e.name, e.data);
      check('解压', true, '用 ' + how + ' 解压');
    }
    const got = listFiles(out);
    const diff = allFiles.filter(r => !got.includes(r) || sha256(readFileSync(fileOf(out, r))) !== sha256(readFileSync(fileOf(pkg, r))));
    const extra = got.filter(r => !allFiles.includes(r));
    check('解压', diff.length === 0 && extra.length === 0, `解压出来 ${got.length} 个文件，和包里逐个比对一样`, { 不一样或缺: diff, 多出来: extra });
    runs.push({ name: '解压后·双击打开', r: await checkFolder(out, { mode: 'file', title: '== ⑦ 解压出来的那份 · 双击打开（file://）==' }) });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  // ---- ⑧ 总结 ----
  return summary();

  function summary() {
    console.log('\n================ 总结 ================');
    console.log('关城：' + o.townRef + ' = ' + townDesc + '（' + commit + '）');
    if (allFiles) {
      console.log(`文件夹：${pkg}\n  ${allFiles.length} 个文件，共 ${sizeText(totalBytes)}（外壳 ${shellFiles.length} 个 ${mb(shellBytes)}，关城 ${townFiles.length} 个 ${mb(townBytes)}，事件包清单在包里重新生成过）`);
      if (zipBytes !== null) console.log(`压缩包：${zipPath}\n  ${sizeText(zipBytes)}`);
      console.log(`town/ 没带的 ${excluded.length} 个文件，省了 ${sizeText(savedBytes)}：${excluded.map(x => x.path.replace('town/', '')).join('、')}`);
      const by = (runs.find(x => x.name === '本机同源小网站' && x.r.bytes) || runs.find(x => x.r.bytes) || {}).r;
      if (by && by.bytes) {
        const sum = l => l.reduce((a, x) => a + x.bytes, 0);
        const tex = by.bytes.town.filter(x => x.texture);
        console.log(`页面打开时加载：山河图 ${by.bytes.shell.length} 个文件 ${sizeText(sum(by.bytes.shell))}；`
          + `点“入关”后关城再加载 ${by.bytes.town.length} 个文件 ${sizeText(sum(by.bytes.town))}；合计 ${mb(sum(by.bytes.shell) + sum(by.bytes.town))}`);
        console.log(`  其中关城写在 js 里的大贴图（data:image）${tex.length} 个 ${sizeText(sum(tex))}：` + tex.map(x => `${x.path.replace('town/', '')} ${mb(x.bytes)}`).join('、'));
        const loaded = new Set([...by.bytes.shell, ...by.bytes.town].map(x => x.path));
        const unused = allFiles.filter(r => !loaded.has(r) && !/\.(md|json)$|LICENSE$/.test(r));
        if (unused.length) console.log('  包里有、这一遍没加载的文件（说明文件、清单不算）：' + unused.join('、'));
      } else console.log('页面打开时加载多少字节：没量到（只在同源小网站那一遍量，那一遍没走到关城）');
      for (const x of runs) console.log(`${x.name}：过 ${x.r.pass} 项${x.r.fail ? `，✗ ${x.r.fail} 项：` + x.r.items.filter(i => !i.ok).map(i => i.label).join('；') : '，全过'}`);
      if (existsSync(join(SHOTS, '真关城_进城.png')) || existsSync(join(SHOTS, '真关城_结算.png')))
        console.log('截图：' + ['真关城_进城.png', '真关城_结算.png'].filter(n => existsSync(join(SHOTS, n))).map(n => join(SHOTS, n)).join('、'));
    }
    const other = results.filter(r => !r.ok);
    const runFail = runs.reduce((a, x) => a + x.r.fail, 0);
    if (other.length) console.log('别的没过的：' + other.map(r => `${r.group}：${r.label}`).join('；'));
    const fail = other.length + runFail;
    console.log(`用时 ${((Date.now() - started) / 1000).toFixed(0)} 秒。${fail ? `有 ${fail} 项没过，见上面的 ✗。` : '全过。'}`);
    return fail ? 1 : 0;
  }
}

process.exitCode = await main();
