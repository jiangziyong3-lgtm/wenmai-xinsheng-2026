function setupRadar(){
  const DPR=Math.max(1,Math.min(3,window.devicePixelRatio||1)),TAU=Math.PI*2;
  const WX0=-18000,WX1=16000,WZ0=-11000,WZ1=12100,VIEW=9000;
  let seed=987654321;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const tex=document.createElement('canvas');tex.width=tex.height=220;const tx=tex.getContext('2d');
  for(let i=0;i<1100;i++){const x=rnd()*220,y=rnd()*220,r=.4+rnd()*1.7;tx.fillStyle=rnd()<.5?'rgba(125,95,55,.10)':'rgba(255,247,222,.13)';tx.beginPath();tx.arc(x,y,r,0,TAU);tx.fill();}
  for(let i=0;i<26;i++){const x=rnd()*220,y=rnd()*220,r=10+rnd()*30,g=tx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(138,104,60,.10)');g.addColorStop(1,'rgba(138,104,60,0)');tx.fillStyle=g;tx.beginPath();tx.arc(x,y,r,0,TAU);tx.fill();}
  const cv=document.createElement('canvas');
  cv.style.cssText='position:fixed;top:95px;right:3%;width:170px;height:170px;border-radius:50%;pointer-events:none;z-index:40;box-shadow:0 0 0 3px #6f5432,0 0 0 5px #3a2a16,0 8px 20px rgba(0,0,0,.45)';
  if(location.search==="?model")return; document.body.appendChild(cv);
  const ctx=cv.getContext('2d');
  let big=false,size=170,lastKey='',geo=null;
  function buildGeo(){
    const road=[],river=[],bridges=[];let prev=null;
    for(let z=WZ0;z<=WZ1;z+=300){
      const rx=roadX(z),vx=riverX(z);road.push([rx,z]);river.push([vx,z]);
      const d=rx-vx;if(prev!==null&&prev*d<0)bridges.push([(rx+vx)/2,z]);prev=d;
    }
    geo={road,river,bridges:[-4800,5300].map(z=>[riverX(z),z])};
  }
  function pathRR(x,y,w,h,r){
    ctx.beginPath();
    if(ctx.roundRect){ctx.roundRect(x,y,w,h,r);return;}
    ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
  }
  function applySize(){
    size=big?Math.max(280,Math.round(Math.min(window.innerWidth,window.innerHeight)*.84)):170;
    const st=cv.style;st.width=size+'px';st.height=size+'px';
    if(big){st.left='50%';st.top='50%';st.right='auto';st.transform='translate(-50%,-50%)';st.borderRadius='18px';}
    else{st.left='auto';st.top='95px';st.right='3%';st.transform='none';st.borderRadius='50%';}
    cv.width=Math.round(size*DPR);cv.height=Math.round(size*DPR);lastKey='';
  }
  function draw(){
    const cw=size,R=cw/2;ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,cw,cw);
    const cxW=big?(WX0+WX1)/2:p.x,czW=big?(WZ0+WZ1)/2:p.y;
    const S=big?Math.min(cw/(WX1-WX0+1600),cw/(WZ1-WZ0+1600)):cw/VIEW,OX=cw/2-cxW*S,OZ=cw/2-czW*S;
    const X=x=>x*S+OX,Y=z=>z*S+OZ;
    ctx.save();
    if(big)pathRR(1,1,cw-2,cw-2,18);else{ctx.beginPath();ctx.arc(R,R,R-1,0,TAU);}
    ctx.clip();
    const bg=ctx.createRadialGradient(R*.75,R*.7,R*.05,R,R,R*1.15);
    bg.addColorStop(0,'#f4e8c8');bg.addColorStop(.6,'#e4d1a7');bg.addColorStop(1,'#c3a878');
    ctx.fillStyle=bg;ctx.fillRect(0,0,cw,cw);
    ctx.globalAlpha=.85;ctx.drawImage(tex,0,0,cw,cw);ctx.globalAlpha=1;
    ctx.lineJoin='round';ctx.lineCap='round';
    const offs=(pts,d,dir)=>{
      const o=[];
      for(let i=0;i<pts.length;i++){
        const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
        let dx=b[0]-a[0],dz=b[1]-a[1];const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
        let nx=-dz,nz=dx;if(nx*dir<0){nx=-nx;nz=-nz;}
        const w=d*(1+.16*Math.sin(i*.85+i*i*.02+d*.001));
        o.push([pts[i][0]+nx*w,pts[i][1]+nz*w]);
      }
      return o;
    };
    const poly=pts=>{ctx.beginPath();pts.forEach((q,i)=>{const sx=X(q[0]),sy=Y(q[1]);i?ctx.lineTo(sx,sy):ctx.moveTo(sx,sy);});};
    const ridge=(pts,dir,name)=>{
      if(!pts||pts.length<2)return;
      const out=offs(pts,4200,dir);ctx.beginPath();
      pts.forEach((q,i)=>{const sx=X(q[0]),sy=Y(q[1]);i?ctx.lineTo(sx,sy):ctx.moveTo(sx,sy);});
      for(let i=out.length-1;i>=0;i--)ctx.lineTo(X(out[i][0]),Y(out[i][1]));
      ctx.closePath();ctx.fillStyle='rgba(146,117,72,.20)';ctx.fill();
      for(const d of [0,900,1800,2700,3600]){poly(offs(pts,d,dir));ctx.strokeStyle='rgba(88,66,36,'+(d?.28:.5)+')';ctx.lineWidth=d?.9:1.5;ctx.stroke();}
      const m=pts[pts.length>>1];ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+(big?15:11)+'px "PingFang SC","Microsoft YaHei",serif';
      ctx.lineWidth=3;ctx.strokeStyle='rgba(246,236,208,.9)';ctx.strokeText(name,X(m[0]),Y(m[1]));
      ctx.fillStyle='#4a3418';ctx.fillText(name,X(m[0]),Y(m[1]));
    };
    if(typeof westLine!=='undefined')ridge(westLine,1,'金柜山');
    if(typeof eastLine!=='undefined')ridge(eastLine,-1,'翠屏山');
    poly(geo.river);ctx.strokeStyle='#6d93a0';ctx.lineWidth=big?2.4:3.4;ctx.stroke();
    poly(geo.river);ctx.strokeStyle='#a8c3ca';ctx.lineWidth=big?1:1.4;ctx.stroke();
    poly(geo.road);ctx.strokeStyle='#7d5f36';ctx.lineWidth=big?2:2.8;ctx.stroke();
    poly(geo.road);ctx.strokeStyle='#cbaa72';ctx.lineWidth=big?.9:1.3;ctx.stroke();
    ctx.strokeStyle='#5f431f';ctx.lineWidth=big?3:4.2;
    for(const b of geo.bridges){ctx.beginPath();ctx.moveTo(X(b[0]-300),Y(b[1]));ctx.lineTo(X(b[0]+300),Y(b[1]));ctx.stroke();}
    ctx.save();ctx.setLineDash(big?[8,5]:[5,3.5]);ctx.lineWidth=big?2.2:1.7;ctx.strokeStyle='rgba(72,48,22,.85)';
    const ax=X(-15200),ay=Y(-9800),aw=(13400+15200)*S,ah=(10300+9800)*S;
    if(ctx.roundRect){ctx.beginPath();ctx.roundRect(ax,ay,aw,ah,Math.min(aw,ah)*.12);}else{ctx.beginPath();ctx.rect(ax,ay,aw,ah);}
    ctx.stroke();ctx.restore();
    if(typeof POI!=='undefined'){
      const fz=big?13:9.5;ctx.font='600 '+fz+'px "PingFang SC","Microsoft YaHei",sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
      for(const q of POI){
        const sx=X(q[1]),sy=Y(q[2]);if(!big){const dx=sx-R,dy=sy-R;if(dx*dx+dy*dy>(R-16)*(R-16))continue;}
        ctx.beginPath();ctx.arc(sx,sy,big?3:2.2,0,TAU);ctx.fillStyle='#8c3524';ctx.fill();
        ctx.lineWidth=1.2;ctx.strokeStyle='rgba(250,240,214,.95)';ctx.stroke();
        ctx.lineWidth=3;ctx.strokeStyle='rgba(246,236,208,.9)';ctx.strokeText(q[0],sx+fz*.55,sy+1);
        ctx.fillStyle='#3d2b16';ctx.fillText(q[0],sx+fz*.55,sy+1);
      }
    }
    const px=X(p.x),py=Y(p.y);
    ctx.save();ctx.translate(px,py);ctx.rotate(typeof yaw==='number'?yaw:0);
    ctx.beginPath();ctx.arc(0,0,14,0,TAU);ctx.fillStyle='rgba(255,246,216,.18)';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6.5,7);ctx.lineTo(0,4);ctx.lineTo(-6.5,7);ctx.closePath();
    ctx.fillStyle='#bf3b28';ctx.fill();ctx.lineWidth=1.4;ctx.strokeStyle='#fff4dc';ctx.stroke();ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+(big?16:11)+'px serif';
    ctx.fillStyle='rgba(58,38,18,.92)';ctx.fillText('N',R,big?20:15);
    ctx.font='600 '+(big?14:10)+'px "PingFang SC","Microsoft YaHei",serif';
    ctx.fillStyle='rgba(70,48,24,.85)';ctx.fillText('地形示意',R,cw-(big?18:9));
    const vg=ctx.createRadialGradient(R,R,R*.55,R,R,R*1.06);
    vg.addColorStop(0,'rgba(60,40,18,0)');vg.addColorStop(1,'rgba(60,40,18,.32)');
    ctx.fillStyle=vg;ctx.fillRect(0,0,cw,cw);ctx.restore();
    ctx.lineWidth=2;ctx.strokeStyle='rgba(96,70,38,.85)';
    if(big)pathRR(1.5,1.5,cw-3,cw-3,17);else{ctx.beginPath();ctx.arc(R,R,R-2,0,TAU);}
    ctx.stroke();
  }
  let nextPaint=0
  const frame=(now)=>{
    if(now<nextPaint){requestAnimationFrame(frame);return}
    nextPaint=now+1000/24
    if(typeof phase!=='undefined'&&phase===2){if(cv.style.display!=='none')cv.style.display='none';requestAnimationFrame(frame);return;}
    if(cv.style.display==='none'){cv.style.display='block';lastKey='';}
    if(!geo&&typeof roadX==='function'&&typeof riverX==='function')buildGeo();
    const key=[big,p.x,p.y,typeof yaw==='number'?yaw:0,size,window.innerWidth,window.innerHeight].join('|');
    if(geo&&key!==lastKey){lastKey=key;draw();}
    requestAnimationFrame(frame);
  };
  window.addEventListener('keydown',e=>{
    if((e.key!=='m'&&e.key!=='M')||(typeof phase!=='undefined'&&phase===2))return;
    const t=e.target;if(t&&/INPUT|TEXTAREA|SELECT/i.test(t.tagName||''))return;
    big=!big;applySize();
  });
  window.addEventListener('resize',()=>{if(big)applySize();});
  applySize();requestAnimationFrame(frame);
  return function updateRadar(){lastKey='';};
}
