const iceGrid = require('./ice-grid')
const http = require('node:http')
const { WebSocketServer } = require('./vendor/ws')
const { randomUUID } = require('node:crypto')
const { readFileSync, readdirSync } = require('node:fs')

const lockedFiles = new Map(['transition-locked.mjs',
  ...readdirSync(__dirname + '/transition-locked/assets').map(name=>'assets/'+name)
].map(name=>['/transition-locked/'+name,readFileSync(__dirname+'/transition-locked/'+name)]))
const lockedTypes = {mjs:'text/javascript',png:'image/png',webp:'image/webp',json:'application/json',ttf:'font/ttf',txt:'text/plain'}

const page = readFileSync(__dirname + '/index.html')
const sprites = new Map(['up', 'down', 'left', 'right', 'ice', 'crack'].map(face =>
  ['/assets/' + face + '.png', readFileSync(__dirname + '/assets/' + face + '.png')]))
const iceAssets = ['background', 'effects/ice_shards', 'effects/snow_puff', 'effects/water_splash', 'tiles/ice_normal', 'tiles/ice_warning']
for (const name of iceAssets) {
  const path = '/assets/maps/ice/' + name + '.png'
  sprites.set(path, readFileSync(__dirname + path))
}
for (const name of ['ice_title', 'controls', 'timer_frame', 'round_frame', 'leaderboard_panel', 'leader_row', 'rank_badge']) {
  const path = '/assets/hud/' + name + '.png'
  sprites.set(path, readFileSync(__dirname + path))
}
for (const name of ["background", "tiles/tile_pink", "tiles/tile_cyan", "tiles/tile_yellow", "tiles/tile_green", "effects/safe_rim", "effects/music_spark", "hud/color_title", "hud/target_frame"]) {
  const path = '/assets/maps/color_dance/' + name + '.png'
  sprites.set(path, readFileSync(__dirname + path))
}
for (const name of ['background', 'props/bomb', 'props/crate', 'props/bumper', 'effects/pop_fx', 'hud/title']) {
  const path = '/assets/maps/bomb_pass/' + name + '.png'
  sprites.set(path, readFileSync(__dirname + path))
}
const followupFiles = ["assets/ui/followup/results/background.png", "assets/ui/followup/results/match_complete_title.png", "assets/ui/followup/results/standings_panel.png", "assets/ui/followup/results/winner_podium.png", "assets/ui/followup/room/player_card.png", "assets/ui/followup/shared/button_gold.png", "assets/ui/followup/shared/button_purple.png", "assets/ui/followup/transition/panel.png", "assets/ui/followup/transition/thumbnails/bomb_pass.jpg", "assets/ui/followup/transition/thumbnails/color_dance.jpg", "assets/ui/followup/transition/thumbnails/ice_panic.jpg"]
const followupArt = new Map(followupFiles.map(path => ['/' + path, readFileSync(__dirname + '/' + path)]))
const musicFiles = new Map(['home','ice','disco','boom'].map(name => {
  const path = '/assets/music/' + name + '.mp3'
  return [path, readFileSync(__dirname + path)]
}))
const colorFloor = readFileSync(__dirname + '/assets/maps/color_dance/floor-atlas.webp')
const gameAudioScript = readFileSync(__dirname + '/game-audio.js')
const followupScript = readFileSync(__dirname + '/followup-ui.js')
for (const name of ['next_round','bomb_alert_rays','run_puff','round_points_chip','music_on','music_off','back_to_lobby','bomb_status_frame','safe_marker']) {
  const path = '/assets/ui/playtest_v3/' + name + '.png'
  sprites.set(path, readFileSync(__dirname + path))
}
const v3 = { intro:240, countdown:105, go:15, iceGrace:120, firstCrack:270,
  discoFirst:240, discoNext:180, feedback:21, bombDuration:300, bombs:4, transfer:24, returnLock:54 }
const backdrops = new Map(['disco', 'boom'].map(map => {
  const file = '/assets/' + map + '-stage.jpg'
  return [file, readFileSync(__dirname + file)]
}))
const avatars = ['kiko', 'capy', 'pingu', 'momo', 'ducky', 'shark']
const homeFiles = [...avatars, ...avatars.map(avatar => 'avatar_' + avatar), 'background', 'logo',
  'quick_match', 'friends', 'solo', 'settings', 'how_to_play', 'selected_frame',
  'arrow_left', 'arrow_right', 'podium', 'top_button_bg', 'icon_book', 'icon_settings']
for (const name of homeFiles) {
  const file = '/assets/home/' + name + '.png'
  sprites.set(file, readFileSync(__dirname + file))
}
const cleanedHomeFiles = ['kiko', 'capy', 'pingu', 'momo', 'ducky', 'shark', 'podium', 'settings',
  'selected_frame', 'arrow_right', ...avatars.map(avatar => 'avatar_' + avatar), 'choose_character']
for (const name of cleanedHomeFiles) {
  const file = '/assets/home/clean/' + name + '.png'
  sprites.set(file, readFileSync(__dirname + file))
}
// Retain original PNGs for clients that do not advertise WebP.
const homeWebp = new Map(Object.entries(require('./assets/home/webp-variants.json')).map(
  ([png, webp]) => ['/' + png, readFileSync(__dirname + '/' + webp)]
))
function acceptsWebp(header = '') {
  return header.split(',').some(value => {
    const [type, ...params] = value.trim().toLowerCase().split(';')
    const quality = params.map(param => param.trim()).find(param => param.startsWith('q='))
    return type.trim() === 'image/webp' && (!quality || Number(quality.slice(2)) > 0)
  })
}
const privateLobbies = new Map()
const rooms = new Map()
const queue = []
const matchWaitMs = 30000
const maxRooms = 32
const points = [100, 70, 40, 20]
const maps = ['ice', 'disco', 'boom']
const faces = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
const dashCooldown = 15
const radius = 16
const tickMs = 1000 / 30

