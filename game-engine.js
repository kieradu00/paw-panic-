(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory()
  else root.PawEngine = factory()
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
const iceGrid = (() => {
// Pointy-top axial coordinates. World positions remain continuous.
const radius = 39
const islandRadius = 3
const origin = { x: 320, y: 200 }
const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
const centers = []
const indices = new Map()
const key = (q, r) => q + ',' + r

for (let r = -islandRadius; r <= islandRadius; r++) {
  for (let q = -islandRadius; q <= islandRadius; q++) {
    if (Math.abs(q + r) > islandRadius) continue
    indices.set(key(q, r), centers.length)
    centers.push({
      q, r,
      x: origin.x + radius * Math.sqrt(3) * (q + r / 2),
      y: origin.y + radius * 1.5 * r
    })
  }
}

const neighbors = centers.map(({ q, r }) => directions
  .map(([dq, dr]) => indices.get(key(q + dq, r + dr)))
  .filter(index => index !== undefined))

function tileAt(x, y) {
  const r = (y - origin.y) / (1.5 * radius)
  const q = (x - origin.x) / (Math.sqrt(3) * radius) - r / 2
  const s = -q - r
  let roundedQ = Math.round(q)
  let roundedR = Math.round(r)
  const roundedS = Math.round(s)
  const errorQ = Math.abs(roundedQ - q)
  const errorR = Math.abs(roundedR - r)
  const errorS = Math.abs(roundedS - s)
  if (errorQ > errorR && errorQ > errorS) roundedQ = -roundedR - roundedS
  else if (errorR > errorS) roundedR = -roundedQ - roundedS
  return indices.get(key(roundedQ, roundedR)) ?? -1
}

return { radius, centers, neighbors, tileAt }

})()

const v3 = { intro:240, countdown:105, go:15, iceGrace:120, firstCrack:135,
  discoFirst:240, discoNext:180, feedback:21, bombDuration:300, bombs:4, transfer:24, returnLock:54 }
const avatars = ['kiko', 'capy', 'pingu', 'momo', 'ducky', 'shark']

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
  room.crackWave = 0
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
      inputAt: 0, dashAt: 0, dashUntil: 0, dashRequested: false, face: 'down', eliminatedAt: null, iceImpact: null, regroupUntil: 0, regroupTile: -1, nextPush: 270+p.slot*12, recoverUntil: 0, lives: 2, protectedUntil: 0, hits: 0, held: 0, stunUntil: 0, escapeBoostUntil: 0, danceFeedback: null })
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

// 60s staged shrinking schedule: [triggerTick (30Hz), tilesToCrack]
// 0-15s: 4, 4 (5.0s apart, outer rim from 4 directions)
// 15-26s: 3, 3 (5.5s apart, press inward)
// 26-45s: 2, 2, 2, 2 (5.0s apart, mid-game showdown)
// 45-60s: 1, 1, 1, 1 (3.5s apart, final duel, ~11 tiles left)
const iceWaveSchedule = [
  [150, 4], [300, 4],
  [465, 3], [630, 3],
  [795, 2], [945, 2], [1095, 2], [1245, 2],
  [1380, 1], [1485, 1], [1590, 1], [1695, 1]
]

