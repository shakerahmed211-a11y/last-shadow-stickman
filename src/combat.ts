import { levels, type EnemyKind } from './levels'
import type { Action } from './input'
import type { Sound } from './audio'
import { strideLength, strikePose } from './rig'

export type Input = {down(action: Action): boolean; consume(action: Action): boolean}
type Motion = 'jab' | 'hook' | 'finish' | 'heavy'
type Strike = { motion?: Motion; wind: number; active: number; recover: number; reach: number; damage: number; height: number; style: string }
const jab: Strike = {wind:.064,active:.095,recover:.135,reach:69,damage:12,height:62,style:'light',motion:'jab'}
const chain: Strike[] = [jab,{...jab,wind:.077,reach:80,damage:15,motion:'hook'},{...jab,wind:.092,reach:94,damage:19,recover:.17,motion:'finish'}]
const heavy: Strike = {wind:.185,active:.13,recover:.235,reach:111,damage:30,height:73,style:'heavy',motion:'heavy'}
const enemyStrike: Record<EnemyKind, Strike> = {
  scout:{wind:.55,active:.13,recover:.54,reach:68,damage:12,height:67,style:'slash'},
  runner:{wind:.31,active:.18,recover:.56,reach:67,damage:12,height:60,style:'rush'},
  armored:{wind:.69,active:.15,recover:.86,reach:92,damage:19,height:75,style:'slam'},
  warden:{wind:.44,active:.18,recover:.57,reach:98,damage:18,height:78,style:'slash'},
  signal:{wind:.49,active:.16,recover:.57,reach:107,damage:19,height:89,style:'slash'},
}
const stats: Record<EnemyKind, [number,number,number,number]> = {
  scout:[32,121,16,57], runner:[36,216,15,57], armored:[61,108,20,66],
  warden:[115,169,23,81], signal:[190,182,27,93],
}
export type Attack = { move: Strike; age: number; hit: Set<number> }
export type Fighter = {
  id: number; kind: EnemyKind | 'player'; x: number; y: number; vy: number; dir: number
  hp: number; max: number; width: number; height: number; grounded: boolean; walk: number
  gait: number; gaitBlend: number; gaitDir: number; gaitSpeed: number; landing: number; push: number
  reaction?: {kind:'light'|'heavy'|'break';left:number;duration:number;dir:number}
  attack?: Attack; stun: number; invuln: number; shield: number; cycle: number; idle: number
}
type Spark = {x:number;y:number;life:number;duration:number;kind:'light'|'heavy'|'parry'|'dust';dir:number}
export function fighter(kind: Fighter['kind'], id: number, x: number, y: number): Fighter {
  const [hp,,width,height] = kind === 'player' ? [100,0,16,63] : stats[kind]
  return {id,kind,x,y,vy:0,dir:1,hp,max:hp,width,height,grounded:false,walk:0,gait:0,gaitBlend:0,gaitDir:1,gaitSpeed:0,landing:0,push:0,stun:0,invuln:0,shield:0,cycle:0,idle:0}
}

export class Run {
  level
  player: Fighter
  enemies: Fighter[] = []
  clock = 0
  elapsed: number
  score: number
  wave: number
  checkpoint: number
  engaged = false
  training: number
  outcome: 'play' | 'dead' | 'clear' = 'play'
  notice = ''
  noticeTime = 0
  dash = 0
  guard = 0
  guarding = false
  sparks: Spark[] = []
  freeze = 0
  shake = 0
  private dashCooldown = 0
  private combo = 0
  private comboTime = 0
  private attackBuffer = 0
  private bufferedAttack?: 'light' | 'heavy'
  private dashBuffer = 0
  private coyote = 0
  private jumpWindow = 0
  private hazardTime = 0
  private nextId = 1
  private entryScore: number
  private waveScore: number

