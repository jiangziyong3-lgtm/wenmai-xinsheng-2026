'use strict';
/* 寒关行 · 冬雪 360°. A walkable historical fiction presented as an image-based three-dimensional sphere.
   Year 1449 fictional guard; historically cited plot beats retain their sources in the in-page Gazette.
   Image-based projection, movement, light/sound, choices and saves run locally. No network or account required. */
(()=>{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const canvas=$('#view'), ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:false}), TW=Math.PI*2, cv=document.createElement('canvas'), cx=cv.getContext('2d');
const rad=d=>d*Math.PI/180, deg=r=>r*180/Math.PI, wrap=r=>Math.atan2(Math.sin(r),Math.cos(r));
const ROUND='roundRect' in cx; // r160-era browsers supported; rounded source brushes use canvas paths below.
const saveKey='juyong-han-guan-v1'; let sourceImg=null;
let state={yaw:0,pitch:5,x:0,z:14,t:0,energy:100,warm:false,seen:new Set(),choices:{},docs:[],over:false,name:''};
let memo=null; try{memo=JSON.parse(localStorage.getItem(saveKey)||'null');if(memo){memo.seen=new Set(memo.seen||[])} }catch(_){memo=null}
let world=null, intro=$('#campaign').style, soundOn=false, audio=null, renderDirty=true, paused=false;
const visited=[];let last=performance.now(),lastAngle=0,moving=0,tipTimeout;
const westHouse={x:-11,z:5,r:4.5},gate={x:0,z:-18,r:4.4},stall={x:10,z:3,r:3.6},post={x:6.2,z:13,r:2.6},snowbank={x:-4.4,z:2,r:3.4},watch={x:-9,z:-3.8,r:4};const spots=[westHouse,gate,stall,post,snowbank,watch];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), lerp=(a,b,k)=>a+(b-a)*k;
function toast(text,duration=2800){const o=$('#tip');o.textContent=text;o.classList.remove('gone');clearTimeout(tipTimeout);tipTimeout=setTimeout(()=>o.classList.add('gone'),duration)}
function renderPicture(){
 sourceImg=world.pano;
 renderDirty=false;draw(performance.now());
}
async function loadImage(url){if(window.createImageBitmap){let blob=await (await fetch(url)).blob();const bitmap=await createImageBitmap(blob);bitmap.naturalWidth=bitmap.width;bitmap.naturalHeight=bitmap.height;return bitmap}return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('图片加载失败：'+im.src));im.src=url})}
async function loadWorld(){
 if(world)return world;
 const im=await loadImage('fortress-panorama.jpg');world={pano:im};renderPicture();return world;
}
function worldAt(yaw,safe=true){
 let target=memo&&!state.name?memo:state;
 if(target===memo&&!safe)target=state;
 let p=[target.x,target.z];let ang=wrap(Math.atan2(-p[0],-p[1]));
 if(Math.abs(ang)>rad(90))ang=wrap(ang+(ang>0?-Math.PI:Math.PI));
 if(p[1]<-4)return null;
 return {x:clamp(-9+(ang/rad(49))*5, -9,9),z:clamp(10+p[1],9,68)};
}
function dirLabel(){
 const d=Math.abs(wrap(state.yaw)%TW)/rad(90);
 if(d>.875)return '南望 · 来路';if(d>.625)return '西市 · 檐下旧铺';if(d>.375)return '北望 · 关门雪色';return '东市 · 炭火暖灯';
}
function compass(){
 let dirs=['north','east','south','west'];for(let n of $$('.compass [data-dir]')){n.classList.toggle('here',n.dataset.dir===dirs[Math.round(wrap(state.yaw)/rad(90))&3])}
 $('#floor').firstChild.nodeValue=dirLabel();
}
function draw(now=performance.now()){
 if(!world||!sourceImg)return;
 const w=canvas.width=1536,h=canvas.height=768, W=sourceImg.width,H=sourceImg.height;
 const a=rad(78),vw=Math.min(W,W*.64),vh=Math.min(H,vw*H/W*.89);
 const x=Math.max(0,Math.min(W-vw,wrap(state.yaw)/TW*W+W*.5-vw/2));
 const y=Math.max(0,Math.min(H-vh,H*.5-vh*.5+(5-state.pitch)*2.4));
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.drawImage(sourceImg,x,y,Math.max(vw,300),Math.max(vh,150),0,0,w,h);
 if(state.warm){let g=ctx.createRadialGradient(w*.5,h*.57,0,w*.5,h*.57,w*.69);g.addColorStop(0,'rgba(255,212,156,.09)');g.addColorStop(1,'rgba(8,19,38,.10)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
 for(const it of $$('.hotspot')){const ox=Math.sin(wrap(rad(it.dataset.yaw)-state.yaw)),oy=Number(it.dataset.elev);it.hidden=Math.abs(ox)>1.34;if(it.hidden)continue;it.style.left=(50+ox*57)+'%';it.style.top=(52+oy*4.7+(state.pitch-5)*.7)+'%'}
}
function vhFor(W,H,vw){return Math.min(H,vw*H/W/(Math.cos(rad(5))**2)*.93)}
function bindHotspot(html){
 $('#hotspots').innerHTML=['gate|3|-7|入关的第一日','house|-28|-3|檐下 · 老铺','stall|29|-2|炉火 · 一碗热食','post|15|0|新来戍卒 · 问问路'].map((s,i)=>{let [id,y,p,t]=s.split('|');return `<button class="hotspot" data-id="${id}" data-yaw="${y}" data-elev="${p}" style="left:50%;top:50%">${t}</button>`}).join('');
 $$('.hotspot').forEach(b=>b.addEventListener('click',()=>{let id=b.dataset.id;state.yaw=rad(Number(b.dataset.yaw));state.pitch=6;renderDirty=true;if(id==='house')story('house');else if(id==='stall')story('stall');else if(id==='post')story('post');else if(id==='gate')story('gate');}));
}
function hideNarrative(){$('#narrative').hidden=true}
function openSheet(kicker,html){$('#narrative').hidden=false;$('#sheet').innerHTML=`<div class="eyebrow">${kicker}</div>${html}`}
function closeNarrative(ev){if(ev&&ev.target!==$('#narrative')&&!ev.target.classList.contains('quiet')&&!ev.target.classList.contains('confirm'))return;hideNarrative();draw()}
$('#narrative').addEventListener('click',closeNarrative); 
function story(id){
 if(id==='gate'){
  openSheet('第一日 · 关门前',`<h2>关门何以守七日</h2><p>正统十四年冬，也先率兵攻居庸。守将罗通一面让守军举起自己的旗帜、循山往来，使来敌疑有伏兵；一面汲水灌城，寒夜水结成冰，云梯再也搭不上来。</p><p>敌人围了七日，最终退走。城头上这几天的风雪，你才刚刚看见。</p><div class="source">史事依据 ·《明史》卷一六〇《罗通传》及所引《都御史罗公通传》记载。守卒姓名、食物、住处为虚构。</div><div class="actions"><button class="quiet">远眺关门</button></div>`);
 }else if(id==='house'){
  if(state.choices.house){openSheet('西市 · 檐下','<h2>欠下这一碗</h2><p>胡婆望向门外：“雪天行路，先暖一碗。记在我这儿的账上，不怕。”西市门窗紧闭，屋里却还留着热壶。</p><p>你记下了：待会儿从炉火那边回来，要给她带个平安的口信。</p><button class="quiet">回到街心</button>');return}
  state.energy=clamp(state.energy+10,0,100);state.choices.house=true;
  openSheet('西市 · 檐下','<h2>碗里有热气</h2><p>你顺着屋檐底下的炉香叩门。街坊胡婆添了一盏热汤，又把一小把炒热的糠塞到你手里：“暖着些，夜里守城可不要硬扛。”</p><p>热汤下肚，您的体力恢复了少许。<span style="color:#c9aa7d">行囊记下：半盏热汤。</span></p><div class="actions"><button class="quiet">道谢离开</button></div>');
 }else if(id==='stall'){
  openSheet('东市 · 炉火','<h2>面摊的烟火</h2><p>铁锅里的水滚着。铁匠的学徒把两只旧桶搬到灶边：“灌城用的桶，箍都紧过了。天冷，别让水在桶里结了冰。”</p><p>你问今年的冬衣够不够。他笑了一下：“补丁摞补丁，挡风就好。”</p><div class="source">汲水灌城见《明史·罗通传》。“紧桶箍”的对话人物与细节为剧情演绎。</div><div class="actions"><button class="quiet">谢过，回到街心</button></div>');
 }else if(id==='post'){
  if(!state.name){openSheet('来路 · 戍卒点名','<h2>报上你的名字</h2><p>风雪里，守门头目问你从哪里来。你想了想。</p><label for="name">守卒名</label><input id="name" maxlength="12" placeholder="例如：林戍" value=""><div class="err" id="nameerr"></div>');const inp=$('#name');inp.focus();inp.addEventListener('keydown',e=>{if(e.key==='Enter')submitName()});return}
  openSheet('来路 · 戍卒点名','<h2>林戍，先巡一巡</h2><p>你在册上按了个手印。头目指了指北边的关门：“雪停前先熟悉街面。西边檐下、东边炉火，还有城头这几日的旧事，你都去看看。回头来和我说一声所见所知。”</p><div class="source">玩家化名与巡街支线是叙事设计。“关门解疑”是可查阅的历史札记，并非城下识破冒充事件。</div><div class="actions"><button class="quiet">开始巡街</button></div>');
 } else if(id==='snowbank'){
  state.choices.snow=true;openSheet('北街 · 城门一侧','<h2>檐下结的凌</h2><p>屋檐上已经挂了冰凌，风里带着铁锈和松烟的味道。你想起老人说过：城垣迎风的一侧，若不及时泼水，干冷的风一滴一滴也吹得走。</p><p>汲水灌城、趁夜成冰，便是这一次守关的紧要处。</p><div class="source">据《明史·罗通传》：通汲水灌城，水坚不得近，七日遁走。</div><div class="actions"><button class="quiet">收起札记</button></div>');return;
 }
}
function submitName(){let el=$('#name');let name=el.value.trim().replace(/[<>{}]/g,'').slice(0,12);if(name.length<1){$('#nameerr').textContent='请写一个称呼，或点“离开”暂不报知。';return}state.name=name;state.docs.push('names');hideNarrative();save();toast('记下了：'+name+'。沿街找找关城事务，回来再谈。',4200);draw()}
function openJournal(){
 makePlateDocs();
 const known=['house','stall','snow'].filter(x=>state.choices[x]).length;let docs=state.docs.map(d=>`<li>${d}</li>`).join('')||'<li>尚未记下见闻。</li>';
 openSheet('行囊 · 见闻录',`<h2>${state.name||'未署名的守卒'}的札记</h2><p>${known}/3 处街巷见闻。<br>${state.name?'已向城门侧的守门头目报到。':'尚未报到。'}</p><div class="source"><b style="color:#d9bb8d">所记</b><ul style="padding-left:20px;line-height:1.8">${docs}</ul><p style="margin-top:10px"><b style="color:#d9bb8d">史事与演绎</b>　罗通任居庸关守将。敌军围城，借山上旌旗令敌疑有伏兵；灌水于城墙，水结成冰，敌军围七日而退。以上据《明史》卷一六〇本传与传记转引。玩家沿街与虚构街坊寒暄、报名的行动为演绎。意向底景不是1449年实测复原。</p></div><div class="actions"><button class="quiet">合上行囊</button></div>`)
}
function makePlateDocs(){if(state.docs.includes('汇报'))return;if(state.name&&state.seen.size>=2&&state.docs.includes('回报')){state.docs.push('汇报');state.docs.push('罗通守关故事 · 城门处可再读'); }else if(state.name&&state.seen.size>=2&&state.docs.includes('初见')){state.docs.push('回报');state.docs.push('罗通守关故事 · 城门处可再读')}}
function save(){try{localStorage.setItem(saveKey,JSON.stringify({...state,seen:[...state.seen]}))}catch(_){}}
function resetIntro(){
 const old=memo;$('#campaign').style.display='flex';$('#campaign').classList.remove('again');intro='flex';
 if(old&&old.name){let b=$('#enter');b.textContent='继续雪中行'; $('.prologue .date').textContent='正统十四年冬 / 居庸关 / 续行记';$('.prologue p').innerHTML='朔风里，关城静得听得见瓦上的雪。<br>你走时写下的札记，还留在这条街。'}
}
function enter(stored){
 hideNarrative();$('#campaign').style.display='none';document.querySelector('.prologue').style.display='none';document.body.classList.add('started');paused=false;
 if(stored){state={...state,...stored,seen:new Set(stored.seen||[]) } }
 if(!state.name)setTimeout(()=>{if(!paused&&!state.name)story('post')},550);draw();startSound()
}
$('#enter').addEventListener('click',()=>enter(memo));$('#torch').addEventListener('click',()=>{state.warm=!state.warm;document.body.classList.toggle('attic',state.warm);$('#torch').textContent=state.warm?'天光':'暖光';renderDirty=true;draw();save()});
function startSound(){if(audio)return;try{const a=new (window.AudioContext||window.webkitAudioContext)(), b=a.createBuffer(1,a.sampleRate*3,a.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){let w=Math.random()*2-1;l=l*.985+w*.015;d[i]=l*.6+w*.09}const s=a.createBufferSource();s.buffer=b;s.loop=true;const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=460;f.Q.value=.3;const g=a.createGain();g.gain.value=0.0001;let osc=a.createOscillator();osc.type='sine';osc.frequency.value=62;let og=a.createGain();og.gain.value=.00005;osc.connect(og);og.connect(a.destination);osc.start();s.connect(f);f.connect(g);g.connect(a.destination);s.start();audio={a,g,b,g0:0}}catch(e){soundOn=false;$('#sound').textContent='风声 · 不可用'}}
function windSound(now){if(!audio)return;let active=document.activeElement;const vol=soundOn&&!paused&&!$('#narrative').hidden===false?.055:.0001;audio.g.gain.setTargetAtTime(vol*(.72+.28*Math.sin(now*.00073)+.15*Math.sin(now*.00217)),audio.a.currentTime,.2);}
document.addEventListener('click',e=>{});$('#sound').addEventListener('click',()=>{startSound();soundOn=!soundOn;if(audio&&audio.a.state==='suspended')audio.a.resume();$('#sound').textContent=soundOn?'风声 · 开':'风声 · 关'});
let down=false,px=0,py=0;
function point(e){return [e.clientX,e.clientY]}
canvas.addEventListener('pointerdown',e=>{down=true;px=e.clientX;py=e.clientY;canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'});
canvas.addEventListener('pointerup',e=>{down=false;canvas.style.cursor='grab'});canvas.addEventListener('pointercancel',()=>{down=false});
canvas.addEventListener('pointermove',e=>{if(!down||paused||!$('#narrative').hidden)return;let dx=e.clientX-px,dy=e.clientY-py;px=e.clientX;py=e.clientY;turn(-dx*.0038,dy*.0027)});
function turn(dx,dy){state.yaw=wrap(state.yaw+clamp(dx,-.22,.22));state.pitch=clamp(state.pitch+clamp(dy,-.10,.10),-15,23);renderDirty=true;compass();draw()}
window.addEventListener('resize',()=>{renderDirty=true;draw()});
window.addEventListener('keydown',e=>{if(['INPUT','BUTTON'].includes(e.target.tagName)&&e.key!=='Escape')return;let k=e.key.toLowerCase();if(k==='escape'){if($('#narrative').hidden&&document.body.classList.contains('started')){paused=!paused;toast(paused?'暂歇。按 Esc 再入风雪。':'推门，再行。',1600)}return}if(paused||!document.body.classList.contains('started'))return;if(['arrowleft','arrowright','a','d'].includes(k)){turn(k==='arrowleft'||k==='a'?-.085:.085,0);e.preventDefault()}if(k==='arrowup'){turn(0,.10);e.preventDefault()}if(k==='arrowdown'){turn(0,-.10);e.preventDefault()}if(k==='i'){if($('#narrative').hidden)openJournal();else hideNarrative()} if(k==='enter'&&!$('#narrative').hidden&&$('#sheet').querySelector('.quiet')){$('#sheet').querySelector('.quiet').click()}if(k==='r'&&$('#narrative').hidden){if(confirm('从入关处重新开始，覆盖这趟的见闻？')){localStorage.removeItem(saveKey);location.reload()}}});
function forward(delta){
 if(!$('#narrative').hidden)return;
 state.z=clamp(state.z+delta*.34,0,28);if(state.z>16)state.z=16;
 state.x=clamp(state.x-Math.sin(state.yaw)*delta*.16,-2.9,2.9);state.t+=1;
 let status='';
 if(state.z<18)status='沿湿冷的街心走近城门';
 if(state.z>23)status='身后是雪压的来路';
 if(state.z<16&&state.name&&state.seen.size>=2&&!state.docs.includes('回报')){state.docs.push('回报');toast('你已看过街巷：回城门侧找头目，回报见闻。',4200)}
 save();draw();
}
let lastTick=0;
function tick(now){
 let dt=Math.min(.05,(now-last)/1000);last=now;
 if(world&&document.body.classList.contains('started')&&!paused){let k=[];for(let i=0;i<state.t;i++){};state.z=clamp(state.z,0,28);state.x=clamp(state.x+Math.sin(state.yaw)*.35*dt,-2.9,2.9);if(state.z>15.9)state.z=15.9;if(state.z<12)state.energy=clamp(state.energy-dt*.25,0,100);if(Math.abs(state.yaw-lastAngle)>1e-4){lastAngle=state.yaw}}
 compass();windSound(now);draw(now);requestAnimationFrame(tick)
}
loadWorld().then(()=>{bindHotspot();compass();if(memo){let b=$('#enter'); b.textContent='继续雪中行';$('.prologue .date').textContent='正统十四年冬 / 居庸关 / 续行记';$('.prologue p').innerHTML='朔风里，关城静得听得见瓦上的雪。<br>你走时写下的札记，还留在这条街。'}requestAnimationFrame(tick)}).catch(err=>{$('#campaign').innerHTML='<div class="prologue"><div class="kicker">寒关行</div><h1 class="title">风雪未至</h1><p>全景素材未能载入。请从目录重新打开入口，确认与 town/realm/fortress-panorama.jpg 在同一目录。</p><p>'+String(err.message||err)+'</p></div>';console.error(err)});
window.__realm={state,memo,enter,story,turn,save,get paused(){return paused},get ready(){return !!world},get soundOn(){return soundOn},get pic(){return sourceImg},draw};
})();
