(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
ctx.imageSmoothingEnabled = false;

const imageNames = ['player','tiles','crystal','wisp','portal','background_dream','background_altered'];
const images = {};
imageNames.forEach(name => { images[name] = new Image(); images[name].src = `assets/images/${name}.png`; });
const sounds = {};
['jump','collect','shift','hurt','portal','click','dream_ambient'].forEach(name => {
  const audio = new Audio(`./assets/audio/${name}.wav`);
  audio.preload = 'auto';
  audio.volume = name === 'dream_ambient' ? 0.25 : 0.45;
  sounds[name] = audio;
});

// Mobile browsers may block audio until the player interacts with the page.
let audioUnlocked = false;
function unlockAudio() {
  // The first real tap/key gesture allows the following playSound() calls.
  audioUnlocked = true;
}
document.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
document.addEventListener('keydown', unlockAudio, { once: true, capture: true });

const levels = [
 {name:'WORLD 01 · DREAM FOREST',width:2200,spawn:{x:55,y:390},
  platforms:[[0,470,440,70,0],[485,405,190,24,0],[700,350,190,24,1],[915,430,230,24,0],[1170,360,190,24,1],[1400,450,250,24,0],[1680,380,190,24,1],[1900,470,300,70,0]],
  crystals:[[250,420],[760,300],[1510,400]],enemy:[1050,397],portal:[2070,395]},
 {name:'WORLD 02 · FLOATING SKY',width:2450,spawn:{x:55,y:380},
  platforms:[[0,470,360,70,0],[390,410,190,22,1],[600,345,190,22,0],[810,290,200,22,1],[1030,390,210,22,0],[1260,330,190,22,1],[1480,420,210,22,0],[1720,340,200,22,1],[1950,450,500,70,0]],
  crystals:[[450,365],[1090,345],[1800,295]],enemy:[1570,385],portal:[2300,375]},
 {name:'WORLD 03 · SILENT TOWN',width:2600,spawn:{x:55,y:390},
  platforms:[[0,470,410,70,0],[435,400,190,22,0],[650,335,200,22,1],[875,420,210,22,0],[1110,350,200,22,1],[1340,290,200,22,0],[1570,400,200,22,1],[1800,340,210,22,0],[2040,450,560,70,0]],
  crystals:[[500,355],[1220,305],[1970,295]],enemy:[950,387],portal:[2450,375]}
];

let gameState = 'menu', levelIndex = 0, phase = 0, shards = 0, hearts = 3;
let platforms = [], crystals = [], enemy = null, camera = 0, lastTime = 0;
let soundOn = true, musicStarted = false, paused = false, toastTime = 0;
let attackCooldown = 0, attackEffect = 0, difficulty = 'normal';
const keys = Object.create(null);
const touch = {left:false,right:false,jump:false};
let player = makePlayer(55,390);

function makePlayer(x,y) {
  return {x,y,w:27,h:38,vx:0,vy:0,face:1,onGround:false,frame:0,invincible:0};
}
function playSound(name, loop=false) {
  if (!soundOn || !sounds[name]) return;
  try {
    const audio = sounds[name];
    audio.pause();
    try { audio.currentTime = 0; } catch (_) {}
    audio.loop = loop;
    audio.muted = false;
    audio.volume = name === 'dream_ambient' ? 0.25 : 0.45;
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        // Allow the next user interaction to retry the background music.
        if (name === 'dream_ambient') musicStarted = false;
      });
    }
  } catch (_) {
    if (name === 'dream_ambient') musicStarted = false;
  }
}
function stopMusic() {
  if (sounds.dream_ambient) {
    sounds.dream_ambient.pause();
    try { sounds.dream_ambient.currentTime = 0; } catch (_) {}
  }
  musicStarted = false;
}

document.addEventListener('pointerdown', () => {
  if (soundOn && gameState === 'playing' && !musicStarted) {
    playSound('dream_ambient', true);
    musicStarted = true;
  }
});
document.addEventListener('keydown', () => {
  if (soundOn && gameState === 'playing' && !musicStarted) {
    playSound('dream_ambient', true);
    musicStarted = true;
  }
});

