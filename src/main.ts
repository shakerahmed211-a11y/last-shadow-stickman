import Phaser from 'phaser'
import { Art, HEIGHT, WIDTH } from './art'
import { Audio } from './audio'
import { Run } from './combat'
import { Controls } from './input'
import { levels } from './levels'
import { load, persist, type Checkpoint, type Result, type Save } from './save'
import './style.css'

function el<T extends HTMLElement = HTMLElement>(id: string): T { return document.getElementById(id) as T }
const overlay = el('overlay'), hud = el('hud')
const controls = new Controls(el('game'),()=>mode==='playing'), audio = new Audio()
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const coarse = matchMedia('(any-pointer: coarse)')
const touchUI = () => coarse.matches || controls.usesTouch
const save = load()
audio.muted = save.muted
let run: Run | undefined
let mode: 'menu' | 'playing' | 'pause' | 'settings' | 'select' | 'dead' | 'stage-clear' | 'victory' = 'menu'
let storyStart = 0
let savedWave = 0
let finishTime = 0
let finishScore = 0
const number = new Intl.NumberFormat('ar')
const timeText = (seconds: number) => [Math.floor(seconds/60),Math.floor(seconds%60)].map(v=>String(v).padStart(2,'0')).join(':')
const reduced = () => save.motion === 'reduce' || (save.motion === 'system' && motion.matches)
const keys = '<div class="keys"><span>حركة <kbd>A D / ← →</kbd></span><span>قفز <kbd>Space / ↑</kbd></span><span>خفيفة <kbd>J</kbd></span><span>قوية <kbd>I</kbd></span><span>صدّ <kbd>K</kbd></span><span>اندفاع <kbd>Shift / L</kbd></span><span>إيقاف <kbd>Esc</kbd></span></div>'
const gestures='<div class="keys"><span>يسار الساحة: اسحب يمينًا أو يسارًا للحركة</span><span>اسحب لأعلى للقفز</span><span>يمين الساحة: انقر لضربة خفيفة</span><span>اسحب لأسفل لضربة قوية</span><span>المس مطولًا للصدّ</span><span>اسحب أفقيًا للاندفاع</span></div>'
type Choice = [string, (() => void)?, boolean?]

function panel(content: string, choices: Choice[], center = true) {
  controls.clear()
  overlay.hidden = false
  overlay.classList.toggle('center',center)
  overlay.innerHTML = `<section class="panel">${content}<div class="menu"></div></section>`
  const menu = overlay.querySelector('.menu')!
  for (const [label, callback, primary] of choices) {
    const button = document.createElement('button')
    button.textContent = label
    button.disabled = !callback
    button.classList.toggle('primary',Boolean(primary))
    if (callback) button.addEventListener('click',callback)
    menu.append(button)
  }
}

function menu() {
  run = undefined
  mode = 'menu'
  hud.hidden = true
  controls.clear()
  const best = save.best ? `<p>أفضل نتيجة · ${number.format(save.best.score)} · <bdi>${timeText(save.best.time)}</bdi></p>` : ''
  panel(`<div class="eyebrow">لعبة قتال أركيد</div><h1>آخر ظل</h1><p>اعبر مدينة النيون. أسقط سيّد الإشارة.</p>${best}`,[
    ['ابدأ',()=>launch({stage:0,wave:0,time:0,score:0},0),true],
    ['استكمل',save.checkpoint ? ()=>launch(save.checkpoint!,save.checkpoint!.storyStart ?? 0) : undefined],
    ['اختيار المرحلة',select],['الإعدادات',()=>settings(menu)],
  ],false)
}

function select() {
  mode = 'select'
  panel('<h2>اختيار المرحلة</h2>',[
    ...levels.map((stage,i):Choice=>{
      const best = save.stageBest[i]
      return [`${number.format(i+1)} · ${stage.name}${i>save.unlocked?' · مقفلة':best?' · '+number.format(best.score):''}`,
        i>save.unlocked ? undefined : ()=>launch({stage:i,wave:0,time:0,score:0},i),false]
    }),
    ['القائمة الرئيسية',menu],
  ])
}

