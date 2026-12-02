import { levels } from './levels'

const key = 'last-shadow-v1'
export type Checkpoint = {stage:number; wave:number; time:number; score:number; storyStart?:number}
export type Result = {time:number; score:number}
export type Save = {
  unlocked:number; checkpoint?:Checkpoint; stageBest:Record<number,Result>; best?:Result
  muted:boolean; motion:'system'|'reduce'|'full'; shake:number; touch:'auto'|'on'|'off'
}

function record(value: unknown): value is Result {
  if (!value || typeof value !== 'object') return false
  const r = value as Result
  return Number.isFinite(r.time) && r.time >= 0 && Number.isFinite(r.score) && r.score >= 0
}

export function load(): Save {
  const defaults: Save = {unlocked:0,stageBest:{},muted:false,motion:'system',shake:1,touch:'auto'}
  try {
    const data: Partial<Save> = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (Number.isInteger(data.unlocked)) defaults.unlocked = Math.max(0,Math.min(levels.length-1,data.unlocked!))
    const c = data.checkpoint
    if (c && record(c) && Number.isInteger(c.stage) && c.stage>=0 && c.stage<=defaults.unlocked &&
      Number.isInteger(c.wave) && c.wave>=0 && c.wave<levels[c.stage].waves.length) defaults.checkpoint = c
    if (record(data.best)) defaults.best = data.best
    levels.forEach((_,i) => { const r = data.stageBest?.[i]; if (record(r)) defaults.stageBest[i] = r })
    if (typeof data.muted === 'boolean') defaults.muted = data.muted
    if (data.motion === 'reduce' || data.motion === 'full') defaults.motion = data.motion
    if (data.shake === 0 || data.shake === .4) defaults.shake = data.shake
    if (data.touch === 'on' || data.touch === 'off') defaults.touch = data.touch
  } catch { /* Storage may be disabled or contain invalid data. */ }
  return defaults
}

export function persist(save: Save) {
  try { localStorage.setItem(key,JSON.stringify(save)) }
  catch { /* The current session can continue with in-memory progress. */ }
}
