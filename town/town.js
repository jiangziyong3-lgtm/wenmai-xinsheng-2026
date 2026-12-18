const $=id=>document.getElementById(id), c=$('view'),box=$('box')
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const names=['军需铺','面摊','马厩','北城门','营房','铁铺','药铺','校场']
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
function say(s){notice=s;until=t+5}
function closeBox(){box.hidden=true;focus=null}
function panel(title,line,actions=[]){
 box.hidden=false;box.innerHTML='<b>'+title+'</b><br>'+line+'<br>'
 for(const [label,fn] of [...actions,...(phase===5?[]:[['离开',closeBox]])]){let b=document.createElement('button');b.textContent=label;b.onclick=()=>{closeBox();fn()};box.append(b)}
}
function request(n){
 focus=n;seen.add(n.name)
 let a=[],line=phase>=3?n.end:n.day
 const act=(title,fn)=>a.push([title,fn])
 const buy=(title,cost,fn)=>act(title,()=>{if(money<cost)return say('铜钱不够');money-=cost;fn()})
 if(phase===1){line='快！东边赤旗下集合！';if(n===people[3]||dist(p,flag)<100)act('报到',register)}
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
 water=0;pours++;ice[i]=t+28;say('水正沿墙面冻结');return
 }
 if(phase===1&&dist(p,flag)<100&&!target)return register()
 if(target)request(target)
}
function advance(dt){
 if(paused||document.hidden||phase===5)return
 t=Math.min(1800,t+dt)
 while(t>=limits[phase]){
 phase++;closeBox();keys.clear()
 if(phase===1)panel('军令 · 全城集合','各队听令，速往东街赤旗下集合！两分钟后开战。')
 if(phase===2){yaw=0;Object.assign(p,well);say(ready?'随队抵达城头':'传令兵带你赶上了队伍')}
 if(phase===3){yaw=Math.PI/2;Object.assign(p,{x:900,y:580});say('第七日 · 敌退。回街上看看故人吧。')}
 if(phase===4)say('去找小旗报平安，或继续回访街坊。')
 if(phase===5){
 const summary={contacts:seen.size,pours,saves}
 panel('七日之后 · 居庸关','《明史·罗通传》记载罗通汲水灌城，敌军七日后退走。<br>本局演绎 · 相识 '+seen.size+' 人，送水 '+pours+' 次，护墙 '+saves+' 次。'+(jobs.has('救治')?'老卒的伤口已包扎。':''),[['重游',()=>location.reload()]])
 if(parent!==window)parent.postMessage({type:'finishEvent',summary},location.origin==='null'?'*':location.origin)
 }}
 if(phase===2){let w=Math.floor((t-1020)/20);if(w!==wave){wave=w;hit=false}
 if(!hit&&(t-1020)%20>=17){hit=true;if(ice[attack()]>t&&ice[attack()]<=t+26){saves++;say('冰面已成，云梯滑落！')}else say('同袍赶来帮你推下云梯')}}
}
function attack(){return (wave*3+2+Math.floor(wave/5))%5}
const solid=(x,y)=>phase!==2&&(valleySolid(x,y)||(Math.abs(x-1120)<54&&Math.abs(y-420)<36)||(Math.abs(x-470)<54&&Math.abs(y-650)<36)||[405,1270,1720].some(a=>[289,800].some(b=>Math.hypot(x-a,y-b)<23))||houses.some(b=>Math.hypot(x-clamp(x,b.x,b.x+b.w),y-clamp(y,b.y,b.y+b.h))<19))
function move(dt){
 if(paused||(!box.hidden&&phase!==1)||phase===5)return
 const held=(a,b)=>Number(keys.has(a)||keys.has(b))
 let dx=Number(keys.has('d'))-Number(keys.has('a')),dy=held('s','arrowdown')-held('w','arrowup'),speed=dt*(keys.has('shift')?235:138)/(Math.hypot(dx,dy)||1)
 if(!box.hidden){dx=0;dy=0}else{yaw+=(held('arrowright','l')-held('arrowleft','j'))*dt*2;[dx,dy]=[dx*Math.cos(yaw)-dy*Math.sin(yaw),dx*Math.sin(yaw)+dy*Math.cos(yaw)]}if(phase!==2)people.forEach((n,i)=>{if(n===focus)return;
 if(phase===1&&[3,7,9,11].includes(i)){let tx=1220+[3,7,9,11].indexOf(i)*72,ty=470
 let a=Math.atan2(ty-n.y,tx-n.x);if(Math.hypot(tx-n.x,ty-n.y)>5){n.x+=Math.cos(a)*dt*115;n.y+=Math.sin(a)*dt*115}}
 else if([8,9,11,18].includes(i)&&dist(n,p)>50){
 const row={8:485,9:540,11:597,18:625}[i]
 let dx=900+560*Math.sin(t*.12+i*1.77)-n.x
 n.x+=clamp(dx,-dt*56,dt*56);n.y+=clamp(row-n.y,-dt*25,dt*25)
 }
 })
 for(let axis of ['x','y']){
 let q={...p};q[axis]+=speed*(axis==='x'?dx:dy);q.x=clamp(q.x,phase===2?25:-18000,phase===2?1775:16000);q.y=clamp(q.y,phase===2?360:-10950,phase===2?850:12050)
 if(solid(q.x,q.y))continue
 if(phase!==2&&people.some(n=>{if(dist(q,n)>=38||dist(q,n)>=dist(p,n))return false
 let side=axis==='x'?'y':'x',v=n[side]+(n[side]>=p[side]?1:-1)*dt*55
 let a={...n,[side]:v};if(!solid(a.x,a.y)&&v>30&&v<(side==='x'?1770:1070))n[side]=v
 return true}))continue
 Object.assign(p,q)
 }
}
onkeydown=e=>{let key=e.key.toLowerCase();keys.add(key);if(e.repeat)return;if(key==='e')interact();if(key==='i'&&!paused&&phase!==2&&phase!==5){if(!box.hidden)closeBox();else panel('行囊与见闻',[...jobs].filter(j=>!(['旧桶','修桶'].includes(j)&&jobs.has('还桶'))).join(' · ')||'尚无记录。')}if(key==='escape'){if(phase!==5){if(!box.hidden)closeBox();else paused=!paused}}}
onkeyup=e=>keys.delete(e.key.toLowerCase())
onblur=()=>keys.clear()
let last=performance.now()
document.onvisibilitychange=()=>{last=performance.now();keys.clear()}
function frame(now){let dt=Math.max(0,(now-last)/1000);last=now;advance(dt);move(Math.min(dt,.045));draw();requestAnimationFrame(frame)}
// Start after scene initialization
