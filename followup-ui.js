const followupArt = {
  "results/background": [
    "assets/ui/followup/results/background.webp?v=5",
    1672,
    941,
    [
      0.0,
      0.0,
      1672.0,
      941.0
    ]
  ],
  "results/match_complete_title": [
    "assets/ui/followup/results/match_complete_title.webp?v=5",
    720,
    240,
    [
      8.95,
      24.86,
      711.71,
      205.52
    ]
  ],
  "results/standings_panel": [
    "assets/ui/followup/results/standings_panel.webp?v=5",
    640,
    457,
    [
      61.67,
      18.54,
      577.47,
      436.74
    ]
  ],
  "results/winner_podium": [
    "assets/ui/followup/results/winner_podium.webp?v=5",
    720,
    240,
    [
      14.25,
      6.96,
      705.75,
      226.41
    ]
  ],
  "room/player_card": [
    "assets/ui/followup/room/player_card.webp?v=5",
    427,
    640,
    [
      36.7,
      39.58,
      388.22,
      608.75
    ]
  ],
  "shared/button_gold": [
    "assets/ui/followup/shared/button_gold.webp?v=5",
    512,
    171,
    [
      17.44,
      28.11,
      493.61,
      146.44
    ]
  ],
  "shared/button_purple": [
    "assets/ui/followup/shared/button_purple.webp?v=5",
    512,
    171,
    [
      23.34,
      25.51,
      488.66,
      145.73
    ]
  ],
  "logo": [
    "assets/home/logo.webp?v=5",
    1024,
    683,
    [
      74.67,
      107.39,
      965.33,
      572.28
    ]
  ],
  "home-podium": [
    "assets/home/podium.webp?v=5",
    1024,
    512,
    [
      94.67,
      96.4,
      928.76,
      426.57
    ]
  ],
  "kiko": [
    "assets/home/kiko.webp?v=5",
    1024,
    936,
    [
      160.78,
      79.63,
      885.85,
      839.98
    ]
  ],
  "capy": [
    "assets/home/capy.webp?v=5",
    1024,
    936,
    [
      218.54,
      90.56,
      754.73,
      820.46
    ]
  ],
  "pingu": [
    "assets/home/pingu.webp?v=5",
    936,
    1024,
    [
      157.69,
      92.88,
      779.09,
      920.98
    ]
  ],
  "momo": [
    "assets/home/momo.webp?v=5",
    1024,
    1011,
    [
      207.72,
      86.01,
      829.26,
      907.95
    ]
  ],
  "ducky": [
    "assets/home/ducky.webp?v=5",
    1024,
    1010,
    [
      145.13,
      76.2,
      878.87,
      915.97
    ]
  ],
  "shark": [
    "assets/home/shark.webp?v=5",
    1024,
    917,
    [
      187.66,
      89.61,
      850.24,
      816.57
    ]
  ],
  "back_to_lobby": [
    "assets/ui/playtest_v3/back_to_lobby.webp?v=5",
    480,
    160,
    [
      10.61,
      17.02,
      466.08,
      146.3
    ]
  ],
  "music_on": [
    "assets/ui/playtest_v3/music_on.webp?v=5",
    256,
    253,
    [
      18.24,
      20.1,
      232.29,
      236.76
    ]
  ],
  "music_off": [
    "assets/ui/playtest_v3/music_off.webp?v=5",
    256,
    171,
    [
      47.0,
      5.18,
      206.67,
      166.83
    ]
  ],
  "bomb_status_frame": [
    "assets/ui/playtest_v3/bomb_status_frame.webp?v=5",
    480,
    160,
    [
      10.39,
      14.81,
      468.95,
      143.43
    ]
  ],
  "bomb_alert_rays": [
    "assets/ui/playtest_v3/bomb_alert_rays.webp?v=5",
    480,
    320,
    [
      40.31,
      31.88,
      427.5,
      264.06
    ]
  ],
  "run_puff": [
    "assets/ui/playtest_v3/run_puff.webp?v=5",
    480,
    240,
    [
      55.2,
      34.63,
      429.67,
      205.64
    ]
  ],
  "safe_marker": [
    "assets/ui/playtest_v3/safe_marker.webp?v=5",
    256,
    253,
    [
      9.12,
      6.29,
      243.43,
      247.92
    ]
  ]
}

function uiBox(element, x, y, width, height) {
  Object.assign(element.style, {
    left: x / 16 + '%', top: y / 9 + '%',
    width: width / 16 + '%', height: height / 9 + '%'
  })
  return element
}

