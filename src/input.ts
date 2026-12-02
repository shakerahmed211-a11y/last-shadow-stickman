const bindings = {
  left:['ArrowLeft','KeyA'], right:['ArrowRight','KeyD'], jump:['ArrowUp','KeyW','Space'],
  dash:['ShiftLeft','ShiftRight','KeyL'], guard:['KeyK'], light:['KeyJ'], heavy:['KeyI'],
  dashLeft:[] as string[], dashRight:[] as string[],
} satisfies Record<string,string[]>
export type Action = keyof typeof bindings

type Gesture = {
  id:number; x:number; y:number; started:number; axis:number
  swiped:boolean; jumped:boolean; tap:boolean; guarding:boolean
  timer?:number
}

export class Controls {
  private keys = new Set<string>()
  private presses = new Set<Action>()
  private movement?: Gesture
  private combat?: Gesture
  private touchMode = false
  private indicator: HTMLElement

  get usesTouch() { return this.touchMode }

  constructor(private root: HTMLElement, private playing: () => boolean) {
    this.indicator = document.createElement('div')
    this.indicator.className = 'gesture-marker'
    this.indicator.setAttribute('aria-hidden','true')
    this.indicator.hidden = true
    root.append(this.indicator)
    window.addEventListener('keydown', event => {
      const action = (Object.keys(bindings) as Action[]).find(key => bindings[key].includes(event.code))
      if (!action || !this.playing() ||
          (event.code==='Space' && document.activeElement instanceof HTMLButtonElement)) return
      event.preventDefault()
      if (!this.down(action) && !event.repeat) this.presses.add(action)
      this.keys.add(event.code)
      if (action==='left' || action==='right') this.touchMode = Boolean(this.movement)
    })
    window.addEventListener('keyup', event => this.keys.delete(event.code))
    root.addEventListener('pointerdown', this.begin)
    root.addEventListener('pointermove', this.move)
    root.addEventListener('pointerup', this.release)
    root.addEventListener('pointercancel', this.release)
    root.addEventListener('lostpointercapture', this.release)
    root.addEventListener('contextmenu', event => {
      if (this.playing()) event.preventDefault()
    })
  }

  private begin = (event: PointerEvent) => {
    if (!this.playing() || event.pointerType==='mouse') return
    const rect = this.root.getBoundingClientRect()
    const moveSide = event.clientX < rect.left+rect.width/2
    if (moveSide ? this.movement : this.combat) return
    event.preventDefault()
    this.root.setPointerCapture(event.pointerId)
    this.touchMode = true

    const gesture: Gesture = {
      id:event.pointerId,x:event.clientX,y:event.clientY,started:event.timeStamp,axis:0,
      swiped:false,jumped:false,tap:true,guarding:false,
    }
    if (moveSide) {
      this.movement = gesture
      this.indicator.style.left = (gesture.x-rect.left)+'px'
      this.indicator.style.top = (gesture.y-rect.top)+'px'
      this.indicator.style.setProperty('--drag','0px')
      this.indicator.hidden = false
    } else {
      this.combat = gesture
      gesture.timer = window.setTimeout(() => {
        if (this.combat===gesture && gesture.tap && this.playing()) {
          gesture.guarding = true
          this.presses.add('guard')
        }
      },160)
    }
  }

  private move = (event: PointerEvent) => {
    if (!this.playing()) return
    if (event.pointerId===this.movement?.id) this.readDrag(this.movement,event,true)
    else if (event.pointerId===this.combat?.id) this.readDrag(this.combat,event,false)
  }

  private readDrag(gesture: Gesture,event: PointerEvent,movement: boolean) {
    const dx=event.clientX-gesture.x
    const dy=event.clientY-gesture.y
    if (movement) {
      const distance = Math.max(0,Math.abs(dx)-7)
      gesture.axis = Math.sign(dx)*Math.min(1,distance/31)
      this.indicator.style.setProperty('--drag',Math.round(gesture.axis*23)+'px')
      if (!gesture.jumped && dy < -23 && -dy > Math.min(50,Math.abs(dx))*.52) {
        gesture.jumped = true
        this.presses.add('jump')
      }
      if (dy > -9) gesture.jumped = false
      return
    }
    if (Math.hypot(dx,dy)>13) {
      gesture.tap = false
      window.clearTimeout(gesture.timer)
    }
    if (gesture.swiped || gesture.guarding || Math.max(Math.abs(dx),Math.abs(dy))<24) return
    gesture.swiped = true
    if (Math.abs(dy)>Math.abs(dx)) this.presses.add(dy<0 ? 'jump' : 'heavy')
    else this.presses.add(dx<0 ? 'dashLeft' : 'dashRight')
  }

  private release = (event: PointerEvent) => {
    const released = event.type==='pointerup' && this.playing()
    if (event.pointerId===this.movement?.id) {
      if (released) this.readDrag(this.movement,event,true)
      this.movement = undefined
      this.indicator.hidden = true
    } else if (event.pointerId===this.combat?.id) {
      const gesture = this.combat
      this.combat = undefined
      window.clearTimeout(gesture.timer)
      if (!released) return
      this.readDrag(gesture,event,false)
      if (gesture.tap && !gesture.guarding && event.timeStamp-gesture.started<180) this.presses.add('light')
    }
  }

  horizontal() {
    if (!this.touchMode || this.down('left') || this.down('right')) return undefined
    return this.movement?.axis ?? 0
  }

  down(action: Action) {
    return bindings[action].some(key => this.keys.has(key)) || (action==='guard' && this.combat?.guarding===true)
  }

  consume(action: Action) { return this.presses.delete(action) }

  clear() {
    this.keys.clear()
    this.presses.clear()
    window.clearTimeout(this.combat?.timer)
    for (const gesture of [this.movement,this.combat]) {
      if (gesture && this.root.hasPointerCapture(gesture.id)) this.root.releasePointerCapture(gesture.id)
    }
    this.movement = this.combat = undefined
    this.indicator.hidden = true
  }
}
