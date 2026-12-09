
(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
ctx.imageSmoothingEnabled=false;
const W=960,H=540, $=id=>document.getElementById(id);
const img={};['player','tiles','crystal','wisp','portal','background_dream','background_altered'].forEach(n=>{img[n]=new Image();img[n].src=`assets/images/${n}.png`});
const audio={};['jump','collect','shift','hurt','portal','click','dream_ambient'].forEach(n=>{audio[n]=new Audio(`assets/audio/${n}.wav`);audio[n].preload='auto';});
let soundOn=true, musicStarted=false, gameState='menu', levelIndex=0, phase=0, shards=0, hearts=3, camera=0, last=0, toastTimer=0, paused=false;
let keys={},touch={left:false,right:false,jump:false};
const levels=[
 {name:'WORLD 01 · DREAM FOREST',width:2200,spawn:{x:55,y:390}, platforms:[
  [0,470,420,70,0],[470,405,140,24,0],[680,350,150,24,1],[900,430,220,24,0],[1190,360,160,24,1],[1420,450,230,24,0],[1710,380,150,24,1],[1940,470,260,70,0]],
  crystals:[[250,420],[740,300],[1510,400]],enemy:[1050,397],portal:[2070,395]},
 {name:'WORLD 02 · FLOATING SKY',width:2450,spawn:{x:55,y:380},platforms:[
  [0,470,300,70,0],[350,410,130,22,1],[560,345,130,22,0],[770,290,150,22,1],[1000,390,180,22,0],[1270,330,150,22,1],[1510,420,170,22,0],[1790,340,170,22,1],[2070,450,380,70,0]],
  crystals:[[410,365],[1060,345],[1840,295]],enemy:[1570,385],portal:[2300,375]},
 {name:'WORLD 03 · SILENT TOWN',width:2600,spawn:{x:55,y:390},platforms:[
  [0,470,360,70,0],[420,400,150,22,0],[650,335,160,22,1],[900,420,170,22,0],[1150,350,170,22,1],[1400,290,170,22,0],[1660,400,170,22,1],[1900,340,180,22,0],[2180,450,420,70,0]],
  crystals:[[500,355],[1220,305],[1970,295]],enemy:[950,387],portal:[2450,375]}
];
let platforms=[],crystalList=[],enemy=null,player={x:55,y:390,vx:0,vy:0,w:27,h:38,onGround:false,face:1,frame:0,inv:0};
function play(name,loop=false){if(!soundOn)return;try{let a=audio[name];a.pause();a.currentTime=0;a.loop=loop;a.volume=name==='dream_ambient'?.28:.45;a.play().catch(()=>{});}catch(e){}}
function stopMusic(){audio.dream_ambient.pause();musicStarted=false;}
function showToast(t){$('toast').textContent=t;$('toast').style.opacity=1;toastTimer=1.7;}
function setScreen(name){['menu','gameScreen','pauseScreen','levelScreen','settingsScreen','creditsScreen','endScreen'].forEach(id=>$(id).classList.add('hidden'));$(name).classList.remove('hidden');}
function save(){localStorage.setItem('dreamscape_beta_save',JSON.stringify({levelIndex,shards,phase,hearts,unlocked:Math.max(levelIndex,Number(localStorage.getItem('dreamscape_unlocked')||0))}));}
function loadSave(){try{return JSON.parse(localStorage.getItem('dreamscape_beta_save')||'null')}catch(e){return null}}
function startLevel(i,keep=false){levelIndex=Math.max(0,Math.min(levels.length-1,i));let l=levels[levelIndex];phase=0;shards=keep?shards:0;hearts=keep?hearts:3;camera=0;player={x:l.spawn.x,y:l.spawn.y,vx:0,vy:0,w:27,h:38,onGround:false,face:1,frame:0,inv:0};platforms=l.platforms.map(p=>({x:p[0],y:p[1],w:p[2],h:p[3],phase:p[4]}));crystalList=l.crystals.map(c=>({x:c[0],y:c[1],got:false}));enemy={x:l.enemy[0],y:l.enemy[1],start:l.enemy[0]-65,end:l.enemy[0]+65,dir:1};$('levelName').textContent=l.name;$('shards').textContent=shards;$('hearts').textContent='♥ ♥ ♥';$('phaseLabel').textContent='DREAM';setScreen('gameScreen');gameState='playing';paused=false;save();if(!musicStarted){play('dream_ambient',true);musicStarted=true;}}
function startNew(){localStorage.removeItem('dreamscape_beta_save');localStorage.setItem('dreamscape_unlocked','0');shards=0;hearts=3;startLevel(0);}
function showLevels(){let unlocked=Number(localStorage.getItem('dreamscape_unlocked')||0);$('levelButtons').innerHTML='';levels.forEach((l,i)=>{let b=document.createElement('button');b.textContent=(i<=unlocked?'✦ ':'🔒 ')+l.name;b.disabled=i>unlocked;b.onclick=()=>{play('click');startLevel(i)};$('levelButtons').appendChild(b)});setScreen('levelScreen');}
function togglePhase(){phase=1-phase;$('phaseLabel').textContent=phase?'ALTERED':'DREAM';play('shift');showToast(phase?'โลกความฝันเปลี่ยนไป...':'กลับสู่ความทรงจำเดิม');}
function rectHit(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function update(dt){
 if(gameState!=='playing'||paused)return;
 const speed=245,grav=1250,jump=-490;
 let left=keys.ArrowLeft||keys.KeyA||touch.left,right=keys.ArrowRight||keys.KeyD||touch.right;
 player.vx=(right?1:0)-(left?1:0);player.vx*=speed;if(player.vx)player.face=Math.sign(player.vx);
 if((keys.Space||keys.ArrowUp||keys.KeyW||touch.jump)&&player.onGround){player.vy=jump;player.onGround=false;play('jump');}
 player.vy=Math.min(850,player.vy+grav*dt);
 let oldY=player.y;player.x+=player.vx*dt;player.x=Math.max(0,Math.min(levels[levelIndex].width-player.w,player.x));
 player.y+=player.vy*dt;player.onGround=false;
 for(const p of platforms){if(p.phase!==phase)continue;let r={x:p.x,y:p.y,w:p.w,h:p.h};if(rectHit(player,r)&&oldY+player.h<=p.y+12&&player.vy>=0){player.y=p.y-player.h;player.vy=0;player.onGround=true;}}
 if(player.y>H+120){hurt();}
 if(player.inv>0)player.inv-=dt;
 if(enemy){enemy.x+=enemy.dir*55*dt;if(enemy.x<enemy.start||enemy.x>enemy.end)enemy.dir*=-1;if(rectHit(player,{x:enemy.x,y:enemy.y,w:28,h:26})&&player.inv<=0)hurt();}
 for(const c of crystalList){if(!c.got&&rectHit(player,{x:c.x-8,y:c.y-10,w:24,h:32})){c.got=true;shards++;$('shards').textContent=shards;play('collect');showToast('ได้รับ Memory Shard ✧');save();}}
 const portal=levels[levelIndex].portal;
 if(rectHit(player,{x:portal[0],y:portal[1],w:45,h:65})){if(shards>=3){completeLevel();}else showToast('ยังขาด Memory Shard อีก '+(3-shards)+' ชิ้น');}
 camera=Math.max(0,Math.min(levels[levelIndex].width-W,player.x-W*.38));
 player.frame=(player.frame+dt*(Math.abs(player.vx)>0?9:2))%4;
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').style.opacity=0;}
 $('hearts').textContent='♥ '.repeat(hearts)+'♡ '.repeat(3-hearts);
}
function hurt(){hearts--;player.inv=1.4;player.vy=-250;play('hurt');if(hearts<=0){showToast('ความฝันกำลังเลือนหาย...');setTimeout(()=>{hearts=3;startLevel(levelIndex);showToast('กลับมาที่จุดเริ่มต้น');},800);}else{player.x=Math.max(20,player.x-100);player.y=300;}}
function completeLevel(){play('portal');gameState='end';let unlock=Math.max(Number(localStorage.getItem('dreamscape_unlocked')||0),levelIndex+1);localStorage.setItem('dreamscape_unlocked',String(Math.min(2,unlock)));save();$('endTitle').textContent=levelIndex===2?'ความทรงจำกลับคืน':'ด่านสำเร็จ!';$('endText').textContent=levelIndex===2?'คุณได้รวบรวมเศษความทรงจำของโลกนี้แล้ว ขอบคุณที่ร่วมทดสอบ DREAMSCAPE CBT':'คุณรวบรวม Memory Shard ครบทั้ง 3 ชิ้นแล้ว ประตูสู่ความทรงจำถัดไปเปิดออก';$('nextLevel').style.display=levelIndex<2?'block':'none';setScreen('endScreen');}
function draw(){
 ctx.clearRect(0,0,W,H);let bg=img[phase?'background_altered':'background_dream'];if(bg.complete){ctx.drawImage(bg,0,0,W,H);}
 // parallax stars
 ctx.save();ctx.translate(-camera*.22,0);for(let i=0;i<60;i++){let x=(i*173)%2600,y=(i*71)%250;ctx.fillStyle=i%3?'#b8d9f0':'#f4dcae';ctx.fillRect(x,y,2,2);}ctx.restore();
 ctx.save();ctx.translate(-camera,0);
 // platforms
 for(const p of platforms){if(p.phase!==phase)continue;let tile=phase?1:0;for(let x=p.x;x<p.x+p.w;x+=16){ctx.drawImage(img.tiles,tile*16,0,16,16,x,p.y,16,16);ctx.drawImage(img.tiles,tile*16,16,16,16,x,p.y+16,16,Math.max(0,p.h-16));}}
 // crystals
 for(const c of crystalList)if(!c.got&&img.crystal.complete){ctx.drawImage(img.crystal,c.x,c.y+Math.sin(Date.now()/220+c.x)*4,24,32);}
 // enemy
 if(enemy&&img.wisp.complete)ctx.drawImage(img.wisp,enemy.x,enemy.y+Math.sin(Date.now()/180)*3,32,28);
 // portal
 let po=levels[levelIndex].portal;if(img.portal.complete){ctx.globalAlpha=.85+Math.sin(Date.now()/250)*.12;ctx.drawImage(img.portal,po[0],po[1],48,68);ctx.globalAlpha=1;}
 // player sprite
 if(img.player.complete){let f=Math.floor(player.frame)%4;if(player.inv>0&&Math.floor(Date.now()/90)%2===0)ctx.globalAlpha=.35;ctx.save();if(player.face<0){ctx.translate(player.x+player.w,player.y);ctx.scale(-1,1);ctx.drawImage(img.player,f*32,0,32,40,0,0,player.w,player.h);}else ctx.drawImage(img.player,f*32,0,32,40,player.x,player.y,player.w,player.h);ctx.restore();ctx.globalAlpha=1;}
 ctx.restore();
 // atmospheric overlay
 let grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,'rgba(13,20,50,.05)');grad.addColorStop(1,'rgba(8,10,28,.35)');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
}
function loop(t){let dt=Math.min(.033,(t-last)/1000||0);last=t;update(dt);draw();requestAnimationFrame(loop);}
function actionKey(e,down){keys[e.code]=down;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(down&&!e.repeat){if(e.code==='KeyE')togglePhase();if(e.code==='Escape'&&gameState==='playing'){paused=!paused;$('pauseScreen').classList.toggle('hidden',!paused);}}}
document.addEventListener('keydown',e=>actionKey(e,true));document.addEventListener('keyup',e=>actionKey(e,false));
document.querySelectorAll('[data-control]').forEach(b=>{let c=b.dataset.control;const set=v=>{if(c==='left')touch.left=v;if(c==='right')touch.right=v;if(c==='jump')touch.jump=v;if(c==='shift'&&v)togglePhase();};b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);set(true)});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,()=>set(false)));});
$('newGame').onclick=()=>{play('click');startNew()};
$('continueGame').onclick=()=>{play('click');let s=loadSave();if(s){shards=s.shards||0;hearts=s.hearts||3;startLevel(s.levelIndex||0,true)}else startNew()};
$('levelSelect').onclick=()=>{play('click');showLevels()};
$('settingsBtn').onclick=()=>{play('click');setScreen('settingsScreen')};
$('creditsBtn').onclick=()=>setScreen('creditsScreen');
$('levelBack').onclick=$('settingsBack').onclick=$('creditsBack').onclick=()=>setScreen('menu');
$('pauseBtn').onclick=()=>{paused=true;setScreen('pauseScreen')};
$('resumeBtn').onclick=()=>{paused=false;setScreen('gameScreen')};
$('pauseMenu').onclick=$('backMenu').onclick=$('endMenu').onclick=()=>{paused=false;gameState='menu';stopMusic();setScreen('menu')};
$('settingsBack').onclick=()=>setScreen('menu');
$('soundToggle').onchange=e=>{soundOn=e.target.checked;if(!soundOn)stopMusic();else if(gameState==='playing'){play('dream_ambient',true);musicStarted=true;}};
$('nextLevel').onclick=()=>{if(levelIndex<2)startLevel(levelIndex+1)};
$('difficulty').onchange=e=>{if(e.target.value==='relaxed')showToast('โหมดผ่อนคลาย: คุณสามารถสำรวจได้สบายขึ้น')};
window.addEventListener('blur',()=>{if(gameState==='playing'){paused=true;$('pauseScreen').classList.remove('hidden')}});
requestAnimationFrame(loop);
})();