function uiArt(key, x, y, width, maxHeight = Infinity, foot = null) {
  const [path, w, h, [l,t,r,b]] = followupArt[key]
  const scale = Math.min(width / (r-l), maxHeight / (b-t))
  const image = new Image()
  image.src = './' + path
  image.alt = ''
  image.className = 'followup-art'
  if (foot) {
    const [fx,fy] = footContact[key]
    x -= fx / 100 * w * scale
    y -= fy * h * scale
  } else {
    x -= l * scale
    y -= t * scale
  }
  return uiBox(image,x,y,w*scale,h*scale)
}

function uiText(text,x,y,w,h,style = '') {
  const node = document.createElement('span')
  node.className = 'followup-text ' + style
  node.textContent = text
  return uiBox(node,x,y,w,h)
}

function uiButton(button,text,x,y,w,enabled = true) {
  button.textContent = text
  button.disabled = !enabled
  button.classList.add('followup-button')
  uiBox(button,x,y,w,Math.max(72,w*.256))
}

const transition = document.querySelector('#transition-screen')
const transitionStage = transition.firstElementChild
const outcomeStage = document.querySelector('#outcome-stage')
const playAgain = document.querySelector('#play-again')
const readyButton = document.querySelector('#ready-room')
const waitingStage = document.querySelector('#waiting-stage')

const warmedResultArt = new Map()
function warmResultArt() {
  for (const path of [
    './assets/ui/followup/results/background.webp?v=5',
    './assets/ui/followup/results/match_complete_title.webp?v=5',
    './assets/ui/followup/results/standings_panel.webp?v=5',
    './assets/ui/followup/results/winner_podium.webp?v=5',
    './assets/ui/followup/shared/button_gold.webp?v=5',
    './assets/ui/followup/shared/button_purple.webp?v=5',
    './assets/hud/leader_row.webp?v=5'
  ]) {
    if (warmedResultArt.has(path)) continue
    const image = new Image()
    image.fetchPriority = 'low'
    image.addEventListener('error', () => warmedResultArt.delete(path), { once: true })
    warmedResultArt.set(path, image)
    image.src = path
  }
}

function artFallback(image, fallback) {
  const paint = () => { fallback.hidden = image.complete && image.naturalWidth > 0 }
  image.addEventListener('load', paint, { once: true })
  image.addEventListener('error', paint, { once: true })
  paint()
  return [fallback, image]
}

function resultShape(className, x, y, w, h) {
  const shape = document.createElement('div')
  shape.className = className
  shape.setAttribute('aria-hidden', 'true')
  return uiBox(shape, x, y, w, h)
}

