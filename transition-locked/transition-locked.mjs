/**
 * Paw Panic locked transition renderer.
 * All coordinates in approved artwork pixels, not viewport CSS pixels.
 * Integration: import, await preloadLockedTransition(), mount, setState().
 * The game owns timing, scores, networking and audio; this module owns only presentation.
 */
const W=1672,H=941;
const DIGIT=[1296,635,72,78], TIMER=[1027,635,344,79], SCORE=[500,756,981,112];
const SLOTS=[510,754,997,1240]; // original chip left x coordinates
const ROLES=['kiko','capy','pingu','momo','ducky','shark'];
export const LAYOUT=Object.freeze({width:W,height:H,digit:DIGIT,fullCountdown:TIMER,scorePatch:SCORE,cardLeft:SLOTS,cardWidth:230,cardTop:780,cardHeight:69,avatarSize:83,music:[1591,855,49,49]});
const loadImage=(url,priority='low')=>new Promise((resolve,reject)=>{
  const image=new Image();
  image.fetchPriority=priority;
  image.onload=()=>image.decode().then(()=>resolve(image),reject);
  image.onerror=()=>reject(new Error('Cannot load '+url));
  image.src=url;
});
const path=(base,file)=>new URL(file,base.endsWith('/')?base:base+'/').href;
const sharedAssets=new Map();
function commonAssets(base) {
  if(sharedAssets.has(base))return sharedAssets.get(base);
  const common={avatars:{},music:{},bounds:{}};
  sharedAssets.set(base,common);
  for(const role of ROLES)loadImage(path(base,'avatar_'+role+'.webp')).then(i=>common.avatars[role]=i).catch(()=>{});
  for(const state of ['on','off'])loadImage(path(base,'music_'+state+'.webp')).then(i=>common.music[state]=i).catch(()=>{});
  fetch(path(base,'alpha-bounds.json')).then(r=>r.ok?r.json():{}).then(bounds=>Object.assign(common.bounds,bounds)).catch(()=>{});
  if(typeof FontFace==='function'){
    const face=new FontFace('PawLocked','url("'+path(base,'Nunito-Bold.ttf')+'")',{weight:'700'});
    face.load().then(loaded=>document.fonts.add(loaded)).catch(()=>{});
  }
  return common;
}
export async function preloadLockedTransition(assetBase=new URL('./assets/',import.meta.url).href, onlyRound=null, priority='high'){
  assetBase=new URL(assetBase,document.baseURI).href;
  const chosen=onlyRound===null?[1,2,3]:[onlyRound];
  if(chosen.some(n=>![1,2,3].includes(n)))throw Error('round must be 1, 2 or 3');
  const rounds=[];
  await Promise.all(chosen.map(async n=>{
    const [approved,patch]=await Promise.all([
      loadImage(path(assetBase,'round'+n+'-approved.webp'),priority)
        .catch(()=>loadImage(path(assetBase,'round'+n+'-approved.png'),priority)),
      loadImage(path(assetBase,'round'+n+'-patch.webp'),priority)
        .then(im=>({im,atlas:true})).catch(async()=>({im:await loadImage(path(assetBase,'round'+n+'-blank.png'),priority),atlas:false}))
    ]);
    if(approved.naturalWidth!==W || approved.naturalHeight!==H ||
        (patch.atlas ? (patch.im.naturalWidth!==(n===1?344:981)||patch.im.naturalHeight!==(n===1?79:191))
                     : (patch.im.naturalWidth!==W||patch.im.naturalHeight!==H)))throw Error('Approved image size mismatch.');
    rounds[n-1]={approved,patch};
  }));
  return {rounds,...commonAssets(assetBase)};
}
/* Only the already-approved dynamic regions are copied from the compact atlas. */
function copy(ctx,patch,[x,y,w,h]){
  if(!patch.atlas){ctx.drawImage(patch.im,x,y,w,h,x,y,w,h);return;}
  const [sx,sy]=y===SCORE[1]?[0,79]:[x-TIMER[0],y-TIMER[1]];
  ctx.drawImage(patch.im,sx,sy,w,h,x,y,w,h);
}
function fittedText(ctx,text,x,y,maxW,size,align='left',minSize=size-7){
  text=String(text); ctx.textAlign=align;ctx.textBaseline='middle';
  let s=size; const font=()=>ctx.font=`700 ${s}px PawLocked, sans-serif`;font();
  while(s>minSize&&ctx.measureText(text).width>maxW){s--;font();}
  if(ctx.measureText(text).width>maxW){const a=Array.from(text);while(a.length&&ctx.measureText(a.join('')+'…').width>maxW)a.pop();text=a.join('')+'…';}
  ctx.fillStyle='#380c69';ctx.strokeStyle='#380c69';ctx.lineWidth=.55;
  ctx.strokeText(text,x,y);ctx.fillText(text,x,y);
}
function displayDigit(ctx,text,x,y,size,scale=1){
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.font=`700 ${size}px PawLocked, sans-serif`;
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineCap='round';
  ctx.shadowColor='#ad450b';ctx.shadowBlur=2;ctx.shadowOffsetY=3;ctx.strokeStyle='#d05108';ctx.lineWidth=7;
  ctx.strokeText(text,0,0);ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle='#fff4c9';ctx.fillText(text,0,0);ctx.restore();
}
function avatar(ctx,assets,role,x,y){
  role=String(role??'').toLowerCase();const im=assets.avatars[role],b=assets.bounds['avatar_'+role];if(!im||!b)return;
  const sw=b[2]-b[0],sh=b[3]-b[1],s=83/Math.max(sw,sh),dw=sw*s,dh=sh*s;
  ctx.drawImage(im,b[0],b[1],sw,sh,x+(83-dw)/2,y+(83-dh)/2,dw,dh);
}
function drawScore(ctx,assets,player,i){
  const x=SLOTS[i];if(!player)return;
  avatar(ctx,assets,player.characterId,x+4,770);
  // 4 columns are never reflowed. Name is fitted and ellipsized; score stays right-aligned.
  const points=Number(player.roundPoints);const score=player.roundPoints==null||!Number.isFinite(points)?'—':String(Math.round(points));
  const scoreSize=score.length>3?29:34;ctx.font=`700 ${scoreSize}px PawLocked, sans-serif`;
  const scoreW=Math.min(88,Math.max(46,ctx.measureText(score).width+7));
  fittedText(ctx,player.nickname??'',x+91,812,Math.max(27,230-91-12-scoreW-8),23,'left',18);
  fittedText(ctx,score,x+217,812,scoreW,scoreSize,'right',20);
}
/** Draws an exact approved fixed art layer and regenerates only the dynamic regions. */
export function drawLockedTransition(ctx,assets,state,animationScale=1){
  const r=Number(state.round);if(![1,2,3].includes(r))throw Error('round must be 1, 2 or 3');
  const im=assets.rounds[r-1];
  ctx.clearRect(0,0,W,H);ctx.drawImage(im.approved,0,0,W,H);
  if(r>1){
    copy(ctx,im.patch,SCORE);
    (state.previousRoundPlayers??[]).slice(0,4).forEach((p,i)=>drawScore(ctx,assets,p,i));
  }
  const n=state.secondsRemaining==null?NaN:Math.ceil(Number(state.secondsRemaining));
  if(state.phase==='go'){
    copy(ctx,im.patch,TIMER);displayDigit(ctx,'GO!',1200,673,62,animationScale);
  }else if(Number.isFinite(n)&&n>=1&&n<=9){
    if(n===3){/* exact reference numeral retained; timing still updates dynamically */}
    else{
      copy(ctx,im.patch,DIGIT);
      ctx.save();ctx.beginPath();ctx.rect(...DIGIT);ctx.clip();displayDigit(ctx,String(n),1328,671,72,animationScale);ctx.restore();
    }
  }else{
    copy(ctx,im.patch,TIMER);displayDigit(ctx,'Get Ready!',1200,673,48);
  }
}
/** Host must have a definite width and height. Canvas letterboxes; never stretches. */
export function mountLockedTransition(host,assets,{onMusicToggle=()=>{},showMusicToggle=true}={}){
  const wrapper=document.createElement('div');wrapper.style.cssText='position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;background:#15102f;';
  const stage=document.createElement('div');stage.style.cssText='position:relative;flex:none;overflow:hidden;';
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  canvas.style.cssText='display:block;width:100%;height:100%;';
  stage.append(canvas);wrapper.append(stage);host.append(wrapper);
  const oldPosition=host.style.position;if(getComputedStyle(host).position==='static')host.style.position='relative';
  const button=document.createElement('button');button.type='button';button.style.cssText='position:absolute;left:95.15%;top:90.86%;width:2.94%;height:5.21%;border:0;background:none;padding:0;cursor:pointer;'; 
  const icon=document.createElement('canvas');icon.width=100;icon.height=100;icon.style.cssText='display:block;width:100%;height:100%;';
  button.append(icon);if(showMusicToggle)stage.append(button);button.addEventListener('click',()=>onMusicToggle());
  const live=document.createElement('span');live.setAttribute('aria-live','polite');live.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);';stage.append(live);canvas.setAttribute('role','img');
  let state=null,frame=0,lastToken='',lastChange=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx=canvas.getContext('2d',{alpha:false});
  function fit(){const b=wrapper.getBoundingClientRect();const s=Math.min(b.width/W,b.height/H);stage.style.width=W*s+'px';stage.style.height=H*s+'px';}
  const ro=new ResizeObserver(fit);ro.observe(wrapper);fit();
  function paint(now=performance.now()){
    if(!state)return;const t=Math.min(1,(now-lastChange)/190),s=reduced?1:1+(.09*Math.sin(Math.PI*t));
    drawLockedTransition(ctx,assets,state,s);
    if(t<1&&!reduced)frame=requestAnimationFrame(paint);
  }
  function setState(next){
    state={...next};const tok=state.round+'|'+state.phase+'|'+(state.secondsRemaining==null?'':Math.ceil(state.secondsRemaining));
    if(tok!==lastToken){lastToken=tok;lastChange=performance.now();live.textContent=state.phase==='go'?'Go!':Number.isFinite(state.secondsRemaining)?'Starts in '+Math.ceil(state.secondsRemaining):'Get ready!';}
    canvas.setAttribute('aria-label',['Ice Panic: be the last one standing. Dash to push rivals. Avoid cracking ice.','Color Dance: stand on the target color.','Bomb Pass: tag to pass the bomb. Four bombs, 10 seconds each.'][state.round-1]+(state.round>1?' Previous round: '+(state.previousRoundPlayers??[]).map(p=>p.nickname+' '+(p.roundPoints??'—')).join(', '):''));
    const m=state.musicMuted?'off':'on',im=assets.music[m],b=assets.bounds['music_'+m];
    const c=icon.getContext('2d');c.clearRect(0,0,100,100);if(im&&b)c.drawImage(im,b[0],b[1],b[2]-b[0],b[3]-b[1],0,0,100,100);else{c.fillStyle='#fff';c.font='bold 65px sans-serif';c.fillText('♪',25,74);}
    button.setAttribute('aria-pressed',String(!!state.musicMuted));button.title=button.getAttribute('aria-pressed')==='true'?'Unmute music':'Mute music';button.setAttribute('aria-label',button.title);
    cancelAnimationFrame(frame);paint();
  }
  return {setState,destroy(){cancelAnimationFrame(frame);ro.disconnect();wrapper.remove();host.style.position=oldPosition;}};
}
