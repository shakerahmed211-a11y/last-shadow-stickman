import type { Attack, Fighter } from './combat'

type Point = { x:number; y:number }
const point = (x:number,y:number): Point => ({x,y})
const mix = (a:number,b:number,t:number) => a+(b-a)*t
const blend = (a:Point,b:Point,t:number) => point(mix(a.x,b.x,t),mix(a.y,b.y,t))
const clamp = (t:number) => Math.max(0,Math.min(1,t))
const smooth = (t:number) => { const u=clamp(t); return u*u*(3-2*u) }

export const strideLength = 100
export const recovery = (a:Attack) =>
  a.move.recover+a.fatigue+(a.move.motion==='heavy' && a.hit.size===0 ? .11 : 0)
type StrikePose = { hand:Point; lean:number; drop:number }
const rest: StrikePose = {hand:point(14,-26),lean:0,drop:0}

// The same wrist path drives the fighter drawing, the trail, and the contact height.
export function strikePose(f: Fighter,a: Attack,age=a.age): StrikePose {
  const motion = a.move.motion
  const heavy = motion==='heavy' || a.move.style==='slam'
  const hook = motion==='hook' || a.move.style==='sweep'
  const finish = motion==='finish'
  const reach=Math.min(a.move.reach/(f.height/63),heavy?73:finish?66:hook?60:52)
  const wind: StrikePose = {
    hand:point(heavy?-22:hook?-19:-8,heavy?-66:hook?-33:-39),
    lean:heavy?-14:-7,drop:heavy?3:0,
  }
  const contact: StrikePose = {
    hand:point(reach-5,heavy?-31:hook?-37:finish?-28:-39),
    lean:heavy?28:finish?24:hook?17:13,drop:heavy?5:finish?3:0,
  }
  const through: StrikePose = {
    hand:point(reach*(heavy?.66:hook?.57:finish?.76:.94),heavy?-14:hook?-22:finish?-22:-39),
    lean:contact.lean+3,drop:contact.drop+2,
  }
  const between = (from:StrikePose,to:StrikePose,t:number): StrikePose => ({
    hand:blend(from.hand,to.hand,t),lean:mix(from.lean,to.lean,t),drop:mix(from.drop,to.drop,t),
  })
  const {wind:prep,active} = a.move
  if (age < prep*.62) return between(rest,wind,smooth(age/(prep*.62)))
  if (age < prep) {
    const t=smooth((age-prep*.62)/(prep*.38))
    const pose=between(wind,contact,t)
    if (hook) pose.hand.y -= Math.sin(t*Math.PI)*17
    return pose
  }
  if (age < prep+active) return between(contact,through,smooth((age-prep)/active))
  return between(through,rest,smooth((age-prep-active)/recovery(a)))
}

function joint(start:Point,end:Point,upper:number,lower:number,bend:number): Point {
  const dx=end.x-start.x, dy=end.y-start.y, length=Math.hypot(dx,dy) || .01
  const extension=Math.max(1,length/(upper+lower-.05))
  const a=upper*extension, b=lower*extension
  const distance=Math.max(length,Math.abs(a-b)+.05)
  const along=(a*a-b*b+distance*distance)/(2*distance)
  const across=Math.sqrt(Math.max(0,a*a-along*along))*bend
  return point(start.x+(dx*along-dy*across)/length,start.y+(dy*along+dx*across)/length)
}

function foot(phase:number,offset:number,direction:number): Point {
  const cycle=((phase+offset)%1+1)%1
  if (cycle<.5) return point(direction*(25-cycle*strideLength),0)
  const swing=(cycle-.5)*2
  return point(direction*mix(-25,25,smooth(swing)),-Math.sin(Math.PI*swing)*13)
}

export function pose(f:Fighter, guarding:boolean, dashing:boolean,time=0) {
  const attack=f.attack ? strikePose(f,f.attack) : undefined
  const broken=f.reaction?.kind==='break'
  const reacting=f.reaction ? smooth(f.reaction.left/f.reaction.duration) : 0
  const hitHeight=f.reaction?.height ?? .65
  const recoil=broken ? reacting*15 : reacting*(f.reaction?.kind==='light'?8:17)
  const fatigue=clamp((40-f.stamina)/40)
  const breathing=Math.sin(time*(2.6+fatigue*3))*(.6+fatigue*2)
  const running=f.gaitBlend*(attack || guarding || dashing || reacting>.5 ? .25 : 1)
  const landing=1-clamp(f.landing/.19)
  const bend=9*(landing<.25 ? smooth(landing/.25) : 1-smooth((landing-.25)/.75))
  const legMotion=f.grounded ? running : 0
  const legs = [foot(f.gait,.5,f.gaitDir),foot(f.gait,0,f.gaitDir)]
  const pelvis=point(dashing ? 8 : (attack?.lean ?? 0)*.36,-34+running*3+bend+(attack?.drop ?? 0)+fatigue*4+breathing)
  const swing=Math.sin(f.gait*Math.PI*2)*running
  const lean=(attack?.lean ?? (dashing?19:4+9*running*f.gaitDir+fatigue*6))-recoil*f.dir*(f.reaction?.dir ?? 0)
  const chest=point(pelvis.x+lean*.67,pelvis.y-17+Math.abs(lean)*.13+reacting*(hitHeight<.72?7:2))
  const head=point(chest.x+lean*.28,chest.y-10)
  const frontShoulder=point(chest.x+(attack?lean*.32:3),chest.y+1)
  const backShoulder=point(chest.x-5,chest.y+3)
  let frontWrist=attack?.hand ?? point(12+12*swing,-25-5*Math.abs(swing)+bend)
  let backWrist=point(-10-12*swing,-26-4*Math.abs(swing)+bend)
  if (guarding && !attack) {
    frontWrist=point(23,-48+bend)
    backWrist=point(16,-39+bend)
  }
  if (broken) {
    frontWrist=blend(frontWrist,point(28,-26),reacting)
    backWrist=blend(backWrist,point(-29,-30),reacting)
  }
  const step = f.attack?.move.motion==='finish' ? 13*clamp((attack?.lean ?? 0)/24) : 0
  const feet = legs.map((leg,i)=>{
    const ankle=f.grounded ? blend(point(i?10+step:-10-step*.4,0),leg,legMotion) : point(i?16:-12,f.vy<0?(i?-10:-18):(i?-7:-10))
    const hip=point(pelvis.x+(i?2:-2),pelvis.y)
    return {hip,knee:joint(hip,ankle,20,18,-1),ankle}
  })
  return {
    pelvis,chest,head,feet,
    shoulders:[backShoulder,frontShoulder],
    elbows:[joint(backShoulder,backWrist,17,17,-1),joint(frontShoulder,frontWrist,19,18,1)],
    wrists:[backWrist,frontWrist],
  }
}