function settings(back: () => void) {
  mode = 'settings'
  panel(`<h2>الإعدادات</h2>
    <label class="setting">كتم الصوت <input id="mute" type="checkbox" ${save.muted?'checked':''}></label>
    <label class="setting">تقليل الحركة <select id="motion"><option value="system">إعداد الجهاز</option><option value="reduce">مفعّل</option><option value="full">متوقف</option></select></label>
    <label class="setting">اهتزاز الكاميرا <select id="shake"><option value="1">عادي</option><option value="0.4">خفيف</option><option value="0">متوقف</option></select></label>
`,[['رجوع',back,true]])
  el<HTMLInputElement>('mute').onchange = (event) => {
    save.muted = audio.muted = (event.target as HTMLInputElement).checked
    audio.unlock()
    persist(save)
  }
  const change = <K extends 'motion'|'shake'>(id:string,key:K,parse:(v:string)=>Save[K]) => {
    const field = el<HTMLSelectElement>(id)
    field.value = String(save[key])
    field.onchange = () => { save[key] = parse(field.value); persist(save) }
  }
  change('motion','motion',value=>value as Save['motion'])
  change('shake','shake',Number)
}

let stageStartTime = 0
let stageStartScore = 0
function launch(c: Checkpoint,start:number) {
  storyStart = start
  stageStartTime = c.time
  stageStartScore = c.score
  run = new Run(c.stage,c.wave,c.time,c.score,s=>audio.play(s))
  savedWave = c.wave
  save.checkpoint = {...c,storyStart:start}
  persist(save)
  play()
  renderHud(run)
}
function play() {
  mode = 'playing'
  audio.unlock()
  controls.clear()
  overlay.hidden = true
  hud.hidden = false
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

function pause() {
  if (mode !== 'playing') return
  mode = 'pause'
  controls.clear()
  panel(`<h2>إيقاف مؤقت</h2>${touchUI() ? gestures : keys}`,[
    ['متابعة',play,true],['الإعدادات',()=>settings(()=>{mode='playing';pause()})],['القائمة الرئيسية',menu],
  ])
}

function better(old: Result | undefined,newResult: Result) {
  return !old || newResult.score > old.score || newResult.score === old.score && newResult.time < old.time
}

function outcomes(r: Run) {
  if (r.outcome === 'dead') {
    mode = 'dead'
    controls.clear()
    panel('<h2>سقط الظل</h2><p>ترجع إلى آخر نقطة استئناف بصحة كاملة.</p>',[
      ['إعادة المحاولة',()=>{run=r.retry();play()},true],['القائمة الرئيسية',menu],
    ])
    return
  }
  finishTime = r.elapsed
  finishScore = r.nextScore
  const stageResult = {time:finishTime-stageStartTime,score:finishScore-stageStartScore}
  if (better(save.stageBest[r.index],stageResult)) save.stageBest[r.index] = stageResult
  const next = r.index + 1
  if (next < levels.length) {
    mode = 'stage-clear'
    save.unlocked = Math.max(save.unlocked,next)
    const checkpoint = {stage:next,wave:0,time:finishTime,score:finishScore,storyStart}
    save.checkpoint = checkpoint
    panel(`<h2>عبرت ${r.level.name}</h2><p>المرحلة التالية · ${levels[next].name}</p>`,[
      ['تابع اللعب',()=>launch(checkpoint,storyStart),true],['القائمة الرئيسية',menu],
    ])
  } else {
    mode = 'victory'
    delete save.checkpoint
    const result = {time:finishTime,score:finishScore}
    if (storyStart === 0 && better(save.best,result)) save.best = result
    panel(`<div class="eyebrow">انطفأت الإشارة</div><h2>نجا آخر ظل</h2><p>الوقت · <bdi>${timeText(finishTime)}</bdi><br>النتيجة · ${number.format(finishScore)}</p>`,[
      ['العب من جديد',()=>launch({stage:0,wave:0,time:0,score:0},0),true],['اختيار المرحلة',select],['القائمة الرئيسية',menu],
    ])
  }
  persist(save)
}

const touchTraining = [
  'الحركة · من يسار الساحة اسحب ناحية اليمين واثبت',
  'القفز · اسحب لأعلى',
  'الضربة الخفيفة · انقر يمين الساحة',
  'الضربة القوية · اسحب لأسفل يمين الساحة',
  'الصدّ · المس مطولًا يمين الساحة · السحب الأفقي للاندفاع',
]
const training = [
  'الحركة · امشِ إلى اليمين باستخدام D أو →',
  'القفز · اضغط Space أو ↑',
  'الضربة الخفيفة · اضغط J مطولًا لسلسلة من ثلاث ضربات',
  'الضربة القوية · اضغط I',
  'الصدّ · اضغط K قبيل الإصابة · الاندفاع Shift أو L',
]
function renderHud(r: Run) {
  const health = el<HTMLProgressElement>('hp')
  health.value = r.player.hp
  el<HTMLProgressElement>('stamina').value = r.player.stamina
  setText('hp-text',`${r.player.hp} / 100`)
  setText('stage',r.level.name)
  setText('objective',r.engaged ? 'اهزم الخصوم' : r.wave>=r.level.waves.length ? 'اتجه نحو المخرج' : 'تابع إلى اليمين')
  setText('notice',r.training < 5 ? (touchUI() ? touchTraining : training)[r.training] : r.noticeTime > 0 ? r.notice : '')
  const boss = r.boss
  el('boss').hidden = !boss
  if (!boss) return
  setText('boss-name',boss.kind === 'signal' ? 'سيّد الإشارة' : 'حارس السطح')
  setText('boss-phase',boss.kind==='signal' ? `${number.format(r.phase(boss))} / ٣` : '')
  const bar = el<HTMLProgressElement>('boss-hp')
  bar.max = boss.max
  bar.value = boss.hp
}
function setText(id:string,value:string) {
  const node = el(id)
  if (node.textContent !== value) node.textContent = value
}

class GameScene extends Phaser.Scene {
  private art!: Art
  private accumulator = 0
  private ambient = 0

  create() {
    this.art = new Art(this)
    const screen = el('screen')
    const resize = () => {
      const {clientWidth,clientHeight} = screen
      if (!clientWidth || !clientHeight) return
      const width = Math.max(1,Math.round(HEIGHT*clientWidth/clientHeight))
      if (this.scale.width === width) return
      this.scale.resize(width,HEIGHT)
      this.art.resize(width)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(screen)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>observer.disconnect())
    resize()
  }

  update(_time: number,delta: number) {
    const dt = Math.min(delta/1000,.05)
    if (mode === 'playing' && run) {
      this.accumulator += dt
      this.ambient += dt
      while (this.accumulator >= 1/120 && run.outcome === 'play') {
        run.step(1/120,controls)
        this.accumulator -= 1/120
      }
      if (run.checkpoint !== savedWave) {
        savedWave = run.checkpoint
        save.checkpoint = {stage:run.index,wave:savedWave,time:run.elapsed,score:run.checkpointScore,storyStart}
        persist(save)
      }
      renderHud(run)
      if (run.outcome !== 'play') outcomes(run)
    } else {
      this.accumulator = 0
      if (mode === 'menu') this.ambient += dt
    }
    this.art.draw(run,this.ambient,reduced(),save.shake)
  }
}

el('pause').addEventListener('click',pause)
window.addEventListener('keydown',event=>{
  if (event.code !== 'Escape' || event.repeat) return
  if (mode === 'playing') pause()
  else if (mode === 'pause') play()
})
function lostFocus() {
  controls.clear()
  if (mode === 'playing') pause()
}
window.addEventListener('blur',lostFocus)
document.addEventListener('visibilitychange',()=>{if (document.hidden) lostFocus()})
menu()
new Phaser.Game({type:Phaser.CANVAS,input:{keyboard:false,mouse:false,touch:false,gamepad:false},parent:'game',width:WIDTH,height:HEIGHT,backgroundColor:'#10182e',scene:GameScene,render:{antialias:true}})