const tileSize = 60
const columns = 8
const rows = 4
const spawnPoints = [[254, 158], [386, 158], [254, 242], [386, 242]]
const tileCount = columns * rows
const botStartTick = 75
const botDashStartTick = 150
const floor = { left: 80, top: 80, right: 560, bottom: 320 }

const bombObstacles = [
  { type: 'crate', x: 224, y: 145, radius: 18 },
  { type: 'bumper', x: 419, y: 164, radius: 24 },
  { type: 'bumper', x: 274, y: 256, radius: 24 }
]

function resolveBombObstacles(player) {
  for (const obstacle of bombObstacles) {
    const dx = player.x - obstacle.x, dy = player.y - obstacle.y
    const distance = Math.hypot(dx, dy)
    const minimum = obstacle.radius + radius
    if (distance >= minimum) continue
    const nx = distance ? dx / distance : 1
    const ny = distance ? dy / distance : 0
    player.x = obstacle.x + nx * minimum
    player.y = obstacle.y + ny * minimum
    const inward = Math.min(0, player.vx * nx + player.vy * ny)
    player.vx -= inward * nx
    player.vy -= inward * ny
  }
}

function steerAroundBombProps(player, [dx, dy, dash]) {
  const prop = bombObstacles.find(obstacle => {
    const x = obstacle.x - player.x, y = obstacle.y - player.y
    const along = x * dx + y * dy
    return along > 0 && along < obstacle.radius + radius + 24 &&
      Math.abs(x * dy - y * dx) < obstacle.radius + radius + 3
  })
  if (!prop) return [dx, dy, dash]
  const side = (prop.x - player.x) * dy - (prop.y - player.y) * dx >= 0 ? 1 : -1
  return [dx * .5 - dy * side * .866, dy * .5 + dx * side * .866, false]
}

function tileAt(x, y) {
  if (x < floor.left || x >= floor.right || y < floor.top || y >= floor.bottom) return -1
  return Math.floor((y - floor.top) / tileSize) * columns + Math.floor((x - floor.left) / tileSize)
}

function reset(room) {
  room.disco = { safe: 3, targets: [], drop: v3.discoFirst, restore: 0, round: 0, reaction: {} }
  room.disco.targets = discoTargets(room.disco)
  room.bomb = { holder: 0, ends: 0, lock: 0, blast: null, stage: 0, contacts: new Set(), prior: 0, returnUntil: 0 }
  room.winner = null
  room.result = null
  room.nextCrack = null
  room.tick = 0
  room.hit = 0
  room.impacts = []
  room.impactBySlot = new Map()
  const count = room.map === 'ice' ? iceGrid.centers.length : tileCount
  room.tiles = Array.from({ length: count }, () => ({ state: 'ice', until: 0 }))
  const unclaimed = spawnPoints.map((_, i) => i + 1)
    .filter(slot => !room.players.some(p => p.slot === slot))
  const used = new Set(room.players.map(player => player.avatar || 'kiko'))
  const openAvatars = avatars.filter(avatar => !used.has(avatar))
  const bots = unclaimed.map((slot, index) => ({ slot, bot: true,
    avatar: room.botAvatars?.[slot] || openAvatars[index] }))
  room.fighters = [...room.players, ...bots]
  if (room.botAvatars) for (const bot of bots) room.botAvatars[bot.slot] = bot.avatar
  room.fighters.sort((a, b) => a.slot - b.slot)
  room.fighters.forEach(p => {
    const [x, y] = spawnPoints[p.slot - 1]
    Object.assign(p, { x, y, vx: 0, vy: 0, dx: 0, dy: 0, alive: true,
      inputAt: 0, dashAt: 0, dashUntil: 0, dashRequested: false, face: 'down', eliminatedAt: null, iceImpact: null, regroupUntil: 0, regroupTile: -1, nextPush: 270+p.slot*12, recoverUntil: 0, lives: 2, protectedUntil: 0, hits: 0, held: 0, stunUntil: 0, danceFeedback: null })
  })
}

function staysConnected(solid, removed) {
  const remaining = new Set(solid)
  remaining.delete(removed)
  const queue = [remaining.values().next().value]
  remaining.delete(queue[0])
  for (const tile of queue) {
    for (const neighbor of iceGrid.neighbors[tile]) {
      if (remaining.delete(neighbor)) queue.push(neighbor)
    }
  }
  return remaining.size === 0
}

function updateTiles(room) {
  const firstCrack = v3.firstCrack
  for (const tile of room.tiles) {
    if (tile.state === 'crack' && room.tick >= tile.until) tile.state = 'gone'
  }
  if (room.tick < (room.nextCrack ?? firstCrack)) return
  room.nextCrack = room.tick + (room.tick < 750 ? 86 : 64)
  const solid = room.tiles.flatMap((tile, index) => tile.state === 'ice' ? [index] : [])
  if (solid.length <= 1) return
  const removable = solid.filter(index => staysConnected(solid, index))
  if (!removable.length) return
  const interior = []
  const edge = []
  for (const index of removable) {
    const neighbors = iceGrid.neighbors[index]
    const enclosed = neighbors.length === 6 && neighbors.every(neighbor => room.tiles[neighbor].state === 'ice')
    const group = enclosed ? interior : edge
    group.push(index)
  }
  const breakInside = interior.length && (!edge.length || (room.tick > firstCrack && Math.random() < 0.4))
  const candidates = breakInside ? interior : edge
  const tile = room.tiles[candidates[Math.floor(Math.random() * candidates.length)]]
  tile.state = 'crack'
  tile.until = room.tick + 45
}

function colorAt(index) {
  return (index % columns + Math.floor(index / columns)) % 4
}

