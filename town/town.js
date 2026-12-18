const $=id=>document.getElementById(id), c=$('view'),box=$('box')
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const names=['军需铺','面摊','马厩','杂货铺','营房','铁铺','药铺','校场'] // 原来这间叫北城门的小房子改了名：真的南关、北关在 valley.js 里按 1:1 搭
const houses=names.map((name,i)=>({name,x:75+i%4*425,y:i<4?125:730,w:290,h:200}))
const people=[
['军需官','出门随身带个水囊。军中水桶到了城头再领。','账本合上了。你那只桶我替你收了。'],
['面摊阿婆','先吃口热的？北风一起，这碗汤就凉了。','灶火还留着。坐吧，听听城里有多静。'],
['马夫','马儿一直竖着耳朵。北边山口怕是有人。','出去的几匹马都回来了。'],
['队正','听到军令，到东边赤旗下集合。看准旗，不要往城外跑。','把名字报给我。人齐了我才能交差。'],
['老卒','新来的？我那封家书还在军需官手上，顺路帮我带回来吧。','这封信总算可以写个平安了。'],
['铁匠','要修刀，还是只想听个响儿？','一夜下来，找我补桶箍的比磨刀的还多。'],
['郎中','井边路滑。走路慢些，药铺随时开着。','帮忙把药送给老卒吧，就在西头营房。'],
['旗手','城门下立的是队旗。号令一起，我们就在那儿碰头。','昨夜风大，这面旗的边都磨破了。'],
['脚夫','这包药落在我车上了，能带到药铺去吗？','车上没了货，正好载伤员。'],
['巡卒','我从西市巡到东门，你若迷路，跟着我走。','今早终于能慢慢走一遍这条路。'],
['伙夫','一把葱，一碗面，暖和一整天。','今天给大家添个菜。'],
['小校','城上缺人手。记住，先看云梯往哪儿架。','守住了。去找老伙计们说说话吧。']
].map(([name,day,end],i)=>({name,day,end,x:i<8?220+i%4*425:300+(i-8)*380,y:i<4?373:i<8?690:520}))
const p={x:900,y:580},keys=new Set(),seen=new Set(),jobs=new Set(),flag={x:1510,y:570}
let t=0,phase=0,paused=false,money=30,food=0,focus=null,target=null,notice='',until=0,ready=false,water=0,pours=0,saves=0,wave=-1,hit=false
const labels=['关城闲行','赤旗集合','城头守御','战后回访','归营记事','七日之后'],limits=[900,1020,1440,1620,1800]
const time=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')
function say(s){meet.told=s;meet.toldEnd=performance.now()/1000+5}   // 底部正中那句话由下面的 encounter() 每帧写进 notice，再交给 scene.js 显示；留 5 秒真实时间（五分钟版也一样长）
// 对话框的样子：打开时 0.25 秒从下方淡入、略微上移到位；收起时 0.2 秒往下淡出。
// box.hidden 照旧是“对话框开着没有”（走路、镜头、Tab、底部提示都看它），收起时马上为真；
// 淡出那 0.2 秒靠 style.display 把它留在画面上，inert 让它点不着、按钮拿不到焦点，淡完才真的不显示。
// 先收起又马上打开（“再聊一句”这类按钮就是这样）时，停下淡出、直接换上新的话，不重新淡入。
const boxRest='translate(-50%,0)',boxLow='translate(-50%,10px)'
let boxFading=0   // 淡出用的 setTimeout 号；0 = 没在淡出
function closeBox(){
 const shown=!box.hidden;box.hidden=true;focus=null
 if(!shown)return
 box.inert=true;box.style.display='block'
 box.style.transition='opacity .2s ease-in,transform .2s ease-in';box.style.opacity='0';box.style.transform=boxLow
 clearTimeout(boxFading);boxFading=setTimeout(()=>{boxFading=0;box.style.display=''},200)
}
function openBox(){
 const away=box.hidden&&!boxFading   // 本来不在画面上（不是正在淡出）
 clearTimeout(boxFading);boxFading=0
 box.hidden=false;box.inert=false;box.style.display=''
 if(away){box.style.transition='none';box.style.opacity='0';box.style.transform=boxLow;void box.offsetWidth}   // 先摆到起点；读一下 offsetWidth，浏览器才从这里开始过渡
 box.style.transition='opacity .25s ease-out,transform .25s ease-out';box.style.opacity='1';box.style.transform=boxRest
}
function panel(title,line,actions=[]){
 openBox();box.innerHTML='<b>'+title+'</b><br>'+line+'<br>'
 for(const [label,fn] of [...actions,...(phase===5?[]:[['离开',closeBox]])]){let b=document.createElement('button');b.textContent=label;b.onclick=()=>{closeBox();fn()};box.append(b)}
}
function request(n){
 focus=n;seen.add(n.name);meet.calm.add(n);meet.talk={n,d0:dist(p,n)}
 let a=[],line=phase>=3?n.end:n.day
 const act=(title,fn)=>a.push([title,()=>{fn();if(!box.hidden&&!focus)focus=n}])   // 接着往下说（再聊一句等）时，镜头仍对着这个人
 const buy=(title,cost,fn)=>act(title,()=>{if(money<cost)return say('铜钱不够');money-=cost;fn()})
 if(phase===1){line='赤旗为号，速来集合！东街旗下点名。';if(n===people[3]||dist(p,flag)<100)act('报到',register)}
 else if(phase===2&&line===n.day)line='提水浇城，快上墙！'   // 守城时街上的人都这么喊
 else if(phase===0){
 if(n===people[1])buy('吃汤面 · 3 文',3,()=>{food++;say('热汤下肚，阿婆又添了半勺。')})
 if(n===people[0]){
 if(!jobs.has('囊'))buy('买水囊 · 8 文',8,()=>jobs.add('囊'))
 else act('卖水囊 · 5 文',()=>{money+=5;jobs.delete('囊')})
 if(jobs.has('信托')&&!jobs.has('信'))act('取家书',()=>jobs.add('信'))
 }
 if(n===people[4]&&!jobs.has('信达'))act(jobs.has('信')?'交还家书':'答应带信',()=>{jobs.add(jobs.has('信')?'信达':'信托');say(jobs.has('信达')?'老卒仔细收好了信。':'去西北军需铺找军需官')})
 if(n===people[5]&&!jobs.has('磨刀'))buy('磨刀 · 4 文',4,()=>{jobs.add('磨刀');say('刀刃映出了你的眉眼。')})
 if(n===people[8]&&!jobs.has('药'))act('接下药包',()=>{jobs.add('药');say('送到南街药铺')})
 if(n===people[6]&&jobs.has('药')&&!jobs.has('药达'))act('交药包',()=>{jobs.add('药达');money+=6;say('收到脚钱 6 文')})
 }else if(phase>=3){
 if(n===people[1]&&food)line='你那碗面凉了。这碗是新下的，不收钱。'
 if(n===people[6]&&!jobs.has('伤药'))act('领伤药',()=>{jobs.add('伤药');say('送往西南营房')})
 if(n===people[4]&&jobs.has('伤药')&&!jobs.has('救治'))act('敷药',()=>{jobs.add('救治');say('老卒握了握你的手。')})
 }
 options(n,act,buy);act('再聊一句',()=>panel(n.name,phase===1?'旗就在东边！':phase>=3?'等春天来了，山道上的冰也该化了。':replies[people.indexOf(n)]))
 panel(n.name,line,a)
}
function register(){ready=true;say('已报到，跟随队伍等候出战。')}
const ice=[0,0,0,0,0], bays=[300,600,900,1200,1500],well={x:900,y:735}
function interact(){
 if(paused||phase===5)return
 if(!box.hidden)return closeBox()
 if(phase===2){
 if(dist(p,well)<100){water=1;return say('水桶已满，前往受攻墙段')}
 let i=bays.findIndex(x=>Math.abs(x-p.x)<140&&p.y<500)
 if(i<0)return say('走到井边或城垛旁')
 if(!water)return say('先去南侧水井汲水')
 water=0;pours++
 if(ice[i]<=t){frostAt[i]=t+2*battleRate}
 ice[i]=t+28*battleRate
 say(i===attack()?'水正沿墙面冻结':'已浇第 '+(i+1)+' 段，敌梯在第 '+(attack()+1)+' 段');return
 }
 if(phase===1&&dist(p,flag)<100)return ready?say('已报到，等候军令。'):register()
 if(target)request(target)
}
// ---- 走到跟前、走到地点就自动触发（12-18 晚改：不再靠按 E 交谈；E 留着当备用）----
// 人：主人公朝某人走过去，在 R_TALK（约 3.5 米；1 米 = 36.1 单位，见 valley.js 的 M）以内慢下来或停下（没按着方向键），就自动 request(这个人)。
//     快慢、停了多久都按真实时间算（五分钟版传进 advance 的 dt 放快了 6 倍，这里不用它），两个版本手感一样。
//     一路走过、跑过不停下，不触发；人在身后也不算。说过话的人记进 meet.calm，主人公走出 R_AWAY 才会再触发。
//     对话框开着时再按方向键，或主人公离他超出 R_LEAVE（约 4.5 米），对话框就收起。只在闲行、战后（phase 0、3、4）自动搭话。
// 地点：addScene({ x, y, r, once, when, onEnter })：主人公进到 (x, y) 半径 r 以内（给了 when 的还要 when() 为真）
//     就调 onEnter；once 为真只触发一次。已挂两处：赤旗（集合时走到就报到）、井边（头一回来时提示怎么汲水）。
// 提示分两处：
//     say() 的回话（“铜钱不够”“已报到”这类）照旧在底部正中：scene.js 显示 notice，这里每帧把那句写进 notice，
//     until 一直留在后头，所以 scene.js 原来那几句“按 E”不会再出来。
//     操作提示（开头那排按键；头一回到井边、墙段的汲水、泼水）是右下角一行小字 tipEl：开头那排走满 3 秒或出现满 8 秒就淡掉；
//     汲水、泼水出几秒就淡掉，走开、做完也淡掉；对话框开着时先淡掉。
// 汲水、泼水还是玩家亲手做：按 E，或在画面上单击一下（拖动转镜头不算）。
const R_TALK=126,R_LEAVE=162,R_AWAY=192,SLOW=45,walkKeys=['w','a','s','d','arrowup','arrowdown']
const meet={calm:new Set(),scenes:[],taught:new Set(),told:'',toldEnd:0,tip:{name:'走',text:'WASD 走 · Shift 跑 · Tab 事项',left:3,shown:0},
 talk:null,at:0,was:{x:p.x,y:p.y},v:0,hx:1,hy:0,idle:9,still:0,press:null}
