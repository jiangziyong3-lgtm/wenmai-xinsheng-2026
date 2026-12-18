"""Render local files in the installed Chromium/Edge build. No network assets."""
import argparse,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright

def run(args):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':args.width,'height':args.height},device_scale_factor=1)
        logs=[]
        page.on('console',lambda m: logs.append(m.type+': '+m.text))
        page.on('pageerror',lambda e: logs.append('ERROR '+str(e)))
        page.on('requestfailed',lambda r: logs.append('NET '+r.url[:100]))
        page.goto(Path(args.url).resolve().as_uri()); page.wait_for_timeout(args.wait)
        print('\n'.join(logs[-30:]))
        if args.script:
            print('SCRIPT',page.evaluate(Path(args.script).read_text(encoding='utf8')))
        if args.out: page.screenshot(path=str(Path(args.out).resolve()))
        browser.close()
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('url');p.add_argument('--out',default='');p.add_argument('--script',default='');p.add_argument('--wait',type=int,default=1300);p.add_argument('--width',type=int,default=1280);p.add_argument('--height',type=int,default=720);run(p.parse_args())