function discoTargets(disco, survivors = 4) {
  const count = Math.max(1, disco.round >= 3
    ? Math.min(6 - disco.round, survivors - 1) : 6 - disco.round)
  const candidates = Array.from({length:tileCount},(_,i)=>i).filter(i=>colorAt(i)===disco.safe)
  const offset = Math.floor(Math.random() * candidates.length)
  return Array.from({length:count}, (_, index) =>
    candidates[(offset + Math.floor(index * candidates.length / count)) % candidates.length])
}

function updateDisco(room) {
  const disco = room.disco
  if (room.tick === disco.drop) {
    room.tiles.forEach((tile,index)=>{ tile.state=disco.targets.includes(index)?'ice':'gone' })
    disco.restore = room.tick + v3.feedback
  }
  if (room.tick === disco.restore) {
    room.tiles.forEach(tile=>{ tile.state='ice' })
    disco.safe = (disco.safe+1+Math.floor(Math.random()*3))%4
    disco.round++
    disco.targets = discoTargets(disco, room.fighters.filter(p=>p.alive).length)
    disco.reaction = {}
    disco.drop = room.tick + v3.discoNext
  }
}

function distanceToTileCenter(p) {
  const index = tileAt(p.x,p.y)
  if (index < 0) return Infinity
  return Math.hypot(p.x-floor.left-(index%columns+.5)*tileSize,
    p.y-floor.top-(Math.floor(index/columns)+.5)*tileSize)
}

function lockDiscoTiles(room,players) {
  const claimed = new Set()
  const byCenter = [...players].sort((a,b) => distanceToTileCenter(a) - distanceToTileCenter(b))
  for (const p of byCenter) {
    const index = tileAt(p.x,p.y)
    const safe = room.disco.targets.includes(index) && !claimed.has(index)
    if (safe) claimed.add(index)
    p.danceFeedback = { safe, until:room.tick+v3.feedback }
    if (safe) continue
    if (--p.lives === 0) { p.alive=false; continue }
    Object.assign(p,{vx:0, vy:0, protectedUntil:room.tick+30})
  }
}

function assignBomb(room,candidates) {
  const bomb=room.bomb
  const eligible=candidates.filter(p=>p.slot!==bomb.initial)
  const pool=eligible.length ? eligible : candidates
  bomb.holder=pool[Math.floor(Math.random()*pool.length)].slot
  bomb.initial=bomb.holder
  bomb.stage++
  bomb.ends=room.tick+v3.bombDuration-(bomb.stage===1 ? 1 : 0)
  bomb.lock=room.tick+v3.transfer
  bomb.prior=0
  bomb.takenAt=room.tick
}

function tryBombPass(room,a,b,distance) {
  const bomb=room.bomb
  const key=a.slot+':'+b.slot
  if (distance>radius*2+4) bomb.contacts.delete(key)
  if (distance>radius*2 || bomb.contacts.has(key)) return
  bomb.contacts.add(key)
  if (room.tick<bomb.lock || (a.slot!==bomb.holder && b.slot!==bomb.holder)) return
  const from = a.slot===bomb.holder?a:b, to=from===a?b:a
  if (to.stunUntil>room.tick || from.stunUntil>room.tick ||
      (to.slot===bomb.prior && room.tick<bomb.returnUntil)) return
  bomb.holder=to.slot
  bomb.prior=from.slot
  bomb.lock=room.tick+v3.transfer
  bomb.returnUntil=room.tick+v3.returnLock
  bomb.takenAt=room.tick
  bomb.pass={tick:room.tick,x:from.x,y:from.y}
  const length=Math.max(1,distance)
  const nx=(to.x-from.x)/length,ny=(to.y-from.y)/length
  from.vx-=nx*1.3;from.vy-=ny*1.3
  to.vx+=nx*1.3;to.vy+=ny*1.3
}

function moveToward(p, x, y, dash = false) {
  const dx = x - p.x
  const dy = y - p.y
  const length = Math.max(1, Math.hypot(dx, dy))
  return [dx / length, dy / length, dash]
}

function discoBot(p, room) {
  // Give each bot a stable preference through the color countdown.
  const targets = room.disco.targets
  const since = room.disco.round === 0 ? 0 : room.disco.restore
  const reaction = room.disco.reaction[p.slot] ??= 12 + Math.floor(Math.random()*22)
  if (room.tick-since < reaction) return [0,0,false]
  const preferred = targets[(p.slot - 1 + room.disco.round) % targets.length]
  let best = Infinity
  let direction = [0, 0, false]
  room.tiles.forEach((tile, index) => {
    if (!room.disco.targets.includes(index)) return
    const x = floor.left + (index % columns + 0.5) * tileSize
    const y = floor.top + (Math.floor(index / columns) + 0.5) * tileSize
    const distance = Math.hypot(x - p.x, y - p.y)
    const cost = distance + (index === preferred ? 0 : 115)
    if (cost >= best) return
    best = cost
    direction = distance < 9 ? [0, 0, false] : moveToward(p, x - p.vx * 6, y - p.vy * 6)
  })
  return direction
}

function boomBot(p, room, target) {
  const holder = room.fighters[room.bomb.holder - 1]
  const distance = Math.hypot(target.x - p.x, target.y - p.y)
  if (holder === p) return moveToward(p, target.x, target.y, distance > 40 && distance < 95)
  let awayX = p.x - holder.x
  let awayY = p.y - holder.y
  for (const other of room.fighters) {
    if (other === p || other === holder || !other.alive) continue
    if (Math.hypot(p.x - other.x, p.y - other.y) < 65) {
      awayX += (p.x - other.x) * 1.6
      awayY += (p.y - other.y) * 1.6
    }
  }
  const x = Math.max(floor.left + 35, Math.min(floor.right - 35, p.x + awayX))
  const y = Math.max(floor.top + 35, Math.min(floor.bottom - 35, p.y + awayY))
  if (Math.hypot(x - p.x, y - p.y) < 18) {
    return moveToward(p, p.x < 320 ? 505 : 135, p.y < 200 ? 267 : 133)
  }
  return moveToward(p, x, y)
}