until=Infinity
const tipEl=document.createElement('div')
tipEl.style.cssText='position:fixed;right:3%;bottom:3%;font-size:13px;letter-spacing:1px;color:#b7cfba;background:#11191d73;padding:4px 12px;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .3s'
if(location.search!=='?model')document.body.append(tipEl)
function addScene(s){const o=Object.assign({r:100,once:false},s,{inside:false,done:false});meet.scenes.push(o);return o}
function actionHere(){   // 守城时脚下能做什么：'汲水'、'泼水'，或 ''
 if(phase!==2)return ''
 if(!water&&dist(p,well)<100)return '汲水'
 return water&&bays.some(x=>Math.abs(x-p.x)<140&&p.y<500)?'泼水':''
}
function teachOnce(name,text,sec){if(!meet.taught.has(name)){meet.taught.add(name);meet.tip={name,text,left:sec,shown:0}}}
addScene({x:flag.x,y:flag.y,r:100,once:true,when:()=>phase===1&&!ready&&t>=limits[0]+3,onEnter:()=>{register();if(!focus)closeBox()}})
addScene({x:well.x,y:well.y,r:100,once:true,when:()=>phase===2&&!water,onEnter:()=>teachOnce('汲水','汲水：按 E 或单击画面',4)})
// 以后的情景照这样挂（“守关门”“巡关塞口”的内容还没定，先不写）：
// addScene({ x: 900, y: 300, r: 120, once: true, when: () => phase === 0, onEnter: () => panel('标题', '这一段的话', [['按钮', () => {}]]) })
function encounter(){   // advance() 每帧最后调一次（它传来的 dt 不用：五分钟版把那个放快了 6 倍）
 ledgerTick()
 if(phase===5)return
 const m=meet,now=performance.now()/1000,dt=m.at?Math.min(.1,Math.max(0,now-m.at)):0   // dt：离上一帧过了多少秒真实时间
 m.at=now
 const dx=p.x-m.was.x,dy=p.y-m.was.y,step=Math.hypot(dx,dy),walking=walkKeys.some(k=>keys.has(k))
 m.was={x:p.x,y:p.y}
 if(step>40){m.v=0;m.idle=9}   // 瞬移（换场、自测摆位）不算走路
 else{m.v+=((dt>0?step/dt:0)-m.v)*Math.min(1,dt*12);if(step>.2){m.hx=dx/step;m.hy=dy/step}m.idle=m.v>15?0:m.idle+dt}
 m.still=m.v<SLOW&&!walking?m.still+dt:0
 for(const s of m.scenes){
  if(s.once&&s.done)continue
  const inside=(!s.when||s.when())&&Math.hypot(p.x-s.x,p.y-s.y)<s.r
  if(inside&&!s.inside){s.done=true;try{s.onEnter(s)}catch(e){console.error(e)}}
  s.inside=inside
 }
 for(const n of m.calm)if(dist(p,n)>R_AWAY)m.calm.delete(n)
 if(!box.hidden){if(focus&&m.talk&&m.talk.n===focus&&dist(p,focus)>Math.max(R_LEAVE,m.talk.d0+30))closeBox()}
 else if((phase===0||phase>=3)&&m.still>.12&&m.idle<1.5){
  let best=null,bd=R_TALK
  for(const n of people){const d=dist(p,n);if(d<bd&&!m.calm.has(n)&&(d<1||((n.x-p.x)*m.hx+(n.y-p.y)*m.hy)/d>-.2)){best=n;bd=d}}
  if(best&&!(phase===1&&dist(p,flag)<100))request(best)
 }
 if(actionHere()==='泼水')teachOnce('泼水','泼水：按 E 或单击画面 · 提前两秒结冰',5)
 let tip=''
 if(m.tip){
  const live=m.tip.name==='走'?phase===0:actionHere()===m.tip.name
  if(live){tip=m.tip.text;m.tip.shown+=dt;if(m.tip.name!=='走'||m.v>15)m.tip.left-=dt}
  if(!live||m.tip.left<=0||m.tip.shown>=8)m.tip=null
 }
 notice=now<m.toldEnd?m.told:'';until=Infinity
 $('hint').style.display=notice?'':'none'
 const showTip=!!tip&&box.hidden,op=showTip?'1':'0'
 if(showTip&&tipEl.textContent!==tip)tipEl.textContent=tip   // 淡出时字先留着，淡完为止
 if(tipEl.style.opacity!==op){tipEl.style.transitionDuration=showTip?'.3s':'.8s';tipEl.style.opacity=op}
}
// ---- 事项：按 Tab 打开，再按收起（对话框开着时 Tab 留给对话框里的按钮换焦点，这里不接）----
// 摆在左上角 HUD 下面。样子就是 index.html 里 aside 那一套（底色、边框、字色、字号照旧），这里只把它挪到 HUD 底下。
// 上一行主线：这一阶段该做什么，带到下一个时刻的倒计时（五分钟版和右上角的钟一样除以 6）。
// 下一行支线：老卒的家书（jobs：答应带信记“信托”，从军需吏那里取到记“信”，交还老卒记“信达”）。只有军令以前办得了；
//     这件事在代码里没有铜钱报酬，送到以后写的是现成的那句“仔细收好了信”。
// 顺带记 hurt（结算页“同袍受了伤”那句）：守城时每架云梯落下的那一下，冰没冻住、靠同袍出手掀下去的，就记一次。
const ledger={el:document.createElement('aside'),open:false,html:'',wave:-1,saves:0,hurt:0}
ledger.el.hidden=true
if(location.search!=='?model')document.body.append(ledger.el)
function ledgerTick(){   // encounter() 每帧一开头调；Tab 开关时也调一次
 if(phase===2&&hit&&wave!==ledger.wave){ledger.wave=wave;if(saves===ledger.saves)ledger.hurt++;ledger.saves=saves}
 const el=ledger.el,show=ledger.open&&phase<5
 if(el.hidden===show)el.hidden=!show
 if(!show)return
 const left=Math.max(0,Math.ceil((limits[phase]-t)/(demoPace?6:1))),clock=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
 const main=['军令之前：去关市走走',ready?'已报到，等候出战':'去赤旗下集合','汲水护墙，守到敌退','敌退了，回街上看看故人','去找'+people[3].name+'报平安'][phase]
 const old=people[4].name+'的家书',camp='西南'+houses[4].name,done=jobs.has('信达')||phase>0
 const side=jobs.has('信达')?old+' · 已送到，他仔细收好了信':phase>0?old+' · 没来得及送':jobs.has('信')?old+'：带回'+camp+'交给他':jobs.has('信托')?old+'：去西北'+houses[0].name+'找'+people[0].name+'取信':old+'：去'+camp+'找他'
 const mh=typeof marchHint==='function'?marchHint():''   // 五分钟版里 Codex 的“G 随队”提示，接在主线后面（普通版是空的）
 const html='<small>主线</small>　'+main+' · '+clock+(mh?'　<small>'+mh+'</small>':'')+'<br>'+(done?'<small>支线　'+side+'</small>':'<small>支线</small>　'+side)
 if(html!==ledger.html)el.innerHTML=ledger.html=html
 const h=$('hud').getBoundingClientRect(),top=Math.round(h.bottom+h.top)+'px'   // 和 HUD 隔开的距离 = HUD 离屏幕顶边的距离
 if(el.style.top!==top)el.style.top=top
}
addEventListener('keydown',e=>{
 if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey||!box.hidden)return   // 对话框开着：Tab 照旧在按钮之间换焦点
 e.preventDefault()
 if(!e.repeat&&phase<5){ledger.open=!ledger.open;ledgerTick()}
})
c.addEventListener('pointerdown',e=>meet.press={x:e.clientX,y:e.clientY})
c.addEventListener('click',e=>{const q=meet.press;if(q&&Math.hypot(e.clientX-q.x,e.clientY-q.y)<6&&actionHere())interact()})
const battleRate=new URLSearchParams(location.search).get('pace')==='demo'?6:1
const waveDuration=battleRate===6?84:20,frostAt=Array(5).fill(Infinity)
function impactIn(){return (waveDuration-(battleRate===6?6:3)-(t-1020)%waveDuration)/battleRate}
function advance(dt){
 if(paused||document.hidden||phase===5)return
 t=Math.min(1800,t+dt)
 while(t>=limits[phase]){
 phase++;closeBox();keys.clear()
 if(phase===1)panel('军令 · 全城集合','各队听令，速往东街赤旗下集合！两分钟后开战。')
 if(phase===2){yaw=0;Object.assign(p,{x:well.x-65,y:well.y});say(ready?'随队抵达城头':'传令兵带你赶上了队伍')}
 if(phase===3){yaw=Math.PI/2;Object.assign(p,{x:900,y:580});say('第七日 · 敌退。回街上看看故人吧。')}
 if(phase===4)say('去找小旗报平安，或继续回访街坊。')
 if(phase===5){
 // 结算页（map/settle.js）用：ate 吃过面；late 军令后没去赤旗报到、是传令兵带上城头的（ready 只在集合那段会变）；
 // jobs 办过的事；hurt 冰没冻住、靠同袍出手的次数（上面“事项”那段记的）
 const summary={contacts:seen.size,pours,saves,ate:food>0,late:!ready,jobs:[...jobs],hurt:ledger.hurt}
 panel('七日之后 · 居庸关','《明史·罗通传》记载罗通汲水灌城，敌军七日后退走。<br>本局演绎 · 相识 '+seen.size+' 人，送水 '+pours+' 次，护墙 '+saves+' 次。'+(jobs.has('救治')?'老卒的伤口已包扎。':''),[['重游',()=>location.reload()]])
 if(parent!==window)parent.postMessage({type:'finishEvent',summary},self.origin==='null'?'*':location.origin)
 }}
 if(phase===2){let w=Math.floor((t-1020)/waveDuration);if(w!==wave){wave=w;hit=false}
 if(!hit&&impactIn()<=0){hit=true;if(ice[attack()]>t&&frostAt[attack()]<=t){saves++;say('冰面已成，云梯滑落！')}else say('同袍赶来帮你推下云梯')}}
 encounter(dt)
}
function attack(){return (wave*3+2+Math.floor(wave/5))%5}
const solid=(x,y)=>phase!==2&&(valleySolid(x,y)||(Math.abs(x-1120)<54&&Math.abs(y-420)<36)||(Math.abs(x-470)<54&&Math.abs(y-650)<36)||[405,1270,1720].some(a=>[289,800].some(b=>Math.hypot(x-a,y-b)<23))||houses.some(b=>Math.hypot(x-clamp(x,b.x,b.x+b.w),y-clamp(y,b.y,b.y+b.h))<19))
// 走路手感（照第三人称游戏的常见做法）：按键只定“想往哪走、想走多快”；实际速度用临界阻尼弹簧追过去
// （起步有加速、停步有减速、走跑切换平滑），身体按有上限的转速转向移动方向，转身角度大时先放慢；
// 人沿身体朝向走，所以脚下不会横着滑。对话时停下、转身面向说话的人。
// gait 给 scene.js 用：face 身体朝向（就是 rotation.y），speed 想要的速度，actual 实际走出来的速度（每秒）。
const gait={face:Math.PI/2,speed:0,rate:0,actual:0}
const angleGap=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
// 临界阻尼弹簧（同 Unity 的 SmoothDamp）：cur 追 target，o[k] 存追的速度，time 越大越慢
function spring(cur,target,o,k,time,dt){
 if(dt<=0)return cur
 const w=2/time,x=w*dt,e=1/(1+x+.48*x*x+.235*x*x*x),gap=cur-target,tmp=(o[k]+w*gap)*dt
 o[k]=(o[k]-w*tmp)*e;let out=target+(gap+tmp)*e
 if((target-cur>0)===(out>target)){out=target;o[k]=0}
 return out
}
function move(dt){
 if(paused||phase===5)return
 const talking=!box.hidden&&phase!==1
 const held=(a,b)=>Number(keys.has(a)||keys.has(b))
 let dx=Number(keys.has('d'))-Number(keys.has('a')),dy=held('s','arrowdown')-held('w','arrowup')
 if(!box.hidden){dx=0;dy=0}else{yaw+=(held('arrowright','l')-held('arrowleft','j'))*dt*2;[dx,dy]=[dx*Math.cos(yaw)-dy*Math.sin(yaw),dx*Math.sin(yaw)+dy*Math.cos(yaw)]}
 const want=Math.hypot(dx,dy)>.01,aim=want?Math.atan2(dx,dy):talking&&focus?Math.atan2(focus.x-p.x,focus.y-p.y):gait.face
 const turn=angleGap(aim,gait.face)
 gait.face=angleGap(gait.face+Math.sign(turn)*Math.min(Math.abs(turn)*(1-Math.exp(-11*dt)),13*dt),0)
 const top=want?(keys.has('shift')?154:56)*Math.max(0,.5+.5*Math.cos(turn)):0
 gait.speed=spring(gait.speed,top,gait,'rate',top>gait.speed?(gait.speed>53?.24:.16):.12,dt)
 const speed=gait.speed*dt,from={x:p.x,y:p.y};dx=Math.sin(gait.face);dy=Math.cos(gait.face)
 if(!talking&&phase!==2)people.forEach((n,i)=>{if(n===focus)return;
 if(phase===1&&[3,7,9,11].includes(i)){let tx=1220+[3,7,9,11].indexOf(i)*72,ty=470
 let a=Math.atan2(ty-n.y,tx-n.x);if(Math.hypot(tx-n.x,ty-n.y)>5){n.x+=Math.cos(a)*dt*115;n.y+=Math.sin(a)*dt*115}}
 else if([8,9,11,18].includes(i)&&dist(n,p)>50){
 const row={8:485,9:540,11:597,18:625}[i]
 let dx=900+560*Math.sin(t*.12+i*1.77)-n.x
 n.x+=clamp(dx,-dt*56,dt*56);n.y+=clamp(row-n.y,-dt*25,dt*25)
 }
 })
 for(let axis of ['x','y']){
 let q={...p};q[axis]+=speed*(axis==='x'?dx:dy);q.x=clamp(q.x,phase===2?25:-18000,phase===2?1775:16000);q.y=clamp(q.y,phase===2?360:-14500,phase===2?850:15500)
 if(solid(q.x,q.y)||(phase===2&&dist(q,well)<47))continue
 if(phase!==2&&people.some(n=>{if(dist(q,n)>=38||dist(q,n)>=dist(p,n))return false
 let side=axis==='x'?'y':'x',v=n[side]+(n[side]>=p[side]?1:-1)*dt*55
 let a={...n,[side]:v};if(!solid(a.x,a.y)&&v>30&&v<(side==='x'?1770:1070))n[side]=v
 return true}))continue
 Object.assign(p,q)
 }
 if(dt>0)gait.actual+=(Math.min(400,Math.hypot(p.x-from.x,p.y-from.y)/dt)-gait.actual)*(1-Math.exp(-18*dt))
}
// Physical codes survive IME composition, Caps Lock and non-Latin layouts.
function gameKey(e){
 if(/^Key[A-Z]$/.test(e.code))return e.code.slice(3).toLowerCase()
 if(/^Shift(Left|Right)$/.test(e.code))return 'shift'
 if(/^Arrow/.test(e.code))return e.code.toLowerCase()
 return (e.key||'').toLowerCase()
}
function gameDown(e){
 if(e.ctrlKey||e.metaKey||e.altKey)return
 const key=gameKey(e)
 if(walkKeys.includes(key)||key==='arrowleft'||key==='arrowright')e.preventDefault?.()
 keys.add(key)
 if(e.repeat)return
 if(key==='e')interact();if(walkKeys.includes(key)&&!box.hidden&&phase!==5&&!paused)closeBox();if(key==='i'&&!paused&&phase!==2&&phase!==5){if(!box.hidden)closeBox();else panel('行囊与见闻',[...jobs].filter(j=>!(['旧桶','修桶'].includes(j)&&jobs.has('还桶'))).join(' · ')||'尚无记录。')}if(key==='escape'){if(phase!==5){if(!box.hidden)closeBox();else paused=!paused}}}