function paintFinal(tournament, players, slot) {
  const signature = JSON.stringify([tournament.totals,tournament.hostSlot,slot,players.map(p=>[p.slot,p.avatar,p.name])])
  if (outcomeStage.dataset.score === signature) return
  outcomeStage.dataset.score = signature
  const ordered = [...players].sort((a,b)=>tournament.totals[b.slot-1]-tournament.totals[a.slot-1])
  const rank = player => ordered.findIndex(other=>tournament.totals[other.slot-1]===tournament.totals[player.slot-1])+1
  const leader = tournament.totals[ordered[0].slot-1]>tournament.totals[ordered[1].slot-1]
  const ordinal = ['1st','2nd','3rd','4th']
  const ownRank = rank(ordered.find(player=>player.slot===slot))
  const sharedRank = ordered.filter(player=>rank(player)===ownRank).length>1
  delete finalScreen.dataset.leaderArt
  const art = [
    uiArt('logo',24,24,172),
    ...artFallback(uiArt('results/match_complete_title',419,20,762,195),
      uiText('Match Complete',419,38,762,149,'result-title-fallback')),
    uiText((sharedRank ? 'You tied for ' : 'You placed ')+ordinal[ownRank-1]+'!',615,205,370,77,'followup-rank-message'),
    ...artFallback(uiArt('results/winner_podium',48,515,825),
      resultShape('result-podium-fallback',63,645,787,114)),
    ...artFallback(uiArt('results/standings_panel',910,270,650,505),
      resultShape('result-panel-fallback',910,270,650,505))
  ]
  const podium = followupArt['results/winner_podium'][3]
  const podiumHeight = 825*(podium[3]-podium[1])/(podium[2]-podium[0])
  const anchors = [[.5,.117,295],[.195,.305,245],[.80,.375,234]]
  anchors.forEach(([x,y,height],index)=>{
    const tied = ordered.filter(player=>rank(player)===index+1)
    tied.forEach((player,place)=>{
      const scale = tied.length > 1 ? .69 : 1
      const center = 48+x*825 + (place-(tied.length-1)/2)*95
      const floor = 515+y*podiumHeight
      art.push(uiArt(player.avatar || 'kiko',center,floor,240*scale,height*scale,true))
      art.push(uiText((leader && index===0 ? '♛ ' : '') + (player.slot===slot?'You':player.name),
        center-99,floor-height*scale-26,198,28,'followup-placement'))
    })
  })
  art.push(uiText('Final Standings',1010,279,420,53,'followup-title'),uiText('Total Points',1348,349,150,35,'followup-small'))
  ordered.forEach((player,index)=>{
    const center = 270 + [ .307,.484,.66,.835 ][index]*505
    const highlight = player.slot === slot
    if (highlight) {
      const row = new Image()
      row.src='./assets/hud/leader_row.webp?v=5'
      row.alt=''
      row.className='followup-art full-standings-row'
      const paintLeader = () => {
        if (outcomeStage.dataset.score === signature && row.naturalWidth) finalScreen.dataset.leaderArt = ''
      }
      row.addEventListener('load',paintLeader,{once:true})
      if (row.complete) paintLeader()
      art.push(uiBox(row,920,center-98,606,202))
    }
    const avatar = new Image()
    avatar.className='followup-art'
    avatar.src='./assets/home/avatar_'+(player.avatar||'kiko')+'.webp?v=5'
    avatar.alt=''
    const badge = new Image()
    badge.src='./assets/hud/rank_badge.webp?v=5'
    badge.className='followup-art'
    badge.alt=''
    badge.style.filter=['hue-rotate(155deg) saturate(1.4) brightness(1.25)','grayscale(1)','hue-rotate(105deg)',''][rank(player)-1]
    art.push(uiBox(badge,950,center-34,64,64),uiText(String(rank(player)),951,center-20,62,40,'followup-placement'),
      uiBox(avatar,1035,center-30,62,62),
      uiText(player.name+(player.slot===slot?' (You)':''),1113,center-25,235,50,'followup-name'+(highlight?' followup-leader-name':'')),
      uiText(String(tournament.totals[player.slot-1]),1348,center-25,150,50,'followup-points'+(highlight?' followup-leader-points':'')))
  })
  outcomeStage.replaceChildren(...art,playAgain,document.querySelector('#return'))
  uiButton(playAgain,'Play Again',385,788,375,!tournament.hostSlot || tournament.hostSlot===slot)
  uiButton(document.querySelector('#return'),'Back to Lobby',800,788,375)
  playAgain.title = playAgain.disabled ? 'Waiting for the room host' : ''
}