function updateTiles(room) {
  for (const tile of room.tiles) {
    if (tile.state === 'crack' && room.tick >= tile.until) tile.state = 'gone'
  }
  const waveIdx = room.crackWave || 0
  if (waveIdx >= iceWaveSchedule.length) return
  const [triggerTick, breaks] = iceWaveSchedule[waveIdx]
  if (room.tick < triggerTick) return
  room.crackWave = waveIdx + 1

  const hexRing = index => {
    const { q, r } = iceGrid.centers[index]
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
  }
  const picked = []
  for (let b = 0; b < breaks; b++) {
    const solid = room.tiles.flatMap((tile, index) => tile.state === 'ice' ? [index] : [])
    if (solid.length <= 2) return
    const removable = solid.filter(index => staysConnected(solid, index))
    if (!removable.length) return
    const inner = removable.filter(index => hexRing(index) <= 2)
    const outer = removable.filter(index => hexRing(index) === 3)
    const exposedInner = inner.filter(index =>
      iceGrid.neighbors[index].some(n => room.tiles[n].state !== 'ice')
    )
    let candidates
    if (waveIdx < 2 && outer.length) {
      // First two 4-tile waves: clear outer rim from 4 spread-out directions
      candidates = outer
    } else if (inner.length && (!outer.length || Math.random() < 0.65)) {
      candidates = exposedInner.length && Math.random() < 0.7 ? exposedInner : inner
    } else {
      candidates = outer.length ? outer : removable
    }

    let chosen
    if (picked.length === 0) {
      chosen = candidates[Math.floor(Math.random() * candidates.length)]
    } else {
      // Spread tiles across different directions using farthest-point selection (prefer non-adjacent)
      const isNonAdj = idx => picked.every(p => !iceGrid.neighbors[p].includes(idx))
      let pool = candidates.filter(isNonAdj)
      if (!pool.length) pool = removable.filter(isNonAdj)
      if (!pool.length) pool = candidates
      let bestDist = -1
      const best = []
      for (const idx of pool) {
        const c = iceGrid.centers[idx]
        const minDist = Math.min(...picked.map(p => {
          const pc = iceGrid.centers[p]
          return Math.hypot(c.x - pc.x, c.y - pc.y)
        }))
        if (minDist > bestDist + 1) { bestDist = minDist; best.length = 0; best.push(idx) }
        else if (Math.abs(minDist - bestDist) <= 1) best.push(idx)
      }
      chosen = best[Math.floor(Math.random() * best.length)]
    }
    picked.push(chosen)
    const tile = room.tiles[chosen]
    tile.state = 'crack'
    tile.until = room.tick + 54
  }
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
  if (!bomb.usedInitials) bomb.usedInitials=[]
  const unused=candidates.filter(p=>!bomb.usedInitials.includes(p.slot))
  const fallback=candidates.filter(p=>p.slot!==bomb.initial)
  const pool=unused.length ? unused : (fallback.length ? fallback : candidates)
  bomb.holder=pool[Math.floor(Math.random()*pool.length)].slot
  bomb.initial=bomb.holder
  bomb.usedInitials.push(bomb.holder)
  bomb.stage++
  bomb.ends=room.tick+v3.bombDuration-(bomb.stage===1 ? 1 : 0)
  bomb.lock=room.tick+v3.transfer
  bomb.prior=0
  bomb.takenAt=room.tick
}