function facing(p, dx, dy) {
  if (!dx && !dy) return p.face
  const [fx, fy] = faces[p.face]
  if (dx && dy && (fx * dx > 0 || fy * dy > 0) && Math.abs(dx) === Math.abs(dy)) return p.face
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

function botInput(p, room) {
  const others = room.fighters.filter(other => other.alive && other !== p)
  const target = others.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) -
    Math.hypot(b.x - p.x, b.y - p.y))[0]
  if (room.map === 'disco') return discoBot(p, room)
  if (room.map === 'boom') return steerAroundBombProps(p, boomBot(p, room, target))
  const current = iceGrid.tileAt(p.x, p.y)
  const safePath = (x, y) => {
    if (room.tiles[iceGrid.tileAt(x, y)]?.state !== 'ice') return false
    const length = Math.hypot(x - p.x, y - p.y)
    const samples = Math.ceil(length / (iceGrid.radius / 3))
    for (let step = 1; step < samples; step++) {
      const progress = step / samples
      const index = iceGrid.tileAt(p.x + (x - p.x) * progress, p.y + (y - p.y) * progress)
      if (index !== current && room.tiles[index]?.state !== 'ice') return false
    }
    return true
  }
  const regroup = iceGrid.centers[p.regroupTile]
  if (room.tick < p.regroupUntil && regroup && safePath(regroup.x, regroup.y) &&
      Math.hypot(p.x - regroup.x, p.y - regroup.y) > 9) {
    return moveToward(p, regroup.x, regroup.y)
  }
  if (p.recoverUntil > room.tick || (others.some(other => Math.hypot(other.x - p.x, other.y - p.y) < 48) &&
      Math.hypot(p.vx, p.vy) < 2.6)) {
    let best = -Infinity
    for (const index of iceGrid.neighbors[current] || []) {
      const { x, y } = iceGrid.centers[index]
      if (!safePath(x, y)) continue
      const clearance = Math.min(...others.map(other => {
        const choice = other.bot && other.regroupUntil > room.tick ? iceGrid.centers[other.regroupTile] : null
        return Math.min(Math.hypot(other.x - x, other.y - y),
          choice ? Math.hypot(choice.x - x, choice.y - y) : Infinity)
      }))
      if (clearance <= best) continue
      best = clearance
      p.regroupTile = index
    }
    if (best > -Infinity) {
      p.regroupUntil = room.tick + 25
      const { x, y } = iceGrid.centers[p.regroupTile]
      return moveToward(p, x, y)
    }
  }
  const dx = target.x - p.x
  const dy = target.y - p.y
  const distance = Math.max(1, Math.hypot(dx, dy))
  if (safePath(p.x + dx / distance * 48 + p.vx * 5, p.y + dy / distance * 48 + p.vy * 5)) {
    return [dx / distance, dy / distance, distance > 42 && distance < 82 &&
      safePath(p.x + dx / distance * 115, p.y + dy / distance * 115)]
  }
  let best = Infinity
  let direction = [0, 0, false]
  room.tiles.forEach((tile, index) => {
    if (tile.state !== 'ice') return
    const { x, y } = iceGrid.centers[index]
    if (!safePath(x, y)) return
    const length = Math.hypot(x - p.x, y - p.y)
    if (length < best) {
      best = length
      direction = [(x - p.x) / Math.max(1, length), (y - p.y) / Math.max(1, length), false]
    }
  })
  return direction
}

function iceDashCollision(room, a, b, nx, ny, closing) {
  const towardA = a.vx * nx + a.vy * ny
  const towardB = -b.vx * nx - b.vy * ny
  const charges = (player, toward) => player.dashUntil > room.tick && !player.dashStrikeUsed &&
    toward >= 2.8 && toward >= Math.hypot(player.vx, player.vy) * .72
  const strongA = charges(a, towardA)
  const strongB = charges(b, towardB)
  if (!strongA && !strongB) return false

  const launch = Math.min(9.4, 5.8 + closing * .41)
  const double = strongA && strongB
  function push(player, toward, x, y, charging) {
    const exit = double ? 7.2 : charging ? -.35 : launch
    player.vx += x * (toward + exit)
    player.vy += y * (toward + exit)
    if (charging) player.dashStrikeUsed = true
    if (charging && !double) {
      player.iceImpact = { tick: room.tick, x: -x, y: -y, pushing: true }
    } else {
      player.iceImpact = { tick: room.tick, x, y, strong: true }
    }
  }
  push(a, towardA, -nx, -ny, strongA)
  push(b, towardB, nx, ny, strongB)
  return true
}

