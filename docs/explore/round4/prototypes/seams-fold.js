const {run,out} = require('./lib'); const {open}=require('./lib2');
// bent thick strips standing in for a folded piece; throwaway
const HELPERS = `
window.woolPic=function(cols,rows,col){ const s=8,c=document.createElement('canvas'); c.width=cols*s; c.height=Math.round(rows*s*.72); const x=c.getContext('2d'), h=c.height/rows;
 for(let r=0;r<rows;r++)for(let q=0;q<cols;q++){ x.fillStyle=col(q,r); x.fillRect(q*s,r*h,s+1,h+1);
  x.strokeStyle='rgba(40,20,8,.28)'; x.lineWidth=1.3; x.beginPath(); x.moveTo(q*s+1,r*h); x.lineTo(q*s+s/2,r*h+h); x.lineTo(q*s+s-1,r*h); x.stroke(); } return c; };
window.strip=async function(o){ const THREE=studio.THREE; const N=420, M=64;
 const path=[]; let len=0; for(let i=0;i<=N;i++){ const p=o.path(i/N); if(i) len+=Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1],p[2]-path[i-1][2]); path.push(p); }
 const cum=[0]; for(let i=1;i<=N;i++) cum.push(cum[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1],path[i][2]-path[i-1][2]));
 const pos=[],uv=[],idx=[], w=o.w, t=o.t;
 for(let i=0;i<=N;i++){ const a=new THREE.Vector3(...path[Math.max(0,i-1)]), b=new THREE.Vector3(...path[Math.min(N,i+1)]), tg=b.sub(a).normalize(), side=new THREE.Vector3(0,0,1), up=side.clone().cross(tg).normalize(), P=new THREE.Vector3(...path[i]);
  for(let j=0;j<=M;j++){ // round the cross-section: top, edge, bottom, edge
   const a2=j/M*Math.PI*2, ca=Math.cos(a2), sa=Math.sin(a2), sx=Math.sign(ca)*Math.pow(Math.abs(ca),.18)*w/2, sy=Math.sign(sa)*Math.pow(Math.abs(sa),.55)*t/2;
   const wob=(o.wob||0)*Math.sin(i*.05+sx*.16)*Math.sin(sx*.33+i*.013);
   const v=P.clone().addScaledVector(side,sx).addScaledVector(up,sy+wob); if(o.floor!==undefined && v.y<o.floor && v.z<o.edge) v.y=o.floor; pos.push(v.x,v.y,v.z);
   uv.push(o.u0+(o.u1-o.u0)*(sx/w+.5), 1-(o.v0+(o.v1-o.v0)*cum[i]/len)); } }
 for(let i=0;i<N;i++)for(let j=0;j<M;j++){ const a=i*(M+1)+j,b=a+1,c=a+M+1,d=c+1; idx.push(a,b,c,b,d,c); }
 const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals();
 const tex=new THREE.CanvasTexture(o.canvas); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8;
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:1.5,roughness:.95,side:THREE.DoubleSide}));
 m.castShadow=m.receiveShadow=true; m.renderOrder=102; const grp=new THREE.Group(); grp.add(m); grp.position.set(...(o.at||[0,0,0])); grp.rotation.y=o.yaw||0; studio.scene.add(grp); return grp; };
// S-folded path: straight runs joined by half circles. runs: end x of each run
window.sfold=function(start,ends,pitch,base){ const seg=[]; let x=start,y=base,z=0;
 ends.forEach((e,i)=>{ const dir=Math.sign(e-x); const sx0=x, sy0=y; seg.push({len:Math.abs(e-x),f:k=>[sx0+dir*k,sy0,0]}); x=e;
  if(i<ends.length-1){ const R=pitch/2, y0=y, x0=x; seg.push({len:Math.PI*R,f:k=>{const a=k/R; return [x0+dir*R*Math.sin(a), y0+R-R*Math.cos(a),0];}}); y+=pitch; } });
 const L=seg.reduce((s,g)=>s+g.len,0); return {L, at:u=>{ let k=u*L; for(const g of seg){ if(k<=g.len) return g.f(k); k-=g.len; } return seg[seg.length-1].f(seg[seg.length-1].len); }}; };
`;
async function stage(pg){ await pg.addScriptTag({content:HELPERS}); await pg.evaluate(()=>{ studio.assembly.group.visible=false; $('studioBar').style.display='none'; $('studioBack').style.display='none'; }); }
async function view(pg,pos,at,name){ await pg.evaluate(([pos,at])=>{ const c=studio.camera; c.clearViewOffset(); c.fov=34; c.position.set(...pos); c.up.set(0,1,0); c.lookAt(...at); c.updateProjectionMatrix(); studio.room.ceiling.visible=true; studio.lights.setTarget(at); studio.post.render(); },[pos,at]); await pg.waitForTimeout(400); await pg.evaluate(()=>studio.post.render()); await pg.screenshot({path:`${out}/${name}.png`}); }
const SCARF=`woolPic(40,504,(q,r)=>['#2B2D42','#F6F1EB','#B5533C','#F6F1EB'][Math.floor((503-r)/14)%4])`;
const BL=`woolPic(240,420,(q,r)=>(q<8||r<8||q>231||r>411)?'#B5533C':((Math.floor(q/30)+Math.floor((419-r)/42))%2?'#2F5D62':'#F6F1EB'))`;
const which=process.argv[2]||'all';
run(async()=>{
 let pg;
 if(which!=='blanket'){
 pg=await open('scarf'); await stage(pg);
 const D=await pg.evaluate(()=>studio.layout.tableD);
 await pg.evaluate(`(async()=>{ const c=${SCARF}; const p=sfold(-31,[31,-27,23],3.4,1.3);
   await strip({canvas:c,w:20,t:1.9,u0:0,u1:1,v0:0,v1:1,wob:.35,yaw:-.3,at:[0,0,30],path:u=>{const q=p.at(u); return [q[0],q[1]+.3*Math.max(0,Math.sin(u*40)),q[2]+(u-.5)*9];}}); })()`);
 await view(pg,[8,66,118],[0,2,30],'scarf-a');
 // draped: lies along the table, then over the front edge
 await pg.evaluate(([D])=>{ studio.scene.children.filter(o=>o.isGroup&&o.children[0]&&o.children[0].material&&o.children[0].material.map&&o.children[0].geometry.attributes.position.count>20000).forEach(o=>o.visible=false); },[D]);
 await pg.evaluate(`(async()=>{ const c=${SCARF}; const E=${D}/2, R=2.6; const flat=118, turn=R*Math.PI/2;
   const prof=s=>{ if(s<flat) return [E+R-turn-flat+s, 1.3]; if(s<flat+turn){const a=(s-flat)/R; return [E+R-turn+R*Math.sin(a), 1.3-R+R*Math.cos(a)];} return [E+R-turn+R, 1.3-R-(s-flat-turn)]; };
   // drawn along x, then turned so x points at the viewer; the far half loops back on itself
   await strip({canvas:c,w:20,t:1.8,u0:0,u1:1,v0:0,v1:1,wob:.3,yaw:-Math.PI/2,path:u=>{ const s=u*180; const [x,y]=prof(s); const bend=u<.66?26*Math.sin((.66-u)/.66*Math.PI*1.25):0; return [x,y+.25*Math.max(0,Math.sin(u*31)),bend+(x>E-8?0:0)]; }}); })()`);
 await view(pg,[95,75,D/2+120],[0,-12,D/2-35],'scarf-b');
 await pg.context().close();
 }
 if(which!=='scarf'){
 pg=await open('blanket'); await stage(pg);
 const D=await pg.evaluate(()=>studio.layout.tableD);
 // folded in thirds, then in half: three thick layers, each doubled
 await pg.evaluate(`(async()=>{ const c=${BL};
   for(let k=0;k<3;k++){ const p=sfold(-37+k*.8,[36-k*.6,-35+k*1.6],3.3,1.6+k*6.5);
     await strip({canvas:c,w:40-k*.9,t:2.9,u0:[0,.667,.333][k],u1:[.333,1,.667][k],v0:0,v1:1,wob:.3,yaw:-.45,at:[k*.3,0,30+k*.4],path:p.at}); } })()`);
 await view(pg,[10,85,145],[0,4,30],'blanket-a');
 await pg.evaluate(()=>{ studio.scene.children.filter(o=>o.isGroup&&o.children[0]&&o.children[0].geometry&&o.children[0].geometry.attributes.position.count>20000&&o.children[0].material.bumpScale===1.5).forEach(o=>o.visible=false); });
 // thrown over the near end of the table
 await pg.evaluate(`(async()=>{ const c=${BL}; const E=${D}/2, R=3, flat=80, turn=R*Math.PI/2;
   await strip({canvas:c,w:120,t:1.6,u0:0,u1:1,v0:0,v1:1,wob:1.6,yaw:-Math.PI/2,path:u=>{ const s=u*150; let x,y; if(s<flat){x=E+R-turn-flat+s;y=2.2;} else if(s<flat+turn){const a=(s-flat)/R; x=E+R-turn+R*Math.sin(a); y=2.2-R+R*Math.cos(a);} else {x=E+R-turn+R; y=2.2-R-(s-flat-turn);} return [x,y,0]; }}); })()`);
 await view(pg,[105,115,D/2+170],[0,-18,D/2-30],'blanket-b');
 await pg.context().close();
 }
});