function tryBombPass(room,a,b,distance) {
  const bomb=room.bomb
  const passDist = radius * 1.8 // 28.8px: matches Boom contact distance so bodies visibly touch before tagging
  const key=a.slot+':'+b.slot
  if (distance>passDist+4) bomb.contacts.delete(key)
  if (distance>passDist || bomb.contacts.has(key)) return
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
  from.escapeBoostUntil = room.tick + 18 // 0.6s getaway burst for the passer
  const length=Math.max(1,distance)
  const nx=(to.x-from.x)/length,ny=(to.y-from.y)/length
  from.vx-=nx*3.5;from.vy-=ny*3.5
  to.vx+=nx*3.5;to.vy+=ny*3.5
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
    const active = Date.now() - p.inputAt < 1200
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
      1.14+Math.min(.06,Math.max(0,room.tick-room.bomb.takenAt-90)*.001) :
      (room.map==='boom' && p.escapeBoostUntil > room.tick ? 1.25 : 1)
    const backX=p.x, backY=p.y
    if (!stunned && push && room.tick >= p.dashAt && (!p.bot || room.tick > botDashStartTick)) {
      const [fx, fy] = faces[p.face]
      p.vx = fx * 7
      p.vy = fy * 7
      p.dashAt = room.tick + dashCooldown
      p.dashUntil = room.tick + 9
      p.dashStrikeUsed = false
    }
    p.vx = p.vx * 0.875 + dx * 0.60 * (stunned ? 0 : pace)
    p.vy = p.vy * 0.875 + dy * 0.60 * (stunned ? 0 : pace)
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
      const bodyDist = room.map === 'boom' ? radius * 1.8 : radius * 2
      if (room.map==='boom') tryBombPass(room,a,b,distance)
      if (distance > bodyDist) continue
      const nx = distance ? dx / distance : 1
      const ny = distance ? dy / distance : 0
      const overlap = (bodyDist - distance) / 2
      a.x -= nx * overlap
      a.y -= ny * overlap
      b.x += nx * overlap
      b.y += ny * overlap
      if (room.map==='disco' && (a.protectedUntil>room.tick || b.protectedUntil>room.tick)) continue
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
      const impulse = room.map==='ice' ? Math.min(1.65,.45+closing*.25) : Math.min(5, 0.8 + closing * 0.44)
      const recoilA = a.dashUntil > room.tick ? 0.55 : 1
      const recoilB = b.dashUntil > room.tick ? 0.55 : 1
      a.vx -= nx * impulse * recoilA
      a.vy -= ny * impulse * recoilA
      b.vx += nx * impulse * recoilB
      b.vy += ny * impulse * recoilB
      if (room.map === 'ice' && closing > 1.8) {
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


function buildSnapshot(room, now) {
  const round1 = n => Math.round(n * 10) / 10
  const players = room.fighters.map(({ slot, name, avatar, x, y, alive, bot, face, dashUntil, dashAt, iceImpact, lives, hits, danceFeedback }) => ({
    slot, name: name || 'AI ' + slot, avatar, x: round1(x), y: round1(y), alive, bot, face, lives, hits,
    danceFeedback: danceFeedback && danceFeedback.until > room.tick ? danceFeedback : undefined,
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
  room.stateVersion = (room.stateVersion || 0) + 1
  room.impacts = room.impacts.filter(impact => room.stateVersion - impact.version < 15)
  const baseState = {
    version: room.stateVersion,
    impacts: room.impacts.length ? room.impacts : undefined,
    tournament, map: room.map,
    disco: room.map === 'disco' ? room.disco : undefined,
    bomb: room.map === 'boom' ? room.bomb : undefined,
    players, winner: room.winner, hit: room.hit,
    tiles: room.tiles.map(t => t.state), tick: room.tick, humans: room.players.length
  }
  const fullState = {
    ...baseState, floor, radius, tileSize, columns,
    bombObstacles: room.map === 'boom' ? bombObstacles : undefined,
    iceGrid: room.map === 'ice' ? { radius: iceGrid.radius, centers: iceGrid.centers } : undefined
  }
  room.hit = Math.max(0, room.hit - 1)
  return { baseState, fullState }
}

function advanceRoom(room, now) {
  if (room.tournament && room.result && room.round < maps.length - 1 && now >= room.nextAt) {
    room.previousResult = room.result
    room.round++
    room.map = maps[room.round]
    reset(room)
    room.tick = -v3.intro
  }
  step(room)
  return buildSnapshot(room, now)
}

function createSoloRoom(name, avatar) {
  const chosen = avatars.includes(avatar) ? avatar : 'kiko'
  const player = { slot: 1, name: (name || '').trim().slice(0, 16) || 'Player 1', avatar: chosen }
  const room = { privateMatch: false, players: [player], map: 'ice', tournament: true, round: 0, totals: [0, 0, 0, 0], botAvatars: {} }
  reset(room)
  room.tick = -v3.intro
  return { room, player }
}

return {
  iceGrid, v3, avatars, points, maps, faces, dashCooldown, radius, tickMs,
  tileSize, columns, rows, spawnPoints, floor, bombObstacles,
  reset, step, scoreRound, buildSnapshot, advanceRoom, createSoloRoom
}
})
