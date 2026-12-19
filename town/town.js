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
// 整局怎么往下走由 quest/runner.js 照 quest/tasks.js 的数据推进（下面 questHost 那一段是关城这边的接口）。
// phase 现在只表示哪一场：0 街上（第一日），2 城头守御那一场（当夜、第七日），5 结尾；1、3、4 不再用。
// labels：左上角 HUD 的标题，scene.js 按 phase 取；框架每进一段，把那一段的标题写进当前那一格。
const labels=['第一日 · 守城门','','当夜 · 泼水成冰','','','七日之后']
let battleOn=false,calm=false,questTip='',questClose=null   // 执行者在守城；第七日城头不再来敌人；框架要右下角显示的字；开着的是框架的卡时，关掉它要告诉框架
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
 const q=questClose;questClose=null;if(q)q()   // 关掉的是框架的卡：告诉框架（下一个微任务里告诉，点按钮的回调先走）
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
 if(phase===0){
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
 options(n,act,buy);act('再聊一句',()=>panel(n.name,phase>=3?'等春天来了，山道上的冰也该化了。':replies[people.indexOf(n)]))
 panel(n.name,line,a)
}
const ice=[0,0,0,0,0], bays=[300,600,900,1200,1500],well={x:900,y:735}
function interact(){   // 按 F（E 留作备用）
 if(paused||phase===5)return
 if(!box.hidden)return closeBox()
 for(const k of meet.inSpots)if(Quest.interact(k))return   // 站在框架等着按 F 的点上（问话、近看）
 if(battleOn){
 if(dist(p,well)<100){water=1;return say('水桶已满，前往受攻墙段')}
 let i=bays.findIndex(x=>Math.abs(x-p.x)<140&&p.y<500)
 if(i<0)return say('走到井边或城垛旁')
 if(!water)return say('先去南侧水井汲水')
 water=0;pours++
 if(ice[i]<=t){frostAt[i]=t+2*battleRate}
 ice[i]=t+28*battleRate
 say(i===attack()?'水正沿墙面冻结':'已浇第 '+(i+1)+' 段，敌梯在第 '+(attack()+1)+' 段');return
 }
 if(phase===2)return   // 旁观者、第七日在城头：不汲水、不泼水
 if(target)request(target)
}
// ---- 走到跟前、走到地点就自动触发（12-18 晚改：不再靠按 E 交谈；E 留着当备用）----
// 人：主人公朝某人走过去，在 R_TALK（约 3.5 米；1 米 = 36.1 单位，见 valley.js 的 M）以内慢下来或停下（没按着方向键），就自动 request(这个人)。
//     快慢、停了多久都按真实时间算（五分钟版传进 advance 的 dt 放快了 6 倍，这里不用它），两个版本手感一样。
//     一路走过、跑过不停下，不触发；人在身后也不算。说过话的人记进 meet.calm，主人公走出 R_AWAY 才会再触发。
//     对话框开着时再按方向键，或主人公离他超出 R_LEAVE（约 4.5 米），对话框就收起（框架的情景卡、选择卡不收，要按 F、点按钮或 Esc）。
//     只在街上（phase 0、3、4）自动搭话。
// 地点：addScene({ x, y, r, once, when, onEnter })：主人公进到 (x, y) 半径 r 以内（给了 when 的还要 when() 为真）
//     就调 onEnter；once 为真只触发一次。现在挂一处：井边（执行者头一回来时提示怎么汲水）。
//     整局的情景（守城门、送信、旁观者那五处、第七日）不在这里挂，写在 quest/tasks.js，点的位置见下面 questSpots()。
// 提示分两处：
//     say() 的回话（“铜钱不够”“留关协守”这类）照旧在底部正中：scene.js 显示 notice，这里每帧把那句写进 notice，
//     until 一直留在后头，所以 scene.js 原来那几句“按 E”不会再出来。
//     操作提示（开头的键位卡、“F 问话”这类，由框架给；头一回到井边、墙段的汲水、泼水）是右下角一行小字 tipEl：
//     汲水、泼水出几秒就淡掉，走开、做完也淡掉；对话框开着时先淡掉。
// 汲水、泼水还是玩家亲手做：按 F（E 留作备用），或在画面上单击一下（拖动转镜头不算）。
const R_TALK=126,R_LEAVE=162,R_AWAY=192,SLOW=45,walkKeys=['w','a','s','d','arrowup','arrowdown']
const meet={calm:new Set(),scenes:[],taught:new Set(),told:'',toldEnd:0,tip:null,inSpots:new Set(),
 talk:null,at:0,was:{x:p.x,y:p.y},v:0,hx:1,hy:0,idle:9,still:0,press:null}
