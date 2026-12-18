const $=id=>document.getElementById(id), c=$('view'),g=c.getContext('2d'),box=$('box')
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
 if(phase===2){Object.assign(p,well);say(ready?'随队抵达城头':'传令兵带你赶上了队伍')}
 if(phase===3){Object.assign(p,{x:900,y:580});say('第七日 · 敌退。回街上看看故人吧。')}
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
const solid=(x,y)=>phase!==2&&houses.some(b=>Math.hypot(x-clamp(x,b.x,b.x+b.w),y-clamp(y,b.y,b.y+b.h))<19)
function move(dt){
 if(paused||(!box.hidden&&phase!==1)||phase===5)return
 const held=(a,b)=>Number(keys.has(a)||keys.has(b))
 let dx=held('d','arrowright')-held('a','arrowleft'),dy=held('s','arrowdown')-held('w','arrowup'),speed=dt*(keys.has('shift')?330:215)/(Math.hypot(dx,dy)||1)
 if(!box.hidden){dx=0;dy=0}if(phase!==2)people.forEach((n,i)=>{if(n===focus)return;
 if(phase===1&&[3,7,9,11].includes(i)){let tx=1220+[3,7,9,11].indexOf(i)*72,ty=470
 let a=Math.atan2(ty-n.y,tx-n.x);if(Math.hypot(tx-n.x,ty-n.y)>5){n.x+=Math.cos(a)*dt*115;n.y+=Math.sin(a)*dt*115}}
 else if(i===9)n.x=900+560*Math.sin(t*.18)
 })
 for(let axis of ['x','y']){
 let q={...p};q[axis]+=speed*(axis==='x'?dx:dy);q.x=clamp(q.x,25,1775);q.y=clamp(q.y,phase===2?360:30,phase===2?850:1070)
 if(solid(q.x,q.y))continue
 if(phase!==2&&people.some(n=>{if(dist(q,n)>=38||dist(q,n)>=dist(p,n))return false
 let side=axis==='x'?'y':'x',v=n[side]+(n[side]>=p[side]?1:-1)*dt*55
 let a={...n,[side]:v};if(!solid(a.x,a.y)&&v>30&&v<(side==='x'?1770:1070))n[side]=v
 return true}))continue
 Object.assign(p,q)
 }
}
function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
function dot(x,y,r,col){g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
function text(s,x,y,size=18,col='#fff0c9'){g.textAlign='center';g.font='bold '+size+'px SimSun,serif';g.fillStyle='#13262c';g.fillText(s,x+1,y+2);g.fillStyle=col;g.fillText(s,x,y)}
function person(n,i){
 let {x,y}=n
 dot(x,y,18,'#14282944');rect(x-12,y-15,9,17,'#29383a');rect(x+3,y-15,9,17,'#29383a')
 dot(x,y-25,17,i<0?'#ac3826':['#487378','#b37534','#53604a','#435876','#8c5349','#74556b'][i%6]);rect(x-15,y-21,30,4,'#e4bd74')
 dot(x,y-43,12,'#e0af79');dot(x,y-50,11,[1,4,13].includes(i)?'#c5c4b8':'#223338');if([1,13,16].includes(i))dot(x-7,y-61,6,i===16?'#2c2d32':'#d6cfba');if([3,7,9,11,17,18].includes(i))rect(x-2,y-67,5,11,'#963625');rect(x-14,y-51,28,5,'#364850')
 if(i===13){rect(x+16,y-27,4,29,'#583719');rect(x+10,y-30,12,5,'#583719')}if(i===5){rect(x+17,y-34,4,26,'#644124');rect(x+11,y-37,17,9,'#424a4b')}if(n===target||i<0||dist(n,p)<195)text(i<0?'你':n.name,x,y-72,17,n===target?'#ffdf74':'#fff1c7')
}
function draw(){
 if(c.width!==innerWidth||c.height!==innerHeight){c.width=innerWidth;c.height=innerHeight}g.resetTransform();g.clearRect(0,0,c.width,c.height);let W=c.width,H=c.height,k=Math.max(W/1800,H/1100,Math.min(W/1050,H/650))
 if(phase===2)k=Math.min(W/1680,H/850)
 g.translate(W/2,H/2);g.scale(k,k);g.translate(phase===2?-900:-clamp(p.x,W/k/2,1800-W/k/2),phase===2?-500:-clamp(p.y,H/k/2,1100-H/k/2))
 rect(0,0,1800,1100,phase===2?'#263d4b':'#899486')
 target=null
 if(phase!==2){
 rect(0,425,1800,220,'#c8ae88');rect(808,0,185,1100,'#c8ae88')
 for(let j=0;j<1200;j++)rect(j*337%1800,j*j*73%1100,5+j%17,2,'#47352519')
 houses.forEach(({x,y,w,h,name})=>{
 rect(x+12,y+15,w,h,'#192c3650');rect(x,y,w,h,'#8e5036');rect(x+105,y+100,80,100,'#4d352a')
 for(let a of [20,210]){rect(x+a,y+124,58,42,'#eab760');for(let b=0;b<6;b++)rect(x+a+b*10,y+124,3,42,'#603f2b')}
 for(let j=0;j<12;j++){rect(x+20-2*j,y+j*10,w-40+4*j,10,j%2?'#3e5658':'#4c6464')}
 rect(x-8,y+115,w+16,8,'#253f46');rect(x+90,y+98,110,36,'#262f2e');text(name,x+145,y+123,21)
 for(let a of [22,268]){rect(x+a,y+120,2,22,'#4b3022');dot(x+a,y+150,12,'#bd4526');dot(x+a,y+150,6,'#f7ae4a')}
 })
 rect(flag.x,flag.y-110,5,110,'#573725');rect(flag.x+5,flag.y-110,58,42,'#a52e23');text('集合',flag.x+35,flag.y-82)
 for(let n of people)if(dist(n,p)<100&&(!target||dist(n,p)<dist(target,p)))target=n
 people.forEach(person)
 }else{
 const a=attack()
 bays.forEach((x,i)=>{
 let left=ice[i]-t;rect(x-145,180,290,170,left>26?'#649fba':left>0?'#b9e2f4':'#687778')
 for(let j=0;j<6;j++)rect(x-145+j*50,140,38,42,'#93a3a1')
 text(i===a?'敌梯 · '+Math.max(0,Math.ceil(17-(t-1020)%20))+' 秒':left>0?'覆冰':'第 '+(i+1)+' 段',x,267,25,i===a?'#ffbd70':'#fff')
 if(i===a&&!hit){for(let d of [-23,23])rect(x+d,64,6,143,'#dba36b');for(let h=80;h<210;h+=20)rect(x-23,h,50,5,'#dba36b')}
 })
 dot(900,735,58,'#899a97');dot(900,735,43,'#244e64');text('汲水',900,745,22)
 }
 person(p,-1)
 $('hud').innerHTML='<small>居 庸 七 日　 /　 '+labels[phase]+'</small><br>'+ (phase===2?'水桶 '+(water?'满':'空')+'　护墙 '+saves:money+' 文　相识 '+seen.size+' 人　'+(jobs.has('囊')?'水囊':''))
 $('hint').textContent=t<until?notice:phase===2?'E 井边汲水 / 墙边泼水 · 提前两秒结冰':phase===1?'前往东街赤旗 · E 报到':target?'E 交谈 · '+target.name:'WASD 移动　Shift 跑步　E 互动　I 行囊　Esc 暂停'
 $('clock').textContent=time(t)+' / 30:00　'+(paused?'继续':'暂停')
}
$('clock').onclick=()=>paused=!paused
onkeydown=e=>{let key=e.key.toLowerCase();keys.add(key);if(e.repeat)return;if(key==='e')interact();if(key==='i'&&!paused&&phase!==2&&phase!==5){if(!box.hidden)closeBox();else panel('行囊与见闻',[...jobs].filter(j=>!(['旧桶','修桶'].includes(j)&&jobs.has('还桶'))).join(' · ')||'尚无记录。')}if(key==='escape'){if(phase!==5){if(!box.hidden)closeBox();else paused=!paused}}}
onkeyup=e=>keys.delete(e.key.toLowerCase())
onblur=()=>keys.clear()
let last=performance.now()
document.onvisibilitychange=()=>{last=performance.now();keys.clear()}
function frame(now){let dt=(now-last)/1000;last=now;advance(dt);move(Math.min(dt,.045));draw();requestAnimationFrame(frame)}
requestAnimationFrame(frame)
