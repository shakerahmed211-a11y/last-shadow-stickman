import Phaser from 'phaser'
import { levels, type Level } from './levels'
import type { Fighter, Run } from './combat'

export const WIDTH = 960
export const HEIGHT = 540
const n = (seed: number) => Math.abs(Math.sin(seed * 78.23 + 3.7) * 43758.5453) % 1

export class Art {
  private scenery: Phaser.GameObjects.Graphics
  private field: Phaser.GameObjects.Graphics
  private camera = 0
  private width = WIDTH
  private previous?: Run
  private skylineKey = ''
  constructor(scene: Phaser.Scene) {
    this.scenery = scene.add.graphics()
    this.field = scene.add.graphics()
  }

  resize(width: number) {
    this.width = width
    this.skylineKey = ''
  }

  draw(run: Run | undefined, time: number, reduced: boolean, shake: number) {
    const level = run?.level ?? levels[0]
    if (run !== this.previous) {
      this.previous = run
      this.camera = run ? Math.max(0,run.player.x-this.width*.38) : 0
    }
    if (run) this.camera = Math.max(0,Math.min(level.width-this.width,run.player.x-this.width*.38))
    const x = this.camera
    const backdropTime = reduced ? 0 : time
    const key = [run?.index ?? -1,Math.round(x/2),Math.floor(backdropTime*18)].join('/')
    if (key !== this.skylineKey) {
      this.skylineKey = key
      this.drawScenery(level,run?.index ?? -1,x,backdropTime)
    }
    const g = this.field.clear()
    const j = run && !reduced ? Math.sin(time*130)*run.shake*32*shake : 0
    g.setPosition(j, j*.35)
    if (!run) return
    this.drawTerrain(run,x)
    for (const enemy of run.enemies) if (enemy.hp > 0) this.drawFighter(enemy,x,run.clock)
    if (!reduced && run.dash > 0) {
      for (let i = 3; i > 0; i--) this.drawFighter(run.player,x+run.player.dir*i*18,run.clock,.11+i*.025)
    }
    this.drawFighter(run.player,x,run.clock,1,run.guarding,run.dash > 0,this.field,run.guard > 0,reduced)
    for (const spark of run.sparks) {
      const age = 1-spark.life/spark.duration
      const opacity = 1-age
      const heavy = spark.kind === 'heavy'
      const color = spark.kind === 'parry' ? 0x8cf4ff : heavy ? 0xffab62 : 0x9dffe6
      const px = spark.x-x, py = spark.y
      g.fillStyle(color,opacity*.18).fillCircle(px,py,reduced ? 12 : 9+age*35)
      g.fillStyle(0xf3ffff,opacity*.82).fillCircle(px,py,reduced ? 3 : 3+opacity*6)
      if (!reduced) {
        g.lineStyle(heavy ? 3 : 1.5,color,opacity*.56)
          .strokeEllipse(px,py,16+age*(heavy?151:92),10+age*75)
      }
      for (let i=0;i<(reduced?4:heavy?19:12);i++) {
        const theta = i*2.399
        const length = 7+age*(25+n(i)*54)
        const dx = Math.cos(theta), dy = Math.sin(theta)
        const drift = reduced ? 0 : spark.dir*age*29
        g.lineStyle(1+n(i+34)*2.4,i%3===0 ? 0xf6ffff : color,opacity)
          .lineBetween(px+dx*length+drift,py+dy*length,px+dx*(length+9+opacity*13)+drift,py+dy*(length+9+opacity*13))
      }
    }
  }