function step(room) {
  if (room.winner !== null) return
  room.tick++
  if (room.tick <= 0) return
  if (room.map === 'ice') updateTiles(room)
  if (room.map === 'disco') updateDisco(room)
  const alive = room.fighters.filter(p => p.alive)
  if (room.map === 'boom' && !room.bomb.holder) {
    if (room.tick < (room.bomb.blast?.until ?? 0)) return
    if (room.bomb.stage === v3.bombs) {
      room.winner = 0
      if (room.tournament) scoreRound(room)
      return
    }
    assignBomb(room, alive)
  }
  for (const p of alive) {
    const active = Date.now() - p.inputAt < 400
    const [dx, dy, dash] = p.bot ?
      (room.tick > botStartTick ? botInput(p, room) : [0, 0, false]) :
      active ? [p.dx, p.dy, p.dashRequested] : [0, 0, false]
    p.dashRequested = false
    p.face = facing(p, dx, dy)
    let push = dash
    if (p.bot && room.map==='ice' && dash) {
      push = room.tick >= p.nextPush && room.tick >= p.recoverUntil && Math.random() < .35
      if (room.tick >= p.nextPush) p.nextPush=room.tick+90+Math.floor(Math.random()*46)
      if (push) p.recoverUntil=room.tick+45+Math.floor(Math.random()*16)
    }
    const stunned = room.map==='boom' && p.stunUntil>room.tick
    const pace = room.map==='boom' && p.slot===room.bomb.holder ?
      1.14+Math.min(.06,Math.max(0,room.tick-room.bomb.takenAt-90)*.001) : 1
    const backX=p.x, backY=p.y
    if (!stunned && push && room.tick >= p.dashAt && (!p.bot || room.tick > botDashStartTick)) {
      const [fx, fy] = faces[p.face]
      p.vx = fx * 7
      p.vy = fy * 7
      p.dashAt = room.tick + dashCooldown
      p.dashUntil = room.tick + 9
      p.dashStrikeUsed = false
    }
    p.vx = p.vx * 0.916 + dx * 0.38 * (stunned ? 0 : pace)
    p.vy = p.vy * 0.916 + dy * 0.38 * (stunned ? 0 : pace)
    p.x += p.vx
    p.y += p.vy
    if (room.map === 'boom') resolveBombObstacles(p)
    if (room.map==='ice' && room.tick<=v3.iceGrace && iceGrid.tileAt(p.x,p.y)<0) {
      Object.assign(p,{x:backX,y:backY,vx:0,vy:0})
    }
  }
  for (let i = 0; i < alive.length; i++) {
    for (const b of alive.slice(i + 1)) {
      const a = alive[i]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy)
      if (room.map==='boom') tryBombPass(room,a,b,distance)
      if (distance > radius * 2) continue
      if (room.map==='ice' && room.tick<=v3.iceGrace) continue
      if (room.map==='disco' && (a.protectedUntil>room.tick || b.protectedUntil>room.tick)) continue
      const nx = distance ? dx / distance : 1
      const ny = distance ? dy / distance : 0
      const overlap = (radius * 2 - distance) / 2
      a.x -= nx * overlap
      a.y -= ny * overlap
      b.x += nx * overlap
      b.y += ny * overlap
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
      if (closing <= 0.2) continue
      room.hit = 5
      if (closing > 1.2 || a.dashUntil > room.tick || b.dashUntil > room.tick) {
        const version=(room.stateVersion || 0)+1
        const slots=[a.slot,b.slot].filter(slot=>version-(room.impactBySlot.get(slot) ?? -Infinity)>=6)
        if (slots.length) {
          for (const slot of slots) room.impactBySlot.set(slot,version)
          room.impacts.push({version,slots})
        }
      }
      if (room.map === 'ice' && iceDashCollision(room, a, b, nx, ny, closing)) continue
      const impulse = room.map==='ice' ? Math.min(1.05,.26+closing*.18) : Math.min(5, 0.8 + closing * 0.44)
      const recoilA = a.dashUntil > room.tick ? 0.55 : 1
      const recoilB = b.dashUntil > room.tick ? 0.55 : 1
      a.vx -= nx * impulse * recoilA
      a.vy -= ny * impulse * recoilA
      b.vx += nx * impulse * recoilB
      b.vy += ny * impulse * recoilB
      if (room.map === 'ice' && closing > 2.4) {
        a.iceImpact = { tick: room.tick, x: -nx, y: -ny }
        b.iceImpact = { tick: room.tick, x: nx, y: ny }
      }
    }
  }
  if (room.map === 'boom') {
    for (const p of alive) {
      resolveBombObstacles(p)
      const x = Math.max(floor.left + radius, Math.min(floor.right - radius, p.x))
      const y = Math.max(floor.top + radius, Math.min(floor.bottom - radius, p.y))
      if (x !== p.x) p.vx = 0
      if (y !== p.y) p.vy = 0
      Object.assign(p, { x, y })
    }
    const holder = room.fighters[room.bomb.holder-1]
    holder.held++
    if (room.tick >= room.bomb.ends) {
      holder.hits++
      holder.stunUntil=room.tick+15
      holder.vx=holder.vy=0
      room.bomb.blast = {x:holder.x,y:holder.y,until:room.tick+21}
      room.bomb.holder = 0
      room.bomb.pass = null
    }
  } else if (room.map === 'disco') {
    if (room.tick === room.disco.drop) lockDiscoTiles(room,alive)
    else for (const p of alive) {
      p.x=Math.max(floor.left,Math.min(floor.right-.01,p.x))
      p.y=Math.max(floor.top,Math.min(floor.bottom-.01,p.y))
    }
  } else if (room.tick > v3.iceGrace) {
    for (const p of alive) p.alive=Boolean(room.tiles[iceGrid.tileAt(p.x,p.y)]?.state!=='gone' && iceGrid.tileAt(p.x,p.y)>=0)
  }
  for (const p of alive) {
    if (!p.alive) p.eliminatedAt = room.tick
  }
  const survivors = alive.filter(p => p.alive)
  if (survivors.length <= 1) room.winner = survivors[0]?.slot ?? 0
  else if (room.tick >= (room.tournament ? 1800 : 2700)) room.winner = 0
  if (room.winner !== null && room.tournament) scoreRound(room)

}

function scoreRound(room) {
  const compare = room.map === 'boom' ? (a,b)=>a.hits-b.hits || a.held-b.held :
    (a,b)=>(b.eliminatedAt ?? 1801)-(a.eliminatedAt ?? 1801) ||
      (room.map==='disco' ? b.lives-a.lives : 0)
  const ranked = [...room.fighters].sort(compare)
  room.result = ranked.map((p,index)=>({slot:p.slot,rank:index && compare(p,ranked[index-1])===0 ? null : index+1}))
  let rank = 1
  for (const row of room.result) {
    rank = row.rank ?? rank
    row.rank = rank
    row.points = points[rank - 1]
    room.totals[row.slot - 1] += row.points
    row.total = room.totals[row.slot - 1]
  }
  room.nextAt = Date.now() + 1000
}

