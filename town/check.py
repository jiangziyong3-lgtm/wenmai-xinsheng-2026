from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 page=b.new_page(viewport={'width':1280,'height':720})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(Path('town/index.html').resolve().as_uri())
 page.wait_for_timeout(800);print(errors)
 ev=page.evaluate
 assert ev("solid(200,200)&&!solid(900,560)")
 page.keyboard.down('w'); page.wait_for_timeout(300);page.keyboard.up('w')
 assert ev('p.x>900'),errors
 ev("request(people[1])");page.get_by_text('吃汤面',exact=False).click()
 assert ev('money===27&&food===1')
 page.mouse.move(400,400);page.mouse.down();page.mouse.move(530,400);page.mouse.up();assert ev('yaw>2')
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
 page.reload()
 page.wait_for_timeout(250)
 ev("paused=true")
 for i in range(20):
  assert ev("""i=>{let n=people[i];return [[0,44],[0,-44],[44,0],[-44,0]].some(([dx,dy])=>{
  p.x=n.x+dx;p.y=n.y+dy;if(solid(p.x,p.y)||people.some(o=>dist(o,p)<38))return false;
  draw();if(target!==n)return false;paused=false;interact();paused=true;let ok=box.innerText.includes(n.name);closeBox();return ok})}""",i),i
 for i,choice in [(13,'接过松箍'),(5,'帮老妇'),(13,'交还木桶'),(12,'买一束箭'),(12,'回售箭束')]:
  ev(f'request(people[{i}])')
  page.get_by_role('button',name=choice).click()
 assert ev("jobs.has('还桶')&&money===27&&!jobs.has('箭束')&&seen.size===20")
 ev("paused=false;advance(1440-t);request(people[13])")
 assert ev('phase===3&&t>=1440')
 page.get_by_text('问起那只桶').click()
 assert ev("box.innerText.includes('热汤')")
 assert not errors,errors
 print('PASS',ev('box.innerText'))
 b.close()
