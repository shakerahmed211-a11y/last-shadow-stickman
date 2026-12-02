export const bindings = {
  left:['ArrowLeft','KeyA'], right:['ArrowRight','KeyD'], jump:['ArrowUp','KeyW','Space'],
  dash:['ShiftLeft','ShiftRight','KeyL'], guard:['KeyK'], light:['KeyJ'], heavy:['KeyI'],
}
export type Action = keyof typeof bindings

export class Controls {
  private keys = new Set<string>()
  private pointers = new Map<number, Action>()
  private presses = new Set<Action>()

  constructor(root: HTMLElement) {
    window.addEventListener('keydown', event => {
      const action = (Object.keys(bindings) as Action[]).find(key => bindings[key].includes(event.code))
      if (!action || (event.code === 'Space' && document.activeElement instanceof HTMLButtonElement)) return
      if (document.querySelector('#hud')?.hasAttribute('hidden')) return
      event.preventDefault()
      if (!this.down(action) && !event.repeat) this.presses.add(action)
      this.keys.add(event.code)
    })
    window.addEventListener('keyup', event => this.keys.delete(event.code))
    root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button => {
      const action = button.dataset.action as Action
      button.addEventListener('pointerdown', event => {
        event.preventDefault()
        button.setPointerCapture(event.pointerId)
        if (!this.down(action)) this.presses.add(action)
        this.pointers.set(event.pointerId, action)
        button.classList.add('held')
      })
      const release = (event: PointerEvent) => {
        this.pointers.delete(event.pointerId)
        if (![...this.pointers.values()].includes(action)) button.classList.remove('held')
      }
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        button.addEventListener(name, release)
      }
      button.addEventListener('contextmenu', event => event.preventDefault())
    })
  }

  down(action: Action) {
    return bindings[action].some(key => this.keys.has(key)) || [...this.pointers.values()].includes(action)
  }

  consume(action: Action) { return this.presses.delete(action) }

  clear() {
    this.keys.clear()
    this.pointers.clear()
    this.presses.clear()
    document.querySelectorAll('.held').forEach(el => el.classList.remove('held'))
  }
}
