const engine = require('./game-engine')
const { iceGrid, v3, avatars, points, maps, faces, dashCooldown, radius, tickMs, tileSize, columns, floor, bombObstacles, reset, advanceRoom } = engine
const http = require('node:http')
const { WebSocketServer } = require('./vendor/ws')
const { randomUUID } = require('node:crypto')
const { readFileSync, readdirSync, statSync } = require('node:fs')
const { createHash } = require('node:crypto')
const nodePath = require('node:path')

const mimeTypes = {
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  mp3: 'audio/mpeg', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', ttf: 'font/ttf', txt: 'text/plain; charset=utf-8',
  html: 'text/html; charset=utf-8'
}

function makeEntry(data, type) {
  const etag = '"' + createHash('sha1').update(data).digest('hex').slice(0, 16) + '"'
  return { data, type, etag }
}

const staticAssets = new Map()
function loadDir(dir, prefix) {
  for (const name of readdirSync(dir)) {
    const full = nodePath.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      loadDir(full, prefix + name + '/')
      continue
    }
    const ext = name.split('.').pop().toLowerCase()
    const type = mimeTypes[ext]
    if (!type) continue
    staticAssets.set(prefix + name, makeEntry(readFileSync(full), type))
  }
}

loadDir(nodePath.join(__dirname, 'assets'), '/assets/')
loadDir(nodePath.join(__dirname, 'transition-locked'), '/transition-locked/')
staticAssets.set('/game-audio.js', makeEntry(readFileSync(__dirname + '/game-audio.js'), mimeTypes.js))
staticAssets.set('/followup-ui.js', makeEntry(readFileSync(__dirname + '/followup-ui.js'), mimeTypes.js))
staticAssets.set('/game-engine.js', makeEntry(readFileSync(__dirname + '/game-engine.js'), mimeTypes.js))
const pageEntry = makeEntry(readFileSync(__dirname + '/index.html'), mimeTypes.html)

function sendAsset(req, res, entry, cacheControl) {
  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, { ETag: entry.etag, 'Cache-Control': cacheControl }).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': entry.type,
    'Content-Length': entry.data.length,
    'Cache-Control': cacheControl,
    ETag: entry.etag
  }).end(entry.data)
}

const privateLobbies = new Map()
const rooms = new Map()
const queue = []
const matchWaitMs = 30000
const maxRooms = 32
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
    const { baseState, fullState } = advanceRoom(room, now)
    const configKey = room.map + ':' + room.round
    const snapshot = JSON.stringify(baseState)
    const fullSnapshot = JSON.stringify(fullState)
    const round2 = n => Math.round((n || 0) * 100) / 100
    for (const p of [...room.players]) {
      const ack = p.inputSeq || 0
      const me = `{"vx":${round2(p.vx)},"vy":${round2(p.vy)},"dA":${p.dashAt || 0},"dU":${p.dashUntil || 0},"sU":${p.stunUntil || 0}}`
      const ws = p.controlSocket
      const onSocket = ws?.snapshots && ws.readyState === 1 && ws.bufferedAmount < 6500
      if (onSocket) {
        if (room.stateVersion % 2 === 0 || ws.sentConfigKey !== configKey) {
          const body = ws.sentConfigKey === configKey ? snapshot : fullSnapshot
          ws.send('{"type":"snapshot","ack":' + ack + ',"me":' + me + ',"state":' + body + '}')
          ws.sentConfigKey = configKey
        }
        // Keep the SSE fallback open with a tiny comment ping instead of duplicate snapshots.
        if (room.stateVersion % 150 === 0 && p.stream.writableLength < 4096) p.stream.write(': ping\n\n')
        continue
      }
      if (p.stream.writableLength > 16384) {
        p.stream.destroy()
      } else {
        const body = p.sentConfigKey === configKey ? snapshot : fullSnapshot
        p.stream.write('data: ' + body + '\n\n')
        p.sentConfigKey = configKey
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
    return sendAsset(req, res, pageEntry, 'no-cache')
  }
  if (req.method === 'GET') {
    let entry = staticAssets.get(url.pathname)
    if (!entry && url.pathname.endsWith('.png')) {
      entry = staticAssets.get(url.pathname.slice(0, -4) + '.webp')
    }
    if (entry) {
      const versioned = url.searchParams.has('v') || url.searchParams.has('r') ||
        url.pathname.startsWith('/transition-locked/assets/') || url.pathname.startsWith('/assets/music/')
      const cache = versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'
      return sendAsset(req, res, entry, cache)
    }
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
  socket.setNoDelay?.(true)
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
