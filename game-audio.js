const pawAudio = (() => {
  const tracks = { home: .21, ice: .27, disco: .15, boom: .21 }
  let context, music, active, key = 'home', recentCue
  const lastCue = new Map()
  let enabled = (localStorage.getItem('bgmMuted') ?? String(localStorage.getItem('paw-music') === 'off')) !== 'true'
  const buffers = new Map()
  const retryAt = new Map()

  function load(name) {
    if (!buffers.has(name)) {
      buffers.set(name, fetch('/assets/music/' + name + '.mp3', {priority:'low'}).then(response => {
        if (!response.ok) throw Error('Music unavailable')
        return response.arrayBuffer()
      }).then(bytes => context.decodeAudioData(bytes)).then(buffer => {
        // Taper excerpt edges to prevent a click when the recording repeats.
        const edge = Math.min(Math.floor(buffer.sampleRate * .16), Math.floor(buffer.length / 2))
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const samples = buffer.getChannelData(channel)
          for (let i = 0; i < edge; i++) {
            samples[i] *= i / edge
            samples[samples.length - 1 - i] *= i / edge
          }
        }
        return buffer
      }).catch(() => { buffers.delete(name); retryAt.set(name,performance.now()+15000); return null }))
    }
    return buffers.get(name)
  }

  let pending
  async function change(name) {
    key = Object.hasOwn(tracks,name) ? name : 'home'
    if (!enabled || context?.state !== 'running' || active?.key === key || pending === key || performance.now()<(retryAt.get(key)||0)) return
    const requested = pending = key
    const buffer = await load(requested)
    if (pending === requested) pending = null
    if (!enabled || !buffer || key !== requested || active?.key === requested) return
    const now = context.currentTime
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    source.loop = true
    gain.gain.setValueAtTime(0,now)
    gain.gain.linearRampToValueAtTime(tracks[requested],now+1.05)
    source.connect(gain).connect(music)
    source.start()
    if (active) {
      const previous = active
      hold(previous.gain.gain,now)
      previous.gain.gain.linearRampToValueAtTime(0,now+1.05)
      previous.source.stop(now+1.06)
      previous.source.onended = () => { previous.source.disconnect(); previous.gain.disconnect() }
    }
    active = { key:requested, source, gain }
  }

  function unlock() {
    const Context=window.AudioContext || window.webkitAudioContext
    if (!Context) return
    if (!context) {
      context = new Context()
      music = context.createGain()
      music.gain.value = enabled ? 1 : 0
      music.connect(context.destination)
    }
    return context.resume().then(() => {
      const queued=recentCue
      recentCue=null
      if(queued && performance.now()-queued.at<240) cue(queued.type)
      change(key)
    }).catch(() => {})
  }

  function setEnabled(value) {
    enabled = value
    localStorage.setItem('bgmMuted', String(!value))
    if (music) {
      music.gain.cancelScheduledValues(context.currentTime)
      music.gain.setTargetAtTime(enabled ? 1 : 0,context.currentTime,.045)
      if (enabled) change(key)
    }
  }

  function hold(parameter,now) {
    if (typeof parameter.cancelAndHoldAtTime==='function') parameter.cancelAndHoldAtTime(now)
    else { const old=parameter.value; parameter.cancelScheduledValues(now); parameter.setValueAtTime(old,now) }
  }

  function cue(type) {
    if (context?.state !== 'running') {
      recentCue={type,at:performance.now()}
      return
    }
    const stamp=performance.now()
    if(stamp-(lastCue.get(type)??-Infinity)<(type==='impact'?95:40)) return
    lastCue.set(type,stamp)
    const now = context.currentTime
    const volume = music.gain
    if(type!=='dash'){
      hold(volume,now)
      volume.linearRampToValueAtTime(enabled ? .24 : 0, now+.014)
      volume.setTargetAtTime(enabled ? 1 : 0, now+.25,.17)
    }
    const [start,end,length,level] = {
      dash:[490,215,.1,.17], impact:[240,63,.17,.34], ice:[1050,275,.18,.13],
      bomb:[780,640,.105,.19], pop:[145,43,.27,.25]
    }[type]
    const tone = context.createOscillator(), envelope = context.createGain()
    tone.type = type === 'bomb' ? 'sine' : 'triangle'
    tone.frequency.setValueAtTime(start,now)
    tone.frequency.exponentialRampToValueAtTime(end,now+length)
    envelope.gain.setValueAtTime(.0001,now)
    envelope.gain.exponentialRampToValueAtTime(level,now+.009)
    envelope.gain.exponentialRampToValueAtTime(.0001,now+length)
    tone.connect(envelope).connect(context.destination)
    tone.start(now)
    tone.stop(now+length)
    tone.onended = () => { tone.disconnect(); envelope.disconnect() }
  }

  return { unlock, change, cue, setEnabled,
    get enabled() { return enabled },
    get unlocked() { return context?.state === 'running' }
  }
})()