window.addEventListener('keydown',gameDown)
window.addEventListener('keyup',e=>keys.delete(gameKey(e)))
c.tabIndex=-1
c.style.outline='none'
c.addEventListener('pointerdown',()=>c.focus({preventScroll:true}))
window.addEventListener('message',e=>{
 if(parent===window||e.source!==parent||e.origin!==self.origin)return
 const d=e.data
 if(d?.type==='shown'){c.focus({preventScroll:true});return}
 if(d?.type!=='moveKey'||!/^Key[WASD]$/.test(d.code))return
 if(d.down)gameDown(d)
 else keys.delete(gameKey(d))
})
onblur=()=>keys.clear()
let last=performance.now()
document.onvisibilitychange=()=>{last=performance.now();keys.clear()}
const demoPace=new URLSearchParams(location.search).get('pace')==='demo'
// Avoid stuck movement after alt-tab and time jumps on resume.
window.addEventListener('blur',()=>keys.clear())
document.addEventListener('visibilitychange',()=>{keys.clear();last=performance.now()})
function marchHint(){
 if(!demoPace||paused||!box.hidden)return ''
 if(phase===0&&dist(p,{x:900,y:580})>1700)return 'G 随队进街市'
 if(phase===1&&dist(p,flag)>110)return 'G 随队至赤旗'
 return ''
}
window.addEventListener('keydown',e=>{
 if(e.code!=='KeyG'||e.repeat||!marchHint())return
 const dest=phase===1?{x:flag.x-65,y:flag.y}:{x:900,y:580}
 Object.assign(p,dest);keys.clear();yaw=Math.PI/2;pitch=.07
 gait.face=Math.PI-yaw;gait.speed=gait.actual=gait.rate=0
 camRig.intro=99;camRig.radius=166
 say(phase===1?'已到赤旗旁，按 E 报到':'东街已到，走近停下可交谈')
})
function frame(now){let dt=Math.max(0,(now-last)/1000);last=now;advance(dt*(demoPace?6:1));let remaining=Math.min(dt,.12)
 while(remaining>0){const step=Math.min(remaining,1/60);move(step);remaining-=step}
 draw();requestAnimationFrame(frame)}
// Start after scene initialization