function beginStream(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no'
  })
  res.flushHeaders()
}

function sendEvent(res, event, value) {
  res.write('event: ' + event + '\ndata: ' + JSON.stringify(value) + '\n\n')
}

function attach(room, code, stream, name, avatar) {
  const slot = [1, 2, 3, 4].find(candidate => !room.players.some(p => p.slot === candidate))
  const player = { slot, name: name || 'Player ' + slot, avatar, token: randomUUID(), stream }
  room.players.push(player)
  sendEvent(stream, 'joined', { slot, room: code, token: player.token, avatar })
  stream.on('close', () => {
    player.controlSocket?.close(1000)
    room.players = room.players.filter(p => p !== player)
    if (!room.players.length) {
      rooms.delete(code)
      return
    }
    const { x, y, vx, vy, alive, face, dashAt, dashUntil, eliminatedAt, lives, hits, held, stunUntil, protectedUntil } = player
    const usedAvatars = new Set(room.fighters.filter(p => p.slot !== slot).map(p => p.avatar))
    const replacement = avatars.find(candidate => !usedAvatars.has(candidate))
    room.botAvatars[slot] = replacement
    room.fighters[slot - 1] = { slot, name: player.name, avatar: replacement, x, y, vx, vy, alive, face,
      dashAt, dashUntil, eliminatedAt, lives, hits, held, stunUntil, protectedUntil, bot: true }
  })
  return player
}

function makeMatch(entries, code = randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase(), privateMatch = false) {
  const room = { privateMatch, players: [], map: 'ice', tournament: true, round: 0, totals: [0, 0, 0, 0], botAvatars: {} }
  rooms.set(code, room)
  for (const entry of entries) attach(room, code, entry.stream, entry.name, entry.avatar)
  reset(room)
  room.tick = -v3.intro
}

function publishPrivate(code, lobby) {
  for (const entry of lobby.entries) {
    sendEvent(entry.stream, 'private-lobby', {
      code, host: lobby.entries[0] === entry, token: entry.token,
      ready: lobby.entries[0] === entry || entry.ready,
      canStart: lobby.entries.slice(1).every(player => player.ready),
      players: lobby.entries.map((p, index) => ({ name: p.name || 'Player ' + (index + 1), avatar: p.avatar, host: index === 0, ready: index === 0 || p.ready }))
    })
  }
}

function enterPrivate(res, action, code, name, avatar) {
  beginStream(res)
  if (action === 'create') {
    if (privateLobbies.size + rooms.size >= maxRooms) {
      sendEvent(res, 'refused', 'The server is full. Please try again shortly.')
      return res.end()
    }
    do {
      code = randomUUID().slice(0, 6).toUpperCase()
    } while (privateLobbies.has(code) || rooms.has(code))
    privateLobbies.set(code, { entries: [] })
  }
  const lobby = privateLobbies.get(code)
  if (!lobby || lobby.entries.length >= 4) {
    sendEvent(res, 'refused', 'That room is unavailable. Check the code or create a new room.')
    return res.end()
  }
  const entry = { stream: res, name, avatar, token: randomUUID(), ready: false }
  lobby.entries.push(entry)
  res.on('close', () => {
    if (privateLobbies.get(code) !== lobby) return
    lobby.entries = lobby.entries.filter(p => p !== entry)
    if (lobby.entries.length) publishPrivate(code, lobby)
    else privateLobbies.delete(code)
  })
  publishPrivate(code, lobby)
}

function matchQueued(now) {
  while (queue.length && rooms.size + privateLobbies.size < maxRooms) {
    if (queue.length < 4 && now - queue[0].at < matchWaitMs) break
    makeMatch(queue.splice(0, 4))
  }
  if (rooms.size + privateLobbies.size >= maxRooms) {
    while (queue.length && now - queue[0].at >= matchWaitMs) {
      const entry = queue.shift()
      sendEvent(entry.stream, 'refused', 'The server is full. Please try again shortly.')
      entry.stream.end()
    }
  }
}

function publishQueue() {
  const entries = queue.slice(0, 4)
  const players = entries.map((entry,index) => ({ name: entry.name || 'Player ' + (index + 1), avatar: entry.avatar }))
  const signature = JSON.stringify(players)
  for (const entry of entries) {
    if (entry.queueSignature === signature) continue
    entry.queueSignature = signature
    sendEvent(entry.stream, 'queue-roster', {players, remainingMs: Math.max(0,entries[0].at+matchWaitMs-Date.now())})
  }
}

