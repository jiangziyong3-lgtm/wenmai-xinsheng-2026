"""Open review viewer in an ephemeral localhost server, render real GLB from several camera angles."""
import subprocess,time,sys,os,urllib.request,json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
def main():
    proc=subprocess.Popen([sys.executable,'-m','http.server','8097','--bind','127.0.0.1','--directory',str(ROOT)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        for k in range(20):
            try:urllib.request.urlopen('http://127.0.0.1:8097/tools/render/review.html',timeout=2).read(10);break
            except Exception:time.sleep(.15)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='msedge',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':1600,'height':1150},device_scale_factor=1)
            errs=[];page.on('pageerror',lambda e:print('PAGEERR',str(e)[:450]));page.on('console',lambda m:print('LOG',m.text[:450]) if m.type in ('error','warning') else None)
            page.goto('http://127.0.0.1:8097/tools/render/review.html'); page.wait_for_function('window.reviewer&&reviewer.info().ready',timeout=15000)
            print('INFO',page.evaluate('JSON.stringify(reviewer.info())'));print('ERRS',errs[:3])
            views=[('front',{'angle':0,'y':1.10,'distance':4.22,'lens':29,'width':560,'height':800,'targetY':1.055}),('quarter',{'angle':.48,'y':1.10,'distance':4.2,'lens':29,'width':560,'height':800,'targetY':1.055}),('side',{'angle':1.5708,'y':1.08,'distance':4.2,'lens':29,'width':560,'height':800,'targetY':1.05}),('back',{'angle':3.1416,'y':1.1,'distance':4.2,'lens':29,'width':560,'height':800,'targetY':1.06}),('face',{'angle':.36,'y':1.62,'distance':1.08,'lens':31,'width':600,'height':760,'targetY':1.545}),('portrait',{'angle':.48,'y':1.19,'distance':3.45,'lens':32,'width':560,'height':800,'targetY':1.075})]
            if '--onlyface' in sys.argv:views=[views[4],views[1]]
            for name,v in views:
                page.evaluate('view(%s)'%json.dumps(v));page.wait_for_timeout(420);page.screenshot(path=str(ROOT/'tools/render'/('guard-'+name+'.png')),clip={'x':0,'y':0,'width':v['width'],'height':v['height']})
            browser.close()
    finally:
        proc.terminate();proc.wait(timeout=4)
if __name__=='__main__':main()