  constructor(readonly index: number, checkpoint: number, elapsed: number, score: number, private sound: (s: Sound) => void) {
    this.level = levels[index]
    this.wave = this.checkpoint = checkpoint
    this.elapsed = elapsed
    this.score = this.entryScore = this.waveScore = score
    this.training = index === 0 ? 0 : 5
    const x = checkpoint > 0 || this.level.waves[checkpoint]?.checkpoint ? this.level.waves[checkpoint].gate - 88 : 125
    this.player = fighter('player',0,x,447)
    this.player.grounded = true
    this.say(this.level.title,1.8)
  }

  retry() { return new Run(this.index,this.checkpoint,this.elapsed,this.waveScore,this.sound) }
  get nextScore() { return this.score + Math.round(this.player.hp * 3) + 250 }
  get checkpointScore() { return this.checkpoint ? this.waveScore : this.entryScore }
  get boss() { return this.enemies.find(e => e.hp > 0 && (e.kind === 'warden' || e.kind === 'signal')) }
  phase(e: Fighter) { return e.kind === 'signal' ? e.hp > 130 ? 1 : e.hp > 64 ? 2 : 3 : 1 }

  say(message: string, duration = 4.0) { this.notice = message; this.noticeTime = duration }

  hazardPhase(offset: number) {
    const t = (this.clock + offset) % 3.35
    return t < .86 ? 'warn' : t < 1.60 ? 'active' : 'off'
  }