setInterval(() => {
  const now = Date.now()
  matchQueued(now)
  publishQueue()
  for (const room of rooms.values()) {
    if (room.tournament && room.result && room.round < maps.length - 1 && now >= room.nextAt) {
      room.previousResult = room.result
      room.round++
      room.map = maps[room.round]
      reset(room)
      room.tick = -v3.intro
    }
    step(room)
    const players = room.fighters.map(({ slot, name, avatar, x, y, alive, bot, face, dashUntil, dashAt, iceImpact, lives, hits, danceFeedback }) => ({
      slot, name: name || 'AI ' + slot, avatar, x, y, alive, bot, face, lives, hits, danceFeedback,
      iceImpact: room.map === 'ice' && iceImpact && room.tick - iceImpact.tick <= 8 ? iceImpact : undefined,
      dashing: dashUntil > room.tick, dashReadyFlash: dashAt > 0 && room.tick >= dashAt && room.tick < dashAt + 6
    }))
    const tournament = room.tournament ? {
      round: room.round + 1, totalRounds: maps.length, result: room.result, totals: room.totals,
      previousResult: room.previousResult, hostSlot: room.privateMatch ? room.players[0]?.slot : null,
      nextIn: room.result && room.round < maps.length - 1 ? Math.max(0, room.nextAt - now) : null,
      time: Math.max(0, Math.ceil(((room.map==='boom'?1284:1800)-Math.max(0,room.tick))/30)),
      phase: room.tick < -v3.countdown ? 'roundIntro' : room.tick < -v3.go ? 'countdown' : room.tick<0 ? 'go' : 'playing'
    } : null
    room.stateVersion=(room.stateVersion||0)+1
    room.impacts = room.impacts.filter(impact=>room.stateVersion-impact.version<15)
    const snapshot = JSON.stringify({ version:room.stateVersion,impacts:room.impacts.length?room.impacts:undefined,tournament, map: room.map, disco: room.disco, bomb: room.bomb, players, winner: room.winner, hit: room.hit, floor, radius, tileSize, columns,
      bombObstacles: room.map === 'boom' ? bombObstacles : undefined,
      iceGrid: room.map === 'ice' ? { radius: iceGrid.radius, centers: iceGrid.centers } : undefined,
      tiles: room.tiles.map(t => t.state), tick: room.tick, humans: room.players.length })
    room.hit = Math.max(0, room.hit - 1)
    const packet='{"type":"snapshot","state":'+snapshot+'}'
    for (const p of [...room.players]) {
      const ws=p.controlSocket
      const onSocket=ws?.snapshots && ws.readyState===1 && ws.bufferedAmount<6500
      if(onSocket && room.stateVersion%2===0) ws.send(packet)
      // Keep EventSource alive as a fallback but don't send duplicate full-rate state.
      if(onSocket && room.stateVersion%6!==0) continue
      if (p.stream.writableLength > 16384) {
        p.stream.destroy()
      } else {
        p.stream.write('data: ' + snapshot + '\n\n')
      }
    }
  }
}, tickMs)

// Used by both input transports; the same sequence protects against late packets.
function applyInput(room, player, dx, dy, seq, dashId, dash) {
  if (![-1, 0, 1].includes(dx) || ![-1, 0, 1].includes(dy) ||
      (seq !== null && (!Number.isSafeInteger(seq) || seq < 1)) ||
      (dashId !== null && (!Number.isSafeInteger(dashId) || dashId < 1))) return false
  if (player.inputSeq !== undefined && (seq === null || seq <= player.inputSeq)) return true
  if (seq !== null) player.inputSeq = seq
  if (room.tick < 0 || room.winner !== null) return true
  const length = Math.max(1, Math.hypot(dx, dy))
  Object.assign(player, { dx:dx/length, dy:dy/length, inputAt:Date.now() })
  if (dash && (dashId === null || dashId > (player.dashId || 0))) {
    if (dashId !== null) player.dashId = dashId
    player.dashRequested = true
  }
  return true
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page)
    return
  }
  if (req.method === 'GET' && musicFiles.has(url.pathname)) {
    return res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=3600' })
      .end(musicFiles.get(url.pathname))
  }
  if (req.method === 'GET' && url.pathname === '/assets/maps/color_dance/floor-atlas.webp') {
    return res.writeHead(200,{'Content-Type':'image/webp','Content-Length':colorFloor.length,
      'Cache-Control':'public, max-age=86400'}).end(colorFloor)
  }
  if (req.method === 'GET' && url.pathname === '/game-audio.js') {
    return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(gameAudioScript)
  }
  if (req.method === 'GET' && lockedFiles.has(url.pathname)) {
    return res.writeHead(200,{'Content-Type':lockedTypes[url.pathname.split('.').pop()], 'Cache-Control':'public, max-age=3600'}).end(lockedFiles.get(url.pathname))
  }
  if (req.method === 'GET' && url.pathname === '/followup-ui.js') {
    return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(followupScript)
  }
  if (req.method === 'GET' && followupArt.has(url.pathname)) {
    const mime = url.pathname.endsWith('.jpg') ? 'image/jpeg' : 'image/png'
    return res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=3600' }).end(followupArt.get(url.pathname))
  }
  if (req.method === 'GET' && backdrops.has(url.pathname)) {
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' })
      .end(backdrops.get(url.pathname))
    return
  }
  if (req.method === 'GET' && sprites.has(url.pathname)) {
    const alternative = homeWebp.get(url.pathname)
    const webp = alternative && acceptsWebp(req.headers.accept)
    const data = webp ? alternative : sprites.get(url.pathname)
    const headers = { 'Content-Type': webp ? 'image/webp' : 'image/png',
      'Cache-Control': 'public, max-age=3600', 'Content-Length': data.length }
    if (alternative) headers.Vary = 'Accept'
    res.writeHead(200, headers).end(data)
    return
  }
  if (req.method === 'GET' && url.pathname === '/health') {
    res.end('ok')
    return
  }
  const name = (url.searchParams.get('name') || '').trim().slice(0, 16)
  const chosenAvatar = url.searchParams.get('avatar')
  const avatar = avatars.includes(chosenAvatar) ? chosenAvatar : 'kiko'
  if (req.method === 'GET' && url.pathname === '/friends') {
    return enterPrivate(res, url.searchParams.get('action'), url.searchParams.get('code'), name, avatar)
  }
  if (req.method === 'POST' && url.pathname === '/friends/ready') {
    const code = url.searchParams.get('code')
    const lobby = privateLobbies.get(code)
    const player = lobby?.entries.find(entry => entry.token === req.headers.authorization)
    if (!player || player === lobby.entries[0]) return res.writeHead(403).end()
    player.ready = url.searchParams.get('ready') === '1'
    publishPrivate(code, lobby)
    return res.writeHead(204).end()
  }
  if (req.method === 'POST' && url.pathname === '/friends/start') {
    const code = url.searchParams.get('code')
    const lobby = privateLobbies.get(code)
    if (!lobby || req.headers.authorization !== lobby.entries[0]?.token) return res.writeHead(403).end()
    if (!lobby.entries.slice(1).every(entry => entry.ready)) return res.writeHead(409).end()
    privateLobbies.delete(code)
    makeMatch(lobby.entries, code, true)
    return res.writeHead(204).end()
  }
  if (req.method === 'GET' && url.pathname === '/queue') {
    beginStream(res)
    if (queue.length >= 128 || rooms.size + privateLobbies.size >= maxRooms) {
      sendEvent(res, 'refused', 'The server is full. Please try again shortly.')
      res.end()
      return
    }
    const entry = { stream: res, name, avatar, at: Date.now() }
    queue.push(entry)
    sendEvent(res, 'queued', { wait: matchWaitMs })
    res.on('close', () => {
      const index = queue.indexOf(entry)
      if (index !== -1) queue.splice(index, 1)
    })
    matchQueued(Date.now())
    return
  }
  if (req.method === 'GET' && url.pathname === '/solo') {
    beginStream(res)
    if (rooms.size + privateLobbies.size >= maxRooms) {
      sendEvent(res, 'refused', 'The server is full. Please try again shortly.')
      res.end()
    } else {
      makeMatch([{ stream: res, name, avatar }])
    }
    return
  }
  const code = url.searchParams.get('room') || ''
  if (!/^[A-Z0-9]{1,16}$/.test(code)) {
    res.writeHead(400).end('Room codes must contain 1–16 letters or digits.')
    return
  }
  const room = rooms.get(code)
  if (req.method === 'POST' && ['/input', '/restart', '/rematch'].includes(url.pathname)) {
    const player = room?.players.find(p => p.token === req.headers.authorization)
    if (!player) return res.writeHead(403).end()
    if (url.pathname === '/rematch') {
      if (!room.privateMatch || room.players[0] !== player || room.round !== maps.length - 1 || !room.result) {
        return res.writeHead(403).end()
      }
      room.round = 0
      room.map = maps[0]
      room.totals = [0, 0, 0, 0]
      room.previousResult = null
      reset(room)
      room.tick = -v3.intro
    } else if (url.pathname === '/restart') {
      if (!room.tournament && room.winner !== null) {
        room.map = maps[(maps.indexOf(room.map) + 1) % maps.length]
        reset(room)
        room.tick = -v3.intro
      }
    } else {
      const dx = Number(url.searchParams.get('x'))
      const dy = Number(url.searchParams.get('y'))
      const rawSeq = url.searchParams.get('seq')
      const rawDash = url.searchParams.get('dashId')
      const seq = rawSeq === null ? null : Number(rawSeq)
      const dashId = rawDash === null ? null : Number(rawDash)
      if (!applyInput(room, player, dx, dy, seq, dashId, url.searchParams.get('dash') === '1')) {
        return res.writeHead(400).end()
      }
    }
    res.writeHead(204).end()
    return
  }
  res.writeHead(404).end()
})

