"""Build an offline Windows x64 package from the verified runtime manifest."""
import hashlib,json,subprocess,sys,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
node=Path(subprocess.check_output(['node','-p','process.execPath'],text=True).strip())
license_file=Path(sys.argv[1])
assert 'Node.js is licensed' in license_file.read_text(encoding='utf8')
subprocess.run([node,'tools/pack.mjs','--check'],cwd=root,check=True)
manifest='packs/ming-juyong-1449/manifest.json'
data=json.loads((root/manifest).read_text(encoding='utf8'))
files={'index.html','tools/serve.mjs','tools/start-local.mjs','packs/catalog.js',manifest,manifest[:-2]}
files.update(p.relative_to(root).as_posix() for p in (root/'map').rglob('*') if p.is_file() and p.suffix in {'.js','.css','.svg','.png','.jpg','.woff2'})
for item in data['files']:
 path=(root/item['path']).resolve()
 if not path.is_relative_to(root) or hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:raise ValueError(path)
 files.add(item['path'])
out=root/'dist'/'居庸七日-Windows-x64.zip'
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
 for f in sorted(files):z.write(root/f,f)
 z.write(node,'runtime/node.exe')
 z.write(license_file,'runtime/LICENSE.txt')
 z.writestr('开始游戏.cmd',b'@echo off\r\ncd /d "%~dp0"\r\n"runtime\\node.exe" tools\\start-local.mjs\r\nif errorlevel 1 pause\r\n')
 z.writestr('试玩说明.txt','完整解压后双击「开始游戏.cmd」。保持服务窗口开启，浏览器打开山河图。点击定位可玩事件，选择五分钟版或入关。\r\nWASD 行走，Shift 跑，拖动转向，滚轮变焦，Tab 事项，M 地图，E 互动，V 脚步声。五分钟版按 G 随队进街市，军令后再按 G 到赤旗旁报到。\r\n结束试玩后可关闭本包启动的服务窗口。'.encode('utf-8-sig'))
with zipfile.ZipFile(out) as z:
 assert z.testzip() is None
 print(len(z.namelist()),out.stat().st_size)