  private drawScenery(level: Level,index: number,camera: number,time: number) {
    const g = this.scenery.clear()
    const low = Phaser.Display.Color.IntegerToColor(0x090e21)
    const high = Phaser.Display.Color.IntegerToColor(level.sky)
    for (let y=0;y<HEIGHT;y+=9) {
      const {r, g:green, b} = Phaser.Display.Color.Interpolate.ColorWithColor(low,high,HEIGHT,y)
      g.fillStyle(Phaser.Display.Color.GetColor(r,green,b)).fillRect(0,y,this.width,9)
    }
    const sun = this.width * (index === -1 ? .28 : .76)
    for (let i=16;i>0;i--) {
      g.fillStyle(level.color,.023)
      g.fillCircle(sun,174,55+i*8)
    }
    g.lineStyle(1.5,level.color,.44).strokeCircle(sun,174,53)
    g.lineStyle(1,level.color,.14).strokeCircle(sun,174,61)
    for (let layer=0;layer<3;layer++) {
      const spacing = [79,101,135][layer]
      const parallax = camera*[.13,.25,.43][layer]
      const first = Math.floor(parallax/spacing)-1
      for (let i=first;i<first+this.width/spacing+3;i++) {
        const seed = 9+i*11+layer*113+index*230
        const x = i*spacing-parallax
        const w = spacing*(.66+n(seed)*.33)
        const y = 365-layer*18-n(seed+2)*(121+layer*40)
        g.fillStyle([0x1a2540,0x101a31,0x0a1226][layer]).fillRect(x,y,w,210)
        g.lineStyle(1,level.color,.13+layer*.045).lineBetween(x,y,x+w,y)
        if (n(seed+6)>.55) {
          g.lineStyle(2,0x39475d,.75).lineBetween(x+w*.55,y-28,x+w*.55,y)
          g.fillStyle(level.color,.5).fillCircle(x+w*.55,y-29,2)
        }
        for (let col=10;col<w-8;col+=13) for (let row=13;row<422-y;row+=13) {
          if (n(seed+col*31+row*3)>.67) g.fillStyle(level.color,.12+n(seed+row)*.33).fillRect(x+col,y+row,4,2)
        }
      }
    }
    if (index === 1 || index === 2) {
      for (let i=-1;i<11;i++) {
        const x = i*146 - (camera*.58)%146
        g.fillStyle(0x0c1225,.94).fillRect(x,104,17,348)
        g.lineStyle(1,level.color,.27).lineBetween(x+17,104,x+17,446)
        g.fillStyle(level.color,.5).fillRect(x+3,125,11,3)
      }
      g.fillStyle(0x101525).fillRect(0,87,this.width,22)
      g.lineStyle(2,level.color,.32).lineBetween(0,110,this.width,110)
    }
    if (index === 4) {
      const x = this.width*.63-camera*.30
      g.lineStyle(2,level.color,.47).strokeTriangle(x,102,x-113,444,x+113,444)
      for (let y=160;y<440;y+=31) {
        const w=(y-102)*.33
        g.lineStyle(2,level.color,.27).lineBetween(x-w,y,x+w,y)
      }
      g.fillStyle(level.color,.85).fillCircle(x,102,6)
    }
    for (let i=0;i<55;i++) {
      const x = (n(i)*this.width+time*(45+n(i+6)*65))%this.width
      const y = (n(i+87)*HEIGHT+time*160)%HEIGHT
      g.lineStyle(1,level.color,.11+n(i+9)*.14).lineBetween(x,y,x-8,y-17)
    }
    if (index === -1) {
      g.fillStyle(0x0a1124).fillRect(0,430,this.width,110)
      g.lineStyle(1,level.color,.62).lineBetween(0,430,this.width,430)
      for (let i=-12;i<=12;i++) g.lineStyle(1,level.color,.13).lineBetween(sun+i*32,430,sun+i*80,540)
      for (const y of [442,460,487,526]) g.lineStyle(1,level.color,.16).lineBetween(0,y,this.width,y)
      const hero = {kind:'player',x:sun,y:428,dir:1,height:143,walk:0} as Fighter
      this.drawFighter(hero,0,time,1,false,false,g)
    }
  }

  private drawTerrain(run: Run,camera: number) {
    const g = this.field, color = run.level.color
    for (const p of run.level.platforms) {
      const x=p.start-camera, w=p.end-p.start
      g.fillStyle(0x0b1326).fillRect(x,p.y,w,p.y === 447 ? 95 : 17)
      g.fillStyle(color,.16).fillRect(x,p.y+3,w,8)
      g.fillStyle(color,.08).fillRect(x,p.y+11,w,13)
      if (p.y === 447) {
        const left=Math.max(0,x), right=Math.min(this.width,x+w)
        for (const row of [21,35,55,81]) {
          g.lineStyle(1,color,.10).lineBetween(left,p.y+row,right,p.y+row)
        }
      }
      g.lineStyle(2,color,.73).lineBetween(x,p.y,x+w,p.y)
      for (let d=10;d<w;d+=42) if (x+d > -10 && x+d < this.width) {
        g.lineStyle(1,color,.17).lineBetween(x+d,p.y+7,x+d-5,p.y+14)
      }
    }
    for (const h of run.level.hazards) {
      const x=h.start-camera, w=h.end-h.start, phase=run.hazardPhase(h.offset)
      const hot=phase==='active' ? 0xff526f : 0xffcd63
      g.fillStyle(hot,phase==='off' ? .10 : .27).fillRect(x,421,w,26)
      if (h.type==='press') {
        const bottom = phase==='active' ? 447 : phase==='warn' ? 225 : 184
        g.lineStyle(1,hot,.34).strokeRect(x,135,w,311)
        g.fillStyle(0x202c42).fillRect(x+3,135,w-6,bottom-135)
        g.fillStyle(hot,phase==='off'?.25:.72).fillRect(x+3,bottom-10,w-6,8)
      } else if (phase!=='off') {
        for (let i=0;i<w;i+=12) g.lineStyle(2,hot,.68).lineBetween(x+i,447,x+i+7,phase==='active'?414:435)
      }
    }
    const exit=run.level.width-camera-50
    const unlocked=run.wave>=run.level.waves.length
    g.fillStyle(unlocked?color:0xff527b,.14).fillRect(exit-25,316,51,131)
    g.lineStyle(2,unlocked?color:0xff527b,.75).strokeRect(exit-25,316,51,130)
    g.lineBetween(exit-8,370,exit+6,383).lineBetween(exit+6,383,exit-8,396)
    if (run.engaged) {
      const wave=run.level.waves[run.wave]
      const x=Math.min(run.level.width-20,Math.max(...wave.enemies.map(([,e])=>e))+250)-camera
      g.fillStyle(0xff4b83,.12).fillRect(x-9,284,18,163)
      g.lineStyle(2,0xff4b83,.6).lineBetween(x,289,x,447)
    }
  }

