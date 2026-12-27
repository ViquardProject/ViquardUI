/** Six short local studies. Queue only the next few notes, and never create audio before a gesture. */
const parts = [
  [62,69,73,76,71,69,66,64,59,66,71,74,73,69,66,64],
  [57,64,69,72,76,72,69,64,53,60,65,69,72,69,65,60],
  [60,67,72,76,74,67,64,67,62,69,72,77,76,72,69,67],
  [55,62,70,67,69,70,74,79,60,67,72,76,79,72,69,67],
  [53,60,65,69,72,69,67,60,57,64,69,72,76,74,72,67],
  [59,66,71,73,78,73,76,66,57,64,69,73,76,73,69,64],
]
export const lengths = [40,48,32,44,36,52]

function note(ctx: AudioContext, bus: GainNode, pitch: number, time: number, bass: boolean) {
  const tone = ctx.createOscillator()
  const level = ctx.createGain()
  tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
  tone.type = bass ? 'triangle' : 'sine'
  level.gain.setValueAtTime(.0001,time)
  level.gain.exponentialRampToValueAtTime(bass ? .075 : .145,time + .032)
  level.gain.exponentialRampToValueAtTime(.0001,time + (bass ? 1.75 : 1.16))
  tone.connect(level).connect(bus)
  tone.start(time)
  tone.stop(time + 1.8)
}

function schedule(clock: AudioContext, mix: GainNode, track: number, index: number, epoch: number) {
  const now = clock.currentTime
  const time = now - epoch
  const step = lengths[track]! / 96
  const sequence = parts[track]!
  while (index < 96 && index * step < time + .31) {
    const at = index * step + epoch
    const pitch = sequence[index % 16]! + [0,5,-2][Math.floor(index / 32)]!
    if (at >= now - .05) {
      note(clock,mix,pitch,Math.max(at,now),false)
      if (index % 8 === 0) note(clock,mix,pitch - 12,Math.max(at,now),true)
    }
    index++
  }
  return index
}

export function player(signal: AbortSignal, progress: (at: number) => void, end: () => void) {
  let ctx: AudioContext | undefined
  let bus: GainNode | undefined
  let timer = 0
  let generation = 0
  let epoch = 0
  function stop() {
    generation++
    clearTimeout(timer)
    if (ctx && bus) {
      bus.gain.cancelScheduledValues(ctx.currentTime)
      bus.gain.setTargetAtTime(0,ctx.currentTime,.008)
      bus = undefined
    }
  }
  function tick(track: number, index: number, clock?: AudioContext, mix?: GainNode) {
    const now = clock ? clock.currentTime : performance.now() / 1000
    const time = now - epoch
    const duration = lengths[track]!
    if (time >= duration) {
      stop()
      end()
      return
    }
    if (clock && mix) index = schedule(clock,mix,track,index,epoch)
    progress(Math.max(0,time))
    timer = window.setTimeout(() => tick(track,index,clock,mix),120)
  }
  async function play(track: number, from: number, level: number) {
    stop()
    if (signal.aborted) return
    // A silent WebKit output can remain at currentTime=0 even in the
    // running state. Muting also avoids scheduling inaudible oscillators.
    if (!level) {
      epoch = performance.now() / 1000 - from
      return tick(track,0)
    }
    const own = generation
    const clock = ctx ??= new AudioContext()
    // A denial may arrive after the user has paused or changed tracks.
    if (clock.state === 'suspended') await clock.resume().catch(error => {
      if (!signal.aborted && own === generation) throw error
    })
    if (signal.aborted || own !== generation) return
    bus = clock.createGain()
    bus.gain.value = level
    bus.connect(clock.destination)
    epoch = clock.currentTime + .025 - from
    tick(track,Math.ceil(96 * from / lengths[track]!),clock,bus)
  }
  signal.addEventListener('abort', () => {
    stop()
    if (ctx && ctx.state !== 'closed') void ctx.close()
  }, {once:true})
  return {
    play, stop,
    volume(value: number) { if (ctx && bus) bus.gain.setTargetAtTime(value,ctx.currentTime,.014) },
  }
}
