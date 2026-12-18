from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 page=b.new_page(viewport={'width':1280,'height':720})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(Path('town/index.html').resolve().as_uri())
 page.wait_for_timeout(350)
 ev=page.evaluate
 assert ev("solid(200,200)&&!solid(900,560)")
 page.keyboard.down('d'); page.wait_for_timeout(300);page.keyboard.up('d')
 assert ev('p.x>920')
 ev("request(people[1])");page.get_by_text('吃汤面',exact=False).click()
 assert ev('money===27&&food===1')
 ev("request(people[0]);advance(900-t)")
 assert ev("phase===1&&box.innerText.includes('军令')&&money===27")
 ev('advance(120)')
 assert ev('phase===2&&box.hidden')
 ev("interact();p.y=400;interact();advance(17.1)")
 assert ev('saves===1&&pours===1')
 ev('advance(1440-t);request(people[1])')
 assert ev("phase===3&&box.innerText.includes('新下')")
 ev('advance(1620-t)');assert ev('phase===4')
 ev('advance(1800-t)');assert ev('phase===5&&t===1800')
 assert not errors,errors
 print('PASS',ev('box.innerText'))
 b.close()