function showToast(message) {
  $('toast').textContent = message;
  $('toast').style.opacity = '1';
  toastTime = 1.6;
}
function showScreen(name) {
  ['menu','gameScreen','pauseScreen','levelScreen','settingsScreen','creditsScreen','endScreen','gameOverScreen']
    .forEach(id => $(id).classList.add('hidden'));
  $(name).classList.remove('hidden');
}
function saveGame() {
  localStorage.setItem('dreamscape_beta_save', JSON.stringify({levelIndex,shards,hearts}));
}
function readSave() {
  try { return JSON.parse(localStorage.getItem('dreamscape_beta_save') || 'null'); }
  catch (_) { return null; }
}
function unlockLevel(index) {
  const old = Number(localStorage.getItem('dreamscape_unlocked') || 0);
  localStorage.setItem('dreamscape_unlocked', String(Math.min(2,Math.max(old,index))));
}
function makePlatforms(list) {
  // Wider ledges and shorter gaps make platforming more forgiving.
  const copy = list.map(p => p.slice());
  for (let i=1; i<copy.length-1; i++) {
    copy[i][2] = Math.max(copy[i][2],185);
    const previous = copy[i-1], current = copy[i];
    current[0] = Math.min(current[0], previous[0] + previous[2] + 82);
  }
  return copy.map(p => ({x:p[0],y:p[1],w:p[2],h:p[3],phase:p[4]}));
}
function startLevel(index, keepProgress=false) {
  levelIndex = Math.max(0,Math.min(levels.length-1,index));
  const level = levels[levelIndex];
  phase = 0;
  if (!keepProgress) { shards = 0; hearts = 3; }
  player = makePlayer(level.spawn.x,level.spawn.y);
  platforms = makePlatforms(level.platforms);
  crystals = level.crystals.map(([x,y]) => ({x,y,got:false}));
  enemy = {x:level.enemy[0],y:level.enemy[1],left:level.enemy[0]-65,right:level.enemy[0]+65,dir:1,hp:3,alive:true};
  camera = 0; attackCooldown = 0; attackEffect = 0; paused = false;
  $('levelName').textContent = level.name;
  $('shards').textContent = shards;
  $('phaseLabel').textContent = 'DREAM';
  updateHearts();
  gameState = 'playing';
  showScreen('gameScreen');
  saveGame();
  if (!musicStarted) { playSound('dream_ambient',true); musicStarted = true; }
}
function updateHearts() {
  $('hearts').textContent = '♥ '.repeat(hearts) + '♡ '.repeat(3-hearts);
}
function startNewGame() {
  localStorage.removeItem('dreamscape_beta_save');
  localStorage.setItem('dreamscape_unlocked','0');
  startLevel(0,false);
}
function showLevelSelect() {
  const unlocked = Number(localStorage.getItem('dreamscape_unlocked') || 0);
  const holder = $('levelButtons');
  holder.innerHTML = '';
  levels.forEach((level,index) => {
    const button = document.createElement('button');
    button.textContent = (index <= unlocked ? '✦ ' : '🔒 ') + level.name;
    button.disabled = index > unlocked;
    button.addEventListener('click',()=>{playSound('click');startLevel(index,false);});
    holder.appendChild(button);
  });
  showScreen('levelScreen');
}
function togglePhase() {
  if (gameState !== 'playing' || paused) return;
  phase = 1-phase;
  $('phaseLabel').textContent = phase ? 'ALTERED' : 'DREAM';
  playSound('shift');
  showToast(phase ? 'โลกความฝันเปลี่ยนไป...' : 'กลับสู่ความทรงจำเดิม');
}
function hitTest(a,b) {
  return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
}
function attack() {
  if (gameState !== 'playing' || paused || attackCooldown > 0) return;
  attackCooldown = .42;
  attackEffect = .2;
  playSound('shift');
  if (!enemy || !enemy.alive) return;
  const dx = enemy.x+14-(player.x+player.w/2);
  const dy = enemy.y+13-(player.y+player.h/2);
  if (Math.abs(dx) < 108 && Math.abs(dy) < 76 && (Math.sign(dx) === player.face || Math.abs(dx)<30)) {
    enemy.hp--;
    if (enemy.hp <= 0) {
      enemy.alive = false;
      showToast('Wisp สลายไปแล้ว!');
    } else {
      showToast('โดน Wisp แล้ว! เหลือพลัง ' + enemy.hp);
    }
  } else {
    showToast('ปล่อยพลังความฝัน!');
  }
}
function hurt() {
  if (gameState !== 'playing' || player.invincible > 0) return;
  hearts = Math.max(0,hearts-1);
  player.invincible = 1.35;
  player.vy = -240;
  updateHearts();
  playSound('hurt');
  if (hearts <= 0) {
    gameState = 'gameover';
    paused = true;
    saveGame();
    stopMusic();
    showScreen('gameOverScreen');
    return;
  }
  player.x = Math.max(20,player.x-90);
  player.y = 300;
  saveGame();
}
function completeLevel() {
  gameState = 'end';
  playSound('portal');
  unlockLevel(levelIndex+1);
  $('endTitle').textContent = levelIndex === 2 ? 'ความทรงจำกลับคืน' : 'ด่านสำเร็จ!';
  $('endText').textContent = levelIndex === 2
    ? 'คุณได้รวบรวมเศษความทรงจำของโลกนี้แล้ว ขอบคุณที่ร่วมทดสอบ DREAMSCAPE Beta 1.1'
    : 'คุณรวบรวม Memory Shard ครบทั้ง 3 ชิ้นแล้ว ประตูสู่ความทรงจำถัดไปเปิดออก';
  $('nextLevel').style.display = levelIndex < 2 ? 'block' : 'none';
  showScreen('endScreen');
  saveGame();
}
function update(dt) {
  if (gameState !== 'playing' || paused) return;
  attackCooldown = Math.max(0,attackCooldown-dt);
  attackEffect = Math.max(0,attackEffect-dt);
  const speed = difficulty === 'relaxed' ? 225 : 245;
  const gravity = 1250, jumpPower = difficulty === 'relaxed' ? -515 : -490;
  const left = keys.ArrowLeft || keys.KeyA || touch.left;
  const right = keys.ArrowRight || keys.KeyD || touch.right;
  player.vx = ((right?1:0)-(left?1:0))*speed;
  if (player.vx) player.face = Math.sign(player.vx);
  if ((keys.Space || keys.ArrowUp || keys.KeyW || touch.jump) && player.onGround) {
    player.vy = jumpPower; player.onGround = false; playSound('jump');
  }
  player.vy = Math.min(850,player.vy+gravity*dt);
  const oldY = player.y;
  player.x = Math.max(0,Math.min(levels[levelIndex].width-player.w,player.x+player.vx*dt));
  player.y += player.vy*dt;
  player.onGround = false;
  for (const p of platforms) {
    if (p.phase !== phase) continue;
    if (hitTest(player,{x:p.x,y:p.y,w:p.w,h:p.h}) && oldY+player.h <= p.y+14 && player.vy >= 0) {
      player.y = p.y-player.h; player.vy = 0; player.onGround = true;
    }
  }
  if (player.y > H+120) { hurt(); }
  if (player.invincible > 0) player.invincible = Math.max(0,player.invincible-dt);

  if (enemy && enemy.alive) {
    enemy.x += enemy.dir*55*dt;
    if (enemy.x < enemy.left || enemy.x > enemy.right) enemy.dir *= -1;
    if (hitTest(player,{x:enemy.x,y:enemy.y,w:28,h:26}) && player.invincible <= 0) hurt();
  }
  for (const crystal of crystals) {
    if (!crystal.got && hitTest(player,{x:crystal.x-8,y:crystal.y-10,w:24,h:32})) {
      crystal.got = true; shards++;
      $('shards').textContent = shards;
      playSound('collect'); showToast('ได้รับ Memory Shard ✧'); saveGame();
    }
  }
  const portal = levels[levelIndex].portal;
  if (hitTest(player,{x:portal[0],y:portal[1],w:45,h:65})) {
    if (shards >= 3) completeLevel();
    else if (toastTime <= 0) showToast('ยังขาด Memory Shard อีก '+(3-shards)+' ชิ้น');
  }
  camera = Math.max(0,Math.min(levels[levelIndex].width-W,player.x-W*.38));
  player.frame = (player.frame + dt*(Math.abs(player.vx)>0?9:2)) % 4;
  if (toastTime > 0) {
    toastTime -= dt;
    if (toastTime <= 0) $('toast').style.opacity = '0';
  }
}
function drawFallbackPlatform(p) {
  ctx.fillStyle = p.phase ? '#756bb5' : '#477e88';
  ctx.fillRect(p.x,p.y,p.w,p.h);
  ctx.fillStyle = '#b3e1dc';
  ctx.fillRect(p.x,p.y,p.w,5);
}
function draw() {
  ctx.clearRect(0,0,W,H);
  const bg = images[phase?'background_altered':'background_dream'];
  if (bg.complete && bg.naturalWidth) ctx.drawImage(bg,0,0,W,H);
  else {ctx.fillStyle = phase?'#272044':'#172747';ctx.fillRect(0,0,W,H);}
  ctx.save();
  ctx.translate(-camera*.22,0);
  for (let i=0;i<60;i++) {
    ctx.fillStyle = i%3 ? '#b8d9f0' : '#f4dcae';
    ctx.fillRect((i*173)%2600,(i*71)%250,2,2);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(-camera,0);
  for (const p of platforms) {
    if (p.phase !== phase) continue;
    if (images.tiles.complete && images.tiles.naturalWidth) {
      const tile = phase ? 1 : 0;
      for (let x=p.x;x<p.x+p.w;x+=16) {
        ctx.drawImage(images.tiles,tile*16,0,16,16,x,p.y,16,16);
        if (p.h>16) ctx.drawImage(images.tiles,tile*16,16,16,16,x,p.y+16,16,p.h-16);
      }
    } else drawFallbackPlatform(p);
  }
  for (const c of crystals) {
    if (c.got) continue;
    if (images.crystal.complete && images.crystal.naturalWidth) {
      ctx.drawImage(images.crystal,c.x,c.y+Math.sin(Date.now()/220+c.x)*4,24,32);
    } else {
      ctx.fillStyle='#8ff5ff';ctx.beginPath();ctx.moveTo(c.x+12,c.y);ctx.lineTo(c.x+24,c.y+15);ctx.lineTo(c.x+12,c.y+30);ctx.lineTo(c.x,c.y+15);ctx.fill();
    }
  }
  if (enemy && enemy.alive) {
    if (images.wisp.complete && images.wisp.naturalWidth) ctx.drawImage(images.wisp,enemy.x,enemy.y+Math.sin(Date.now()/180)*3,32,28);
    else {ctx.fillStyle='#e99cff';ctx.beginPath();ctx.arc(enemy.x+14,enemy.y+13,13,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle='#17152d';ctx.fillRect(enemy.x-2,enemy.y-9,34,5);
    ctx.fillStyle='#ff9cbf';ctx.fillRect(enemy.x-2,enemy.y-9,34*(enemy.hp/3),5);
  }
  const portal = levels[levelIndex].portal;
  if (images.portal.complete && images.portal.naturalWidth) ctx.drawImage(images.portal,portal[0],portal[1],48,68);
  else {ctx.strokeStyle='#8de9ff';ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(portal[0]+23,portal[1]+34,18,32,0,0,Math.PI*2);ctx.stroke();}
  if (attackEffect > 0) {
    const cx = player.x + (player.face>0?player.w+25:-25), cy=player.y+player.h/2;
    ctx.fillStyle='rgba(142,235,255,.35)';ctx.strokeStyle='#baf7ff';ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(cx,cy,35+(0.2-attackEffect)*100,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  if (images.player.complete && images.player.naturalWidth) {
    const frame = Math.floor(player.frame)%4;
    if (player.invincible>0 && Math.floor(Date.now()/90)%2===0) ctx.globalAlpha=.35;
    ctx.save();
    if (player.face<0) {
      ctx.translate(player.x+player.w,player.y);ctx.scale(-1,1);
      ctx.drawImage(images.player,frame*32,0,32,40,0,0,player.w,player.h);
    } else {
      ctx.drawImage(images.player,frame*32,0,32,40,player.x,player.y,player.w,player.h);
    }
    ctx.restore();ctx.globalAlpha=1;
  } else {
    ctx.fillStyle='#e8f2ff';ctx.fillRect(player.x,player.y,player.w,player.h);
  }
  ctx.restore();
  const shade = ctx.createLinearGradient(0,0,0,H);
  shade.addColorStop(0,'rgba(13,20,50,.04)');shade.addColorStop(1,'rgba(8,10,28,.32)');
  ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
}
function loop(time) {
  const dt = Math.min(.033,(time-lastTime)/1000 || 0);
  lastTime = time;
  update(dt);draw();
  requestAnimationFrame(loop);
}
function handleKey(event,down) {
  keys[event.code] = down;
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)) event.preventDefault();
  if (!down || event.repeat) return;
  if (event.code==='KeyE') togglePhase();
  if (event.code==='KeyJ' || event.code==='KeyF') attack();
  if (event.code==='Escape' && gameState==='playing') {
    paused = true;gameState='paused';showScreen('pauseScreen');
  }
}
document.addEventListener('keydown',e=>handleKey(e,true));
document.addEventListener('keyup',e=>handleKey(e,false));

document.querySelectorAll('[data-control]').forEach(button => {
  const control = button.dataset.control;
  const set = value => {
    if (control==='left' || control==='right' || control==='jump') touch[control]=value;
    if (value && control==='shift') togglePhase();
    if (value && control==='attack') attack();
  };
  button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);set(true);});
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>button.addEventListener(type,()=>set(false)));
});