const roundCopy = {
  ice:['Ice Panic','Keep moving as the ice breaks. Dash to push rivals. Be the last one standing.'],
  disco:['Color Dance','Run to the target color before the timer ends. One player per safe tile. Two misses eliminate you.'],
  boom:['Bomb Pass','Tag a rival to pass the bomb. Stay away from the blast. Fewer hits wins.']
}
const transitionFallback=document.querySelector('#transition-fallback')
const lateRule=document.querySelector('#late-rule')
const lockedTransition = import('./transition-locked/transition-locked.mjs?r=3').catch(()=>null)
const warmedLockedRounds=new Map()
function warmLockedRound(round,priority='high') {
  if (!round || round>3) return Promise.resolve(null)
  if (!warmedLockedRounds.has(round)) {
    const job=lockedTransition.then(async module=>module && ({
      module, assets:await module.preloadLockedTransition('./transition-locked/assets/',round,priority)
    })).catch(()=>null)
    warmedLockedRounds.set(round,job)
    job.then(bundle=>{if(!bundle&&warmedLockedRounds.get(round)===job)warmedLockedRounds.delete(round)})

  }
  return warmedLockedRounds.get(round)
}
let lockedIntro, lockedGeneration=0, pendingIntro, transitionSeenAt, lateRuleTimer
function clearLockedTransition() {
  lockedGeneration++
  pendingIntro=null
  lockedIntro?.destroy()
  lockedIntro=null
  transitionFallback.hidden=false
}
function keepRulesVisible(map) {
  if (!transitionSeenAt || performance.now()-transitionSeenAt<1800) {
    const [title,rule]=roundCopy[map]
    lateRule.textContent=title+' · '+rule
    lateRule.hidden=false
    clearTimeout(lateRuleTimer)
    lateRuleTimer=setTimeout(()=>{lateRule.hidden=true},4500)
  }
  transitionSeenAt=null
}
function resetRoundFallback() {
  transitionSeenAt=null
  lateRule.hidden=true
  clearTimeout(lateRuleTimer)
}
function paintTransition(map, tournament, players, tick) {
  transitionSeenAt??=performance.now()
  const phase=tournament.phase==='roundIntro'?'reading':tournament.phase
  const secondsRemaining=phase==='countdown'?Math.ceil((-tick-15)/30):null
  const [title,rule]=roundCopy[map]
  transitionFallback.querySelector('span').textContent='Round '+tournament.round+' / '+tournament.totalRounds
  transitionFallback.querySelector('h2').textContent=title
  transitionFallback.querySelector('p').textContent=rule
  transitionFallback.querySelector('strong').textContent=phase==='go'?'GO!':secondsRemaining ?? 'Get ready!'
  const state={
    round:tournament.round,phase,secondsRemaining,
    previousRoundPlayers:(tournament.previousResult||[]).map(result=>{
      const player=players.find(p=>p.slot===result.slot)
      return {characterId:player?.avatar,nickname:player?.name,roundPoints:result.points}
    }),
    musicMuted:!pawAudio.enabled
  }
  if (lockedIntro) { pendingIntro=state; lockedIntro.setState(state); return }
  const starting=!pendingIntro
  pendingIntro=state
  if (!starting) return
  const generation=lockedGeneration
  warmLockedRound(state.round).then(bundle=>{
    if (!bundle || generation!==lockedGeneration || transition.hidden) return
    try {
      lockedIntro=bundle.module.mountLockedTransition(transitionStage,bundle.assets,{
        onMusicToggle(){
          globalMusic.click()
          lockedIntro?.setState({...pendingIntro,musicMuted:!pawAudio.enabled})
        }
      })
      lockedIntro.setState(pendingIntro)
      transitionFallback.hidden=true
    } catch {
      lockedIntro?.destroy()
      lockedIntro=null
      transitionFallback.hidden=false
    }
  })
}
function paintWaitingCards(players) {
  waitingPlayers.replaceChildren()
  for (let index=0; index<4; index++) {
    const x = 180+index*322, y = 270
    const player = players[index]
    waitingPlayers.append(uiArt('room/player_card',x,y,278,433),uiArt('home-podium',x+51,y+190,176))
    if (player) {
      waitingPlayers.append(uiArt(player.avatar || 'kiko',x+139,y+204,176,174,true),
        uiText(player.name,x+20,y+270,238,37,'followup-room-name'),
        uiText(player.host?'Host':player.bot?'AI':'',x+20,y+306,238,34,'followup-room-status'),
        uiText(player.ready?'Ready':player.ready===false?'Not Ready':'Matched',x+36,y+352,206,48,'followup-room-status match-tag '+(player.ready===false?'pending':'matched')))
    } else {
      waitingPlayers.append(uiText('🐾',x+95,y+127,88,74,'waiting-paw'),
        uiText('Waiting…',x+22,y+282,234,64,'followup-room-name'))
    }
  }
}

function paintWaitingLayout(mode, room = null) {
  const heading = document.querySelector('#waiting-title')
  heading.textContent = mode === 'friends' ? 'Play with Friends' : mode === 'solo' ? 'Solo Challenge' : 'Quick Match'
  uiButton(cancel,'Cancel',1350,30,185)
  if (room) copyCode.querySelector('#room-code-value').textContent = room.code
  uiBox(copyCode,654,173,292,52)
  uiButton(readyButton,room?.ready?'Unready':'Ready',435,745,320,!session?.readyPending)
  uiButton(startRoom,'Start Match',625,745,350,Boolean(room?.canStart&&!session?.startPending))
  copyCode.hidden = !room
  readyButton.hidden = !room || room.host
  startRoom.hidden = !room?.host
}

readyButton.onclick = async () => {
  const current=session,room=current?.privateRoom
  if (!room || room.host || current.readyPending) return
  current.readyPending=true
  readyButton.disabled = true
  if(!room.ready){
    if(!await awaitOpeningArtwork(current) || session!==current)return
    warmFirstArena()
  }
  try {
    const response = await fetch('/friends/ready?code='+room.code+'&ready='+Number(!room.ready),
      {method:'POST',headers:{Authorization:room.token}})
    if (!response.ok) throw Error()
  } catch {
    lobbyStatus.textContent = 'Could not change your ready status.'
  } finally {
    current.readyPending=false
    if(session===current)readyButton.disabled=false
  }
}
playAgain.onclick = async () => {
  const current = session
  if (!current) return
  if (current.mode !== 'friends') {
    connect(current.mode)
    return
  }
  playAgain.disabled = true
  const response = await post('rematch',current)
  if (session !== current) return
  if (!response?.ok) {
    playAgain.title = 'Could not restart. Try again.'
    playAgain.disabled = false
  }
}