// Keep lobby/snapshots on their proven stream. Send controls over one persistent
// connection instead of paying the public proxy overhead for every key update.
const controlSockets = new WebSocketServer({ noServer:true, maxPayload:1024, perMessageDeflate:false })
server.on('upgrade', (req, socket, head) => {
  let allowed = false
  try {
    const origin = new URL(req.headers.origin)
    allowed = req.url === '/live-input' && origin.host === req.headers.host &&
      (origin.protocol === 'https:' || origin.protocol === 'http:')
  } catch {}
  if (!allowed || controlSockets.clients.size >= 256) return socket.destroy()
  controlSockets.handleUpgrade(req, socket, head, ws => controlSockets.emit('connection', ws))
})
controlSockets.on('connection', ws => {
  let boundRoom, boundPlayer, attempts = 0, rateAt = Date.now()
  const deadline = setTimeout(() => ws.close(1008), 4200)
  ws.on('error', () => {})
  ws.on('close', () => {
    clearTimeout(deadline)
    if (boundPlayer?.controlSocket === ws) boundPlayer.controlSocket = null
  })
  ws.on('message', (bytes, binary) => {
    const now = Date.now()
    if (now - rateAt >= 1000) { attempts = 0; rateAt = now }
    if (binary || ++attempts > 60) return ws.close(1008)
    let msg
    try { msg = JSON.parse(bytes.toString()) } catch { return ws.close(1008) }
    if (!msg || typeof msg !== 'object') return ws.close(1008)
    if (!boundPlayer) {
      if (msg.type !== 'bind' || typeof msg.room !== 'string' || typeof msg.token !== 'string') return ws.close(1008)
      boundRoom = rooms.get(msg.room)
      boundPlayer = boundRoom?.players.find(p => p.token === msg.token)
      if (!boundPlayer) return ws.close(1008)
      boundPlayer.controlSocket?.close(1000)
      boundPlayer.controlSocket = ws
      ws.snapshots = msg.snapshots === true
      clearTimeout(deadline)
      ws.send(JSON.stringify({ type:'ready' }))
      return
    }
    if (boundPlayer.controlSocket !== ws || !boundRoom.players.includes(boundPlayer)) return ws.close(1008)
    if (msg.type !== 'input' || !Number.isSafeInteger(msg.seq) ||
        !applyInput(boundRoom, boundPlayer, msg.x, msg.y, msg.seq, msg.dashId ?? null, msg.dashId != null)) {
      return ws.close(1008)
    }
    if (ws.bufferedAmount < 8192) ws.send(JSON.stringify({ type:'ack', seq:msg.seq }))
  })
})

server.listen(Number(process.env.PORT ?? 3004), '0.0.0.0', function () {
  console.log('Paw Panic! http://localhost:' + this.address().port)
})