$('newGame').onclick=()=>{playSound('click');startNewGame();};
$('continueGame').onclick=()=>{
  playSound('click');const save=readSave();
  if (save) {shards=save.shards||0;hearts=save.hearts||3;startLevel(save.levelIndex||0,true);}
  else startNewGame();
};
$('levelSelect').onclick=()=>{playSound('click');showLevelSelect();};
$('settingsBtn').onclick=()=>{playSound('click');showScreen('settingsScreen');};
$('creditsBtn').onclick=()=>showScreen('creditsScreen');
$('levelBack').onclick=$('settingsBack').onclick=$('creditsBack').onclick=()=>showScreen('menu');
$('pauseBtn').onclick=()=>{if(gameState==='playing'){paused=true;gameState='paused';showScreen('pauseScreen');}};
$('resumeBtn').onclick=()=>{paused=false;gameState='playing';showScreen('gameScreen');};
function returnToMenu(){paused=false;gameState='menu';stopMusic();showScreen('menu');}
$('pauseMenu').onclick=$('backMenu').onclick=$('endMenu').onclick=$('gameOverMenu').onclick=returnToMenu;
$('restartLevel').onclick=()=>{playSound('click');startLevel(levelIndex,false);};
$('nextLevel').onclick=()=>{if(levelIndex<2)startLevel(levelIndex+1,false);};
$('soundToggle').onchange=event=>{
  soundOn=event.target.checked;
  if (!soundOn) stopMusic();
  else if (gameState==='playing') {playSound('dream_ambient',true);musicStarted=true;}
};
$('difficulty').onchange=event=>{difficulty=event.target.value;showToast(difficulty==='relaxed'?'เปิดโหมดผ่อนคลาย':'กลับสู่ความยากปกติ');};
window.addEventListener('blur',()=>{
  if (gameState==='playing') {paused=true;gameState='paused';showScreen('pauseScreen');}
});
requestAnimationFrame(loop);
})();