  step(dt: number, input: Input) {
    if (this.outcome !== 'play') return
    this.elapsed += dt
    this.shake = Math.max(0,this.shake-dt)
    this.freeze -= dt
    if (this.freeze > 0) return
    this.clock += dt
    this.noticeTime -= dt
    this.hazardTime -= dt
    this.sparks = this.sparks.filter(s => (s.life -= dt) > 0)
    const p = this.player
    this.updatePlayer(dt,input)
    const nextWave = this.level.waves[this.wave]
    if (this.training === 5 && !this.engaged && nextWave && p.x >= nextWave.gate - 30) {
      if (nextWave.checkpoint) {
        this.checkpoint = this.wave
        this.waveScore = this.score
        p.hp = 100
      }
      this.engaged = true
      this.enemies = nextWave.enemies.map(([kind,x]) => fighter(kind,this.nextId++,x,447))
      for (const enemy of this.enemies) if (enemy.kind === 'armored') enemy.shield = .9
      this.say(nextWave.intro,5)
      this.sound('warn')
    }
    const barrier = this.engaged ? Math.min(this.level.width - 20,Math.max(...nextWave.enemies.map(([,x])=>x)) + 250) : this.level.width - 15
    this.move(p,dt,this.training < 5 ? 640 : barrier)
    if (this.training < 5) {
      const checks = [p.x > 195,!p.grounded && p.vy < 0,p.attack?.move.style === 'light',p.attack?.move.style === 'heavy',this.guarding]
      if (checks[this.training]) this.training++
    }
    this.resolve(p,this.enemies)
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        if (e.reaction) {
          this.advance(e,dt)
          this.move(e,dt,barrier)
        }
        continue
      }
      this.updateEnemy(e,dt)
      this.move(e,dt,barrier)
      this.resolve(e,[p])
      if (e.y > 570) { e.hp = 0; this.score += 50 }
    }
    if (this.engaged && this.enemies.every(e => e.hp <= 0)) {
      this.wave++
      this.engaged = false
      p.hp = Math.min(100,p.hp + 22)
      this.say('الطريق مفتوح · استعدت جزءًا من صحتك')
      this.sound('clear')
    }
    for (const hazard of this.level.hazards) {
      const inZone = p.x + p.width > hazard.start && p.x - p.width < hazard.end
      if (this.hazardTime <= 0 && inZone && this.hazardPhase(hazard.offset) === 'active' &&
          (hazard.type === 'press' ? p.y > 230 : p.y > 413) && p.invuln <= 0) {
        this.hazardTime = .65
        this.hurt(p,17,0)
      }
    }
    if (p.y > 555 || p.hp <= 0) {
      p.hp = 0
      this.outcome = 'dead'
    } else if (p.x >= this.level.width - 63 && this.wave === this.level.waves.length) {
      this.outcome = 'clear'
      this.sound('clear')
    }
  }

  private start(f: Fighter, move: Strike) { f.attack = {move,age:0,hit:new Set()} }

  private advance(f: Fighter, dt: number) {
    f.stun -= dt
    f.invuln -= dt
    f.shield -= dt
    f.idle -= dt
    f.landing = Math.max(0,f.landing-dt)
    if (f.reaction && (f.reaction.left -= dt) <= 0) f.reaction = undefined
    if (!f.attack) return
    const a = f.attack
    a.age += dt
    if (a.age >= a.move.wind + a.move.active + a.move.recover) f.attack = undefined
  }

  private updatePlayer(dt: number, input: Input) {
    const p = this.player
    this.advance(p,dt)
    this.dash -= dt
    this.dashCooldown -= dt
    this.guard -= dt
    this.comboTime -= dt
    this.jumpWindow -= dt
    this.attackBuffer -= dt
    this.dashBuffer -= dt
    this.coyote = p.grounded ? .10 : this.coyote - dt
    const direction = Number(input.down('right')) - Number(input.down('left'))
    const light = input.consume('light')
    const strong = input.consume('heavy')
    if (light || strong) {
      this.bufferedAttack = strong ? 'heavy' : 'light'
      this.attackBuffer = .16
    }
    if (input.consume('dash')) this.dashBuffer = .14
    if (input.consume('jump')) this.jumpWindow = .16

    const guardTap = input.consume('guard')
    const guarding = guardTap || input.down('guard')
    const ready = p.stun <= 0 && this.dash <= 0
    const canCancel = !p.attack || p.attack.age >= p.attack.move.wind + p.attack.move.active
    if (ready && canCancel && direction) p.dir = direction
    if (guarding && (guardTap || !this.guarding) && ready && canCancel) {
      p.attack = undefined
      this.guard = .115
    }
    this.guarding = guarding
    if (ready && canCancel && this.dashBuffer > 0 && this.dashCooldown <= 0) {
      p.attack = undefined
      this.attackBuffer = 0
      this.dashBuffer = 0
      this.dash = .178
      this.dashCooldown = .47
      p.invuln = .178
      p.vy = Math.min(p.vy,0)
      this.sound('dash')
    } else if (ready && !p.attack && !guarding && (this.attackBuffer > 0 || input.down('light'))) {
      if (this.attackBuffer > 0 && this.bufferedAttack === 'heavy') {
        this.start(p,heavy)
        this.comboTime = 0
      } else {
        this.combo = this.comboTime > 0 ? (this.combo + 1) % chain.length : 0
        this.start(p,chain[this.combo])
        this.comboTime = .59
      }
      this.attackBuffer = 0
      this.sound('swing')
    }
    if (ready && this.coyote > 0 && this.jumpWindow > 0 && !guarding) {
      p.vy = -605
      p.grounded = false
      this.coyote = 0
      this.jumpWindow = 0
      this.sound('jump')
    }
    const speed = guarding ? 144 : p.attack ? 158 : 342
    const attack = p.attack
    const stepIn = attack?.move.motion==='finish' && attack.age >= attack.move.wind &&
      attack.age < attack.move.wind+attack.move.active*.75
    p.walk = this.dash > 0 ? p.dir * 860 : p.stun > 0 ? 0 : stepIn ? p.dir*170 : direction*speed
  }

  private updateEnemy(e: Fighter, dt: number) {
    const previous = e.attack
    this.advance(e,dt)
    if (previous && !e.attack) {
      e.idle = e.kind === 'runner' ? .25 : .38
      if (e.kind === 'armored') e.shield = 1.05
    }
    const p = this.player
    const distance = Math.abs(p.x-e.x)
    e.walk = 0
    if (e.stun > 0) return
    if (e.attack) {
      const a = e.attack
      if (a.age >= a.move.wind && a.age < a.move.wind + a.move.active && ['rush','sweep'].includes(a.move.style)) {
        e.walk = e.dir * (a.move.style === 'rush' ? 490 : 320)
      }
      return
    }
    e.dir = p.x >= e.x ? 1 : -1
    const kind = e.kind as EnemyKind
    if (e.idle > 0) return
    const base = enemyStrike[kind]
    let move = base
    if (kind === 'warden' && e.cycle % 2) move = {...base,wind:.64,active:.23,reach:135,style:'sweep',height:40}
    if (kind === 'signal' && this.phase(e) === 2) move = {...base,wind:.65,active:.22,reach:170,style:'beam',height:37}
    if (kind === 'signal' && this.phase(e) === 3) {
      move = e.cycle % 2 ? {...base,wind:.40,active:.21,reach:105,style:'rush'} : {...base,wind:.72,reach:145,style:'slam',height:110}
    }
    if (distance <= move.reach + (move.style === 'rush' ? 58 : -8) && Math.abs(e.y-p.y) < 117) {
      if (kind === 'armored' && e.cycle === 0) e.shield = .34
      e.cycle++
      this.start(e,move)
      this.sound('warn')
    } else {
      e.walk = e.dir * stats[kind][1]
      const next = e.x + e.dir * (e.width + 9)
      if (e.grounded && !this.level.platforms.some(surface => next >= surface.start && next <= surface.end && surface.y <= e.y + 9)) e.walk = 0
    }
  }

  private move(f: Fighter, dt: number, limit: number) {
    const beforeX = f.x
    const wasGrounded = f.grounded
    f.x = Math.min(limit,Math.max(17,f.x+(f.walk+f.push)*dt))
    f.push *= Math.exp(-dt*9)
    const oldY = f.y
    f.vy += (f.id === 0 && this.dash > 0 ? 150 : 1500) * dt
    f.y += f.vy * dt
    f.grounded = false
    const landing = f.vy < 0 ? undefined : this.level.platforms.filter(s =>
      f.x + 9 > s.start && f.x - 9 < s.end && oldY <= s.y && f.y >= s.y
    ).sort((a,b)=>a.y-b.y)[0]
    if (landing) {
      if (!wasGrounded && f.vy > 135) {
        f.landing = .19
        this.dust(f.x,landing.y,Math.sign(f.walk) || f.dir)
      }
      f.y = landing.y
      f.vy = 0
      f.grounded = true
    }

    const dx=f.x-beforeX
    const speed=f.grounded && f.walk && f.stun <= 0 ? dx/dt : 0
    const direction=Math.sign(speed)*f.dir
    if (Math.abs(f.gaitSpeed)>170 && (Math.abs(speed)<20 || Math.sign(f.gaitSpeed)!==Math.sign(speed)) && wasGrounded && f.grounded) {
      this.dust(f.x+Math.sign(f.gaitSpeed)*10,f.y,-Math.sign(f.gaitSpeed))
    }
    if (direction && direction!==f.gaitDir) {
      f.gaitDir=direction
      f.gait=.25
    }
    f.gaitSpeed=speed
    f.gait=(f.gait+Math.abs(speed)*dt/(strideLength*f.height/63))%1
    const blendTarget=Math.abs(speed)>12 ? 1 : 0
    f.gaitBlend += Math.max(-dt*12,Math.min(dt*12,blendTarget-f.gaitBlend))
  }

  private dust(x:number,y:number,dir:number) {
    const duration=.24
    this.sparks.push({x,y,dir,kind:'dust',duration,life:duration})
  }

  private resolve(source: Fighter, targets: Fighter[]) {
    const a = source.attack
    if (!a || a.age < a.move.wind || a.age >= a.move.wind + a.move.active) return
    for (const target of targets) {
      if (a.hit.has(target.id) || target.hp <= 0 || target.invuln > 0) continue
      const offset = (target.x - source.x) * source.dir
      if (offset + target.width < 4 || offset - target.width > a.move.reach ||
          target.y < source.y - a.move.height || target.y - target.height > source.y - 4) continue
      a.hit.add(target.id)
      const wrist = strikePose(source,a).hand
      const contactX = source.x+source.dir*Math.max(4,offset-target.width)
      const top = Math.max(target.y-target.height,source.y-a.move.height)
      const bottom = Math.min(target.y,source.y-4)
      const contactY = Math.max(top,Math.min(bottom,source.y+wrist.y*source.height/63))
      const frontal = (source.x - target.x) * target.dir >= -3
      if (target.id === 0 && frontal && this.guarding && !target.attack && target.stun <= 0) {
        if (this.guard > 0) {
          source.stun = .68
          source.attack = undefined
          source.shield = 0
          target.hp = Math.min(100,target.hp + 6)
          this.score += 100
          this.say('صدّ مثالي! +١٠٠ · استعدت ٦ صحة',2.1)
          this.impact(contactX,contactY,-source.dir,'parry')
        } else {
          this.hurt(target,Math.ceil(a.move.damage * .24),source.dir,.12,'light',contactX,contactY)
        }
        continue
      }
      if (target.kind === 'armored' && frontal && target.shield > 0) {
        if (a.move.style !== 'heavy') { this.impact(contactX,contactY,source.dir,'impact'); continue }
        target.shield = 0
        this.score += 60
        this.say('كسر الدفاع! +٦٠',2.1)
        this.hurt(target,a.move.damage,source.dir,.70,'break',contactX,contactY)
        continue
      }
      const heavy = a.move.style==='heavy' || a.move.style==='slam'
      const finish = a.move.motion==='finish'
      this.hurt(target,a.move.damage,source.dir,heavy ? .36 : finish ? .24 : .15,heavy || finish ? 'heavy' : 'light',contactX,contactY)

    }
  }

  private hurt(target: Fighter, amount: number, direction: number, stun = .23,
    kind: 'light'|'heavy'|'break' = 'heavy', x = target.x, y = target.y-target.height*.60) {
    const oldPhase = this.phase(target)
    target.hp = Math.max(0,target.hp-amount)
    target.invuln = target.id === 0 ? .42 : .095
    target.stun = stun
    target.walk = 0
    target.push = direction*(kind==='light' ? 78 : kind==='break' ? 165 : 285)
    const reactionTime = target.hp === 0 ? Math.max(.29,stun) : stun
    target.reaction = {kind,dir:direction,left:reactionTime,duration:reactionTime}
    if (target.hp === 0 || (target.kind !== 'signal' && target.kind !== 'warden') || stun >= .68) target.attack = undefined
    if (target.id === 0) this.attackBuffer = 0
    if (target.kind === 'signal' && target.hp > 0 && this.phase(target) !== oldPhase) {
      target.attack = undefined
      target.stun = .82
      this.say(this.phase(target) === 2 ? 'المرحلة الثانية · اقفز فوق نبضة الإشارة.' : 'المرحلة الثالثة · انقضاض وصاعقة بالتناوب.',4)
    }
    if (target.hp === 0 && target.id !== 0) this.score += target.kind === 'signal' ? 1100 : target.kind === 'warden' ? 650 : 150
    this.impact(x,y,direction,kind==='light' ? 'impact' : kind==='break' || amount>=25 ? 'heavy' : 'impact',kind!=='light' && (amount>=25 || kind==='break'))
  }

  private impact(x:number,y:number,dir:number,sound:Sound,strong=sound==='parry') {
    this.freeze = strong ? .048 : .025
    this.shake = strong ? .15 : .065
    const kind = sound === 'parry' ? 'parry' : strong ? 'heavy' : 'light'
    const duration = strong ? .38 : .24
    this.sparks.push({x,y,dir,life:duration,duration,kind})
    this.sound(sound)
  }
}