  private drawFighter(f: Fighter,camera: number,time: number,alpha=1,parry=false,dashing=false,g=this.field,perfect=false,reduced=false) {
    const x=f.x-camera, y=f.y, scale=f.height/63, dir=f.dir
    const player=f.kind==='player'
    const color=player ? 0x9effef : f.kind==='runner' ? 0xffba66 : f.kind==='armored' ? 0xeba4ff : 0xff7397
    const a=f.attack
    const wind=!!a && a.age<a.move.wind
    const active=!!a && a.age>=a.move.wind && a.age<a.move.wind+a.move.active
    const stride=Math.abs(f.walk)>5 ? Math.sin(time*19)*13 : 4
    const lean=dashing ? 17 : active ? 12 : wind ? -6 : 0
    const arm=active ? 27 : wind ? -17 : 12
    const segments = [
      [0,-22,-stride-7,0],[0,-22,stride+7,0],
      [0,-22,lean,-44],[lean,-42,lean+arm,-36],[lean,-42,lean-13,-34],
    ]
    if (a && active && player) {
      const progress = (a.age-a.move.wind)/a.move.active
      const strong = a.move.style === 'heavy'
      const sweep = (strong ? 1.4 : .9)*Math.PI
      const lead = -Math.PI*.72 + progress*sweep
      const opacity = (1-progress*.75)*alpha
      const radius = a.move.reach*(strong ? .82 : .88)
      const cy = y-(strong ? 32 : 34)
      const cx = x-dir*8
      const arc = (weight: number, tint: number, brightness: number) => {
        g.lineStyle(weight,tint,opacity*brightness)
        g.beginPath()
        for (let i=0;i<=12;i++) {
          const at = lead - (strong ? 1.60 : 1.17)*(1-i/12)
          const px = cx + dir*Math.cos(at)*radius
          const py = cy + Math.sin(at)*radius*.52
          if (i===0) g.moveTo(px,py)
          else g.lineTo(px,py)
        }
        g.strokePath()
      }
      if (!reduced) arc(strong ? 21 : 13,strong ? 0xfab052 : 0x42eac7,.16)
      arc(strong ? 7 : 4,strong ? 0xffba70 : color,.7)
      arc(1.7,0xf5ffff,.93)
    }
    if (a && !player && (wind || active)) {
      const left=dir>0 ? x : x-a.move.reach
      g.fillStyle(wind?0xffbd60:color,(wind?.10:.18)*alpha).fillRect(left,y-a.move.height,a.move.reach,a.move.height-4)
      g.lineStyle(wind?1:2,wind?0xffbd60:color,.67*alpha).lineBetween(left,y-a.move.height,left+a.move.reach,y-a.move.height)
    }
    g.fillStyle(0x040814,.55*alpha).fillEllipse(x,y+1,42*scale,9*scale)
    for (const [x1,y1,x2,y2] of segments) {
      g.lineStyle(7*scale,0x070c1c,alpha).lineBetween(x+x1*dir*scale,y+y1*scale,x+x2*dir*scale,y+y2*scale)
      g.lineStyle(3*scale,color,alpha).lineBetween(x+x1*dir*scale,y+y1*scale,x+x2*dir*scale,y+y2*scale)
    }
    const head=x+lean*dir*scale
    g.fillStyle(0x0b1325,alpha).fillCircle(head,y-53*scale,10*scale)
    g.lineStyle(2*scale,color,alpha).strokeCircle(head,y-53*scale,10*scale)
    g.lineStyle(2*scale,0xecfffe,alpha).lineBetween(head,y-54*scale,head+8*dir*scale,y-54*scale)
    if (player) {
      g.lineStyle(2*scale,color,.68*alpha).lineBetween(x+lean*dir*scale,y-43*scale,x-(15+Math.abs(stride))*dir*scale,y-35*scale)
    }
    if (parry || f.shield > 0) {
      g.lineStyle(2,parry?0xb7fff1:0xd2a8ff,perfect ? 1 : .66).strokeEllipse(x+dir*9,y-31*scale,39*scale,55*scale)
    }
    if (wind && !player) {
      g.fillStyle(0xffce78).fillCircle(head,y-72*scale,3.5)
      g.lineStyle(1,0xffce78,.65).strokeCircle(head,y-72*scale,7)
    }
    if (!player && f.kind!=='warden' && f.kind!=='signal') {
      g.fillStyle(0x101627).fillRect(x-19,y-74,38,3)
      g.fillStyle(color).fillRect(x-19,y-74,38*f.hp/f.max,3)
    }
  }
}
