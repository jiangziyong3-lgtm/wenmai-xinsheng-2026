// =============================================================
// 结尾（结算页“你的半天”）的截图。不出声、不弹窗口（无头 Edge，1280×720、像素比 2），等结算页的动画都播完再截。
//   node tools/shot-ending.mjs [输出文件夹]      不给就存进 C:\Users\fqk52\Desktop\Competition\小样\开头结尾\
//     结尾_三个数.png   index.html?event=ming-juyong-1449&settle=7,12,4（关城只发三个数）
//     结尾_全的.png     tools/dev/settle-dev.html?case=full（关城带全了 ate、late、jobs、hurt，jobs 里夹着认不出的名字）
// 都用 file:// 直接打开仓库里的文件，只读，不写仓库。页面上有控制台错误时列出来、退出码 1。
// =============================================================
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser, sleep } from './cdp.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'C:\\Users\\fqk52\\Desktop\\Competition\\小样\\开头结尾';
const ID = 'ming-juyong-1449';
const SHOTS = [
  ['结尾_三个数.png', pathToFileURL(join(REPO, 'index.html')).href + `?event=${ID}&settle=7,12,4`],
  ['结尾_全的.png', pathToFileURL(join(REPO, 'tools', 'dev', 'settle-dev.html')).href + '?case=full'],
];
// 结算页在、按钮也出来了、页面上的 CSS 动画都播完了（还在延迟里的也算没播完）
const DONE = `!!document.querySelector('.sh-settle__actions') && document.getAnimations().every(a => a.playState !== 'running')`;

// cond 连着三次（隔 120 毫秒）都成立才算：无头浏览器的帧来得不匀，看一次不算数
async function waitSteady(b, cond, what, timeout = 20000) {
  const end = Date.now() + timeout;
  for (let n = 0; n < 3;) {
    if (Date.now() > end) throw new Error(`等了 ${timeout / 1000} 秒：${what}`);
    let ok = false;
    try { ok = !!(await b.eval(cond)); } catch { ok = false; }
    n = ok ? n + 1 : 0;
    await sleep(120);
  }
}

async function main() {
  const out = resolve(process.argv[2] || OUT);
  mkdirSync(out, { recursive: true });
  const b = await openBrowser({ width: 1280, height: 720, scale: 2 });
  const problems = [];
  try {
    for (const [name, url] of SHOTS) {
      await b.goto(url);
      await waitSteady(b, DONE, name + '：结算页都淡入完');
      const file = join(out, name);
      writeFileSync(file, await b.capture());
      const png = readFileSync(file);
      console.log(`  ${file}（${png.readUInt32BE(16)}×${png.readUInt32BE(20)}）`);
      for (const p of b.problems()) problems.push(name + '：' + p);
    }
  } finally {
    await b.close();
  }
  if (problems.length) { console.log('截图时有控制台错误：\n  ' + problems.join('\n  ')); return 1; }
  return 0;
}

process.exitCode = await main();