until=Infinity
const tipEl=document.createElement('div')
tipEl.style.cssText='position:fixed;right:3%;bottom:3%;font-size:13px;letter-spacing:1px;color:#b7cfba;background:#11191d73;padding:4px 12px;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .3s'
if(location.search!=='?model')document.body.append(tipEl)
function addScene(s){const o=Object.assign({r:100,once:false},s,{inside:false,done:false});meet.scenes.push(o);return o}
function actionHere(){   // 执行者守城时脚下能做什么：'汲水'、'泼水'，或 ''
 if(!battleOn)return ''
 if(!water&&dist(p,well)<100)return '汲水'
 return water&&bays.some(x=>Math.abs(x-p.x)<140&&p.y<500)?'泼水':''
}
function teachOnce(name,text,sec){if(!meet.taught.has(name)){meet.taught.add(name);meet.tip={name,text,left:sec,shown:0}}}
addScene({x:well.x,y:well.y,r:100,once:true,when:()=>battleOn&&!water,onEnter:()=>teachOnce('汲水','汲水：按 F 或单击画面',4)})
// ---- 整局框架（quest/runner.js）在关城这边的接口 questHost：框架叫这些做事；关城每帧把主人公进出了哪些点报给框架 ----
// 方法的意思见 quest/README.md。light、group、follow、scene 现在的关城做不出来，没有写（框架会跳过）。
// 点的位置（questSpots）：x、y 和 p 一样，r 是半径。
//   街上（第一日）从出生那座关门算（valley.js 的 YONG_GATE）：关门外 = 门洞外口再往外 4 米；罗通 = 门楼正下方（门洞正中）。
//   城头守御那一场（当夜、第七日）：墙段1–5 = 五段墙（bays）的城头，城头 = 正中那段（当门楼），罗通站在城头，汲水处 = 井。
function questSpots(){
 if(phase===2){
  const s={汲水处:{x:well.x,y:well.y,r:100},城头:{x:900,y:400,r:110}}
  bays.forEach((x,i)=>{s['墙段'+(i+1)]={x,y:400,r:110}})
  s.罗通=s.城头;return s
 }
 const G=window.YONG_GATE;if(!G)return {}
 const out=Math.sign(G.z)||1
 return {关门外:{x:G.x,y:G.z+out*(G.depth/2+4*G.M),r:5*G.M},罗通:{x:G.x,y:G.z,r:3*G.M}}
}
// 字幕（第一日、第七日）：一行大字，字体、颜色照 HUD 的字，底色照右下角那行小字
const captionEl=document.createElement('div')
captionEl.style.cssText='position:fixed;left:50%;top:34%;transform:translateX(-50%);font-size:40px;letter-spacing:.4em;color:#efeee5;background:#11191d73;padding:6px 22px 6px 36px;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .8s'
if(location.search!=='?model')document.body.append(captionEl)
// 情景卡、选择卡：用 panel()（样子不改），按钮后面照旧有“离开”。点按钮回调第几个；关掉（离开、F、Esc）回调 -1
function questCard(card,labels,done){
 if(!box.hidden)closeBox()
 let over=false
 const end=i=>{if(!over){over=true;done(i)}}
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
 const text=[].concat(card.text||'').map(esc).join('<br>')
 panel(esc(card.who||''),(card.img?'<img src="'+esc(card.img)+'" alt="" style="display:block;max-width:100%">':'')+text,labels.map((l,i)=>[l,()=>end(i)]))
 questClose=()=>queueMicrotask(()=>end(-1))
}
function questTime(name){
 if(name==='夜里'){   // 当夜：换到城头守御那一场，站到井边；钟拨到下一波敌人刚要来（scene.js 的云梯、impactIn() 从 1020 秒起算）
  if(!box.hidden)closeBox()
  keys.clear();phase=2;calm=false;yaw=0;Object.assign(p,{x:well.x-65,y:well.y})
  t=t<1020?1020:1020+Math.ceil((t-1020)/waveDuration)*waveDuration;wave=Math.floor((t-1020)/waveDuration);hit=false
 }else if(name==='天亮'){   // 第七日：还在城头那一场，不再来敌人：钟停在这一波打完（云梯已退），墙上的冰留着
  if(phase!==2){phase=2;yaw=0}
  calm=true;battleOn=false;water=0
  ice.forEach((v,i)=>{if(v>t)ice[i]=Infinity})
  wave=Math.max(0,wave);t=1020+(wave+1)*waveDuration-.01;hit=true
 }else phase=0   // 下午：街上
}
function questFinish(extra){
 if(!box.hidden)closeBox()
 keys.clear();battleOn=false;phase=5
 // 结算页（map/settle.js）用：contacts 相识几人；pours 送水几桶；saves 冰挡住敌兵几次；ate 吃过面；
 // late 原来是“军令后没去赤旗报到”，现在没有赤旗集合了，记 false；jobs 办过的事；hurt 执行者守城时冰没挡住的次数（下面“事项”那段记的）；
 // role 当夜的身份（执行者／旁观者）；admitted 第一日放进来几拨；moments 这一局显示过的情景卡和字幕（框架记的，最多 12 条）
 const summary={contacts:seen.size,pours,saves,ate:food>0,late:false,jobs:[...jobs],hurt:ledger.hurt,
  role:extra.role||'',admitted:extra.admitted||0,moments:Array.isArray(extra.moments)?extra.moments:[]}
 panel('七日之后 · 居庸关','本局演绎 · 相识 '+seen.size+' 人，送水 '+pours+' 次，护墙 '+saves+' 次。'+(jobs.has('救治')?'老卒的伤口已包扎。':''),[['重游',()=>location.reload()]])
 if(parent!==window)parent.postMessage({type:'finishEvent',summary},self.origin==='null'?'*':location.origin)
}
const questHost={
 card:questCard,close:()=>{if(!box.hidden)closeBox()},say,
 caption:s=>{if(s)captionEl.textContent=s;captionEl.style.opacity=s?'1':'0'},
 tip:s=>{questTip=s||''},
 title:s=>{labels[phase]=s},
 time:questTime,
 place:name=>{const s=questSpots()[name];if(s){Object.assign(p,{x:s.x,y:s.y});keys.clear()}},
 ice:(which,k)=>{for(let i=0;i<ice.length;i++)if(which==='全部'||which===i+1){if(k>0){if(ice[i]<=t)frostAt[i]=t+2*battleRate;ice[i]=Infinity}else ice[i]=0}},
 battle:need=>{battleOn=need>0;if(!battleOn)water=0},
 demo:()=>battleRate===6,moving:()=>meet.v>15,
 reset:()=>location.reload(),   // 倒计时到 0：整局清零，重新加载，回到出生点
 finish:questFinish
}
Quest.start(questHost)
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
 // 整局框架的点：这一帧走进、走出了哪几个，告诉框架（换场、瞬移以后也照这样比）
 const spots=questSpots(),here=new Set()
 for(const k in spots)if(Math.hypot(p.x-spots[k].x,p.y-spots[k].y)<spots[k].r)here.add(k)
 const gone=[...m.inSpots].filter(k=>!here.has(k)),fresh=[...here].filter(k=>!m.inSpots.has(k))
 m.inSpots=here
 for(const k of gone)Quest.leave(k)
 for(const k of fresh)Quest.arrive(k)
 for(const n of m.calm)if(dist(p,n)>R_AWAY)m.calm.delete(n)
 if(!box.hidden){if(focus&&m.talk&&m.talk.n===focus&&dist(p,focus)>Math.max(R_LEAVE,m.talk.d0+30))closeBox()}
 else if((phase===0||phase>=3)&&m.still>.12&&m.idle<1.5){
  let best=null,bd=R_TALK
  for(const n of people){const d=dist(p,n);if(d<bd&&!m.calm.has(n)&&(d<1||((n.x-p.x)*m.hx+(n.y-p.y)*m.hy)/d>-.2)){best=n;bd=d}}
  if(best)request(best)
 }
 if(actionHere()==='泼水')teachOnce('泼水','泼水：按 F 或单击画面 · 提前两秒结冰',5)
 let tip=''
 if(m.tip){
  const live=actionHere()===m.tip.name
  if(live){tip=m.tip.text;m.tip.shown+=dt;m.tip.left-=dt}
  if(!live||m.tip.left<=0||m.tip.shown>=8)m.tip=null
 }
 if(questTip)tip=questTip   // 框架给的（键位卡、“F 问话”这类）先显示
 notice=now<m.toldEnd?m.told:'';until=Infinity
 $('hint').style.display=notice?'':'none'
 const showTip=!!tip&&box.hidden,op=showTip?'1':'0'
 if(showTip&&tipEl.textContent!==tip)tipEl.textContent=tip   // 淡出时字先留着，淡完为止
 if(tipEl.style.opacity!==op){tipEl.style.transitionDuration=showTip?'.3s':'.8s';tipEl.style.opacity=op}
}
// ---- 事项：按 Tab 打开，再按收起（对话框开着时 Tab 留给对话框里的按钮换焦点，这里不接）----
// 摆在左上角 HUD 下面。样子就是 index.html 里 aside 那一套（底色、边框、字色、字号照旧），这里只把它挪到 HUD 底下。
// 上一行主线：框架说的这一步要做的事（Quest.status().task，没有就写这一段的标题），带这一段的倒计时（真实时间；五分钟版已经放宽）。
// 下一行支线：老卒的家书（jobs：答应带信记“信托”，从军需吏那里取到记“信”，交还老卒记“信达”）。只有第一日（phase 0）办得了；
//     这件事在代码里没有铜钱报酬，送到以后写的是现成的那句“仔细收好了信”。
// 顺带记 hurt（结算页“同袍受了伤”那句）：执行者守城时每一波敌兵冲到墙下的那一下，冰没挡住，就记一次。
const ledger={el:document.createElement('aside'),open:false,html:'',wave:-1,saves:0,hurt:0}
ledger.el.hidden=true
if(location.search!=='?model')document.body.append(ledger.el)
function ledgerTick(){   // encounter() 每帧一开头调；Tab 开关时也调一次
 if(battleOn&&hit&&wave!==ledger.wave){ledger.wave=wave;if(saves===ledger.saves)ledger.hurt++;ledger.saves=saves}
 const el=ledger.el,show=ledger.open&&phase<5
 if(el.hidden===show)el.hidden=!show
 if(!show)return
 const q=Quest.status(),clock=q.left===null?'':' · '+Math.floor(q.left/60)+':'+String(q.left%60).padStart(2,'0')
 const main=(q.task||q.title)+clock
 const old=people[4].name+'的家书',camp='西南'+houses[4].name,done=jobs.has('信达')||phase>0
 const side=jobs.has('信达')?old+' · 已送到，他仔细收好了信':phase>0?old+' · 没来得及送':jobs.has('信')?old+'：带回'+camp+'交给他':jobs.has('信托')?old+'：去西北'+houses[0].name+'找'+people[0].name+'取信':old+'：去'+camp+'找他'
 const html='<small>主线</small>　'+main+'<br>'+(done?'<small>支线　'+side+'</small>':'<small>支线</small>　'+side)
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
// 每帧：钟 t 往前走（五分钟版传进来的 dt 放快了 6 倍）；哪一段、什么时候进结尾，都由框架定（Quest.tick 拿真实秒数）。
// 城头那一场：情景卡开着、第七日天亮以后，钟停住（敌人不往前走，冰不化）。敌兵每一波冲到墙下的那一下，
// 执行者在守城、那段墙挂着冻好的冰，就算挡住：saves 加一、报给框架（底部那句和“守住几段”由框架照数据说）。
function advance(dt){
 if(paused||document.hidden||phase===5)return
 const still=phase===2&&(calm||Quest.busy())
 if(!still)t+=dt
 if(phase===2&&!still){let w=Math.floor((t-1020)/waveDuration);if(w!==wave){wave=w;hit=false}
 if(!hit&&impactIn()<=0){hit=true;const i=attack();if(battleOn&&ice[i]>t&&frostAt[i]<=t){saves++;Quest.report('held',i)}}}
 Quest.tick(dt/battleRate)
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
 // F 交互（E 留作备用）；走路键收起对话框（框架的卡不收）；B 背包“行囊与见闻”（I 留作备用；框架的卡开着时不接）；Esc 收起对话框或暂停
 if(key==='f'||key==='e')interact();if(walkKeys.includes(key)&&!box.hidden&&phase!==5&&!paused&&!questClose)closeBox();if((key==='b'||key==='i')&&!paused&&phase!==2&&phase!==5&&!questClose){if(!box.hidden)closeBox();else panel('行囊与见闻',[...jobs].filter(j=>!(['旧桶','修桶'].includes(j)&&jobs.has('还桶'))).join(' · ')||'尚无记录。')}if(key==='escape'){if(phase!==5){if(!box.hidden)closeBox();else paused=!paused}}}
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
