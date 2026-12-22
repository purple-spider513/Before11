import { flushSync } from 'react-dom'
import { addDays, diffDays } from '../../model/dates.ts'
import { planSpan, plannedMinutes } from '../../model/list.ts'
import { clamp, formatRange } from '../../model/minutes.ts'
import { swatch } from '../../model/palette.ts'
import { courseById, type DateStr, type Session } from '../../model/types.ts'
import {
  clearSelection,
  closeMonth,
  createLinked,
  createPlain,
  moveSession,
  openBlock,
  openMonth,
  placeChip,
  resizeSession,
  selectSession,
  toggleRow,
} from '../../store/actions.ts'
import { useStore } from '../../store/store.ts'
import { PX_PER_MIN, blockHeight, dayIndexFromPointer, minuteFromPointer, moveStart, segmentTop, snapNear } from '../calendar/geometry.ts'
import { blockElement, currentHost, hostOf, layoutBox, type GridHost } from '../calendar/hosts.ts'
import { wasDismiss } from '../dismiss.ts'
import { hideTooltip, quietTooltip } from '../parts/Tooltip.tsx'
import { edgeSpeed } from './autoscroll.ts'
import { IDLE, useDrag, type DragKind, type Look, type Slot } from './dragStore.ts'
import { useFeel } from './feel.ts'
import { ghost, type Box } from './ghost.ts'

export interface PressEvent {
  pointerId: number
  clientX: number
  clientY: number
  timeStamp: number
  button: number
  currentTarget: EventTarget | null
  preventDefault(): void
}

interface Press {
  kind: 'block' | 'empty' | 'list' | 'chip'
  handle: 'body' | 'top' | 'bottom'
  pointerId: number
  el: HTMLElement
  x: number
  y: number
  sessionId: string | null
  workItemId: string | null
  date: DateStr
  /** The pressed block is the part of a session that runs past midnight. */
  continuation: boolean
  /** This press closed an open panel, so on its own it does nothing else. */
  dismissed: boolean
  /** The pressed block was already selected, so a click unselects it. */
  selected: boolean
}

interface Drag {
  kind: DragKind
  host: GridHost | null
  origin: Box
  look: Look
  /** Length in minutes of the block being placed. */
  span: number
  /** How far below the block's top it is held, in minutes. When drawing, the minute it started from. */
  grab: number
  /** How far across the block it is held, 0 to 1. */
  across: number
  start: number
  end: number
  /** Start and end when it was picked up. */
  from: { start: number; end: number } | null
  /** The day the session starts on, as shown where it was pressed. */
  base: DateStr
  repeating: boolean
}

const DRAG_DISTANCE = 4
/** Drags snap to this many minutes, and to the finer step once the pointer has rested. */
const STEP = 15
const FINE_STEP = 5
const REST_MS = 2000
/** A hand is never perfectly still. */
const REST_DISTANCE = 4
const MONTH_DWELL_MS = 450
const PILL = { width: 208, height: 36 }

let press: Press | null = null
let drag: Drag | null = null
let x = 0
let y = 0
let raf = 0
let last = 0
let step = STEP
let rest = { x: 0, y: 0, since: 0 }
let dwellDate: DateStr | null = null
let dwellTimer: number | undefined

// ---- reading the screen ----

function minuteAt(host: GridHost, clientY: number): number {
  return minuteFromPointer(clientY, host.scroller.getBoundingClientRect().top, host.scroller.scrollTop)
}

function indexAt(host: GridHost, clientX: number): number {
  const rect = host.columns.getBoundingClientRect()
  const count = host.dates().length
  return dayIndexFromPointer(clientX, rect.left, rect.width / count, count)
}

function columnWidth(host: GridHost): number {
  return host.columns.getBoundingClientRect().width / host.dates().length
}

function dateAt(host: GridHost, clientX: number): DateStr {
  return host.dates()[indexAt(host, clientX)]
}

function yOf(host: GridHost, minute: number): number {
  return host.columns.getBoundingClientRect().top + minute * PX_PER_MIN
}

function zoneAt(clientX: number, clientY: number): { zone: string; date: DateStr; el: HTMLElement } | null {
  const el = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-zone]')
  if (!el) return null
  return { zone: el.dataset.zone ?? '', date: el.dataset.date ?? '', el }
}

// ---- what is being dragged ----

function workLook(workItemId: string | null): Look {
  const state = useStore.getState()
  const item = workItemId ? state.workItems[workItemId] : undefined
  const course = courseById(state.courses, item?.courseId)
  return { title: item?.title ?? '', sub: course?.name ?? '', fill: swatch(course?.color ?? 'slate').fill }
}

function sessionLook(session: Session): Look {
  if (session.workItemId) return workLook(session.workItemId)
  return { title: session.title || 'Busy', sub: '', fill: swatch(session.color ?? 'slate').fill }
}

/** Minutes a new block for this work should take: what is left of its estimate, or an hour. */
function spanFor(workItemId: string): number {
  const state = useStore.getState()
  const item = state.workItems[workItemId]
  if (!item) return 60
  return planSpan(item, plannedMinutes(item, Object.values(state.sessions), state.today, state.nowMinute))
}

// ---- press ----

function begin(e: PressEvent, partial: Omit<Press, 'pointerId' | 'el' | 'x' | 'y' | 'dismissed' | 'selected'>, selected = false): void {
  if (e.button !== 0) return
  if (press) cancelGesture()
  const el = e.currentTarget as HTMLElement
  press = { ...partial, el, pointerId: e.pointerId, x: e.clientX, y: e.clientY, dismissed: wasDismiss(e.timeStamp), selected }
  x = e.clientX
  y = e.clientY
  hideTooltip()
  e.preventDefault()
  if (partial.kind === 'block') el.focus({ preventScroll: true })
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  try {
    el.setPointerCapture(e.pointerId)
  } catch {
    // The window listeners below still follow the pointer.
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
}

function release(): void {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onCancel)
  window.cancelAnimationFrame(raf)
  window.clearTimeout(dwellTimer)
  dwellDate = null
  delete document.documentElement.dataset.dragging
  press = null
  drag = null
}

export function pressBlock(
  e: PressEvent,
  sessionId: string,
  date: DateStr,
  handle: Press['handle'],
  continuation: boolean,
): void {
  if (e.button !== 0) return
  const selected = isSelected(sessionId, date)
  selectSession(sessionId, date)
  begin(e, { kind: 'block', handle, sessionId, workItemId: null, date, continuation }, selected)
}

function isSelected(sessionId: string, date: DateStr): boolean {
  const { selection } = useStore.getState()
  return selection?.sessionId === sessionId && selection.date === date
}

export function pressEmpty(e: PressEvent, date: DateStr): void {
  if (e.button !== 0) return
  clearSelection()
  begin(e, { kind: 'empty', handle: 'body', sessionId: null, workItemId: null, date, continuation: false })
}

export function pressRow(e: PressEvent, workItemId: string): void {
  begin(e, { kind: 'list', handle: 'body', sessionId: null, workItemId, date: '', continuation: false })
}

export function pressChip(e: PressEvent, sessionId: string, date: DateStr): void {
  // A chip shows no outline, so it only counts as selected while its panel is open.
  const selected = wasDismiss(e.timeStamp) && isSelected(sessionId, date)
  begin(e, { kind: 'chip', handle: 'body', sessionId, workItemId: null, date, continuation: false }, selected)
}

export function gestureActive(): boolean {
  return press !== null
}

function onMove(e: PointerEvent): void {
  if (!press || e.pointerId !== press.pointerId) return
  x = e.clientX
  y = e.clientY
  if (!drag && Math.hypot(x - press.x, y - press.y) >= DRAG_DISTANCE) startDrag()
}

function onUp(e: PointerEvent): void {
  if (!press || e.pointerId !== press.pointerId) return
  x = e.clientX
  y = e.clientY
  if (drag) {
    update()
    drop()
  } else {
    click()
    release()
  }
}

function onCancel(e: PointerEvent): void {
  if (press && e.pointerId === press.pointerId) cancelGesture()
}

// ---- drag ----

function startDrag(): void {
  if (!press) return
  ghost.finishLanding()
  const rect = press.el.getBoundingClientRect()
  let origin: Box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  const across = clamp((press.x - rect.left) / Math.max(1, rect.width), 0, 1)
  const next: Drag = {
    kind: 'list',
    host: null,
    origin,
    look: { title: '', sub: '', fill: swatch('slate').fill },
    span: 60,
    grab: 0,
    across,
    start: 0,
    end: 0,
    from: null,
    base: press.date,
    repeating: false,
  }

  if (press.kind === 'block') {
    const session = useStore.getState().sessions[press.sessionId ?? '']
    const block = press.el.closest<HTMLElement>('[data-block]')
    const host = hostOf(press.el)
    if (!session || session.start == null || session.end == null || !host || !block) {
      release()
      return
    }
    origin = layoutBox(block) ?? origin
    next.origin = origin
    next.across = clamp((press.x - origin.left) / Math.max(1, origin.width), 0, 1)
    next.kind = press.handle === 'top' ? 'resizeTop' : press.handle === 'bottom' ? 'resizeBottom' : 'move'
    next.host = host
    next.look = sessionLook(session)
    next.start = session.start
    next.end = session.end
    next.from = { start: session.start, end: session.end }
    next.span = session.end - session.start
    next.base = press.continuation ? addDays(press.date, -1) : press.date
    next.repeating = session.repeat !== 'none'
    const at = minuteAt(host, press.y)
    if (next.kind === 'move') next.grab = at - segmentTop(session.start, press.continuation)
    else if (next.kind === 'resizeTop') next.grab = at - session.start
    else next.grab = at - (press.continuation ? session.end - 1440 : Math.min(session.end, 1440))
  } else if (press.kind === 'empty') {
    const host = hostOf(press.el)
    if (!host) {
      release()
      return
    }
    next.kind = 'draw'
    next.host = host
    next.look = { ...next.look, title: 'New block' }
    next.grab = snapNear(minuteAt(host, press.y), STEP, undefined, 0, 1440 - STEP)
    origin = { left: rect.left + 2, top: press.y, width: rect.width - 8, height: 1 }
  } else if (press.kind === 'list' && press.workItemId) {
    next.look = workLook(press.workItemId)
    next.span = spanFor(press.workItemId)
  } else if (press.kind === 'chip' && press.sessionId) {
    const session = useStore.getState().sessions[press.sessionId]
    if (!session) {
      release()
      return
    }
    next.kind = 'chip'
    next.look = sessionLook(session)
    if (session.workItemId) next.span = spanFor(session.workItemId)
  }

  drag = next
  document.documentElement.dataset.dragging = next.kind.startsWith('resize') || next.kind === 'draw' ? 'size' : 'move'
  useDrag.setState({
    ...IDLE,
    kind: next.kind,
    hiddenId: press.sessionId,
    hiddenDate: next.repeating ? next.base : null,
    workItemId: press.workItemId,
    look: next.look,
  })
  ghost.lift(origin, press.x, press.y)
  last = performance.now()
  step = STEP
  rest = { x, y, since: last }
  update()
  raf = window.requestAnimationFrame(frame)
}

/** Everything that moves during a drag moves here, once per screen frame. */
function frame(now: number): void {
  if (!drag) return
  const seconds = Math.min(0.05, (now - last) / 1000)
  last = now
  const { host } = drag
  if (host) {
    const rect = host.scroller.getBoundingClientRect()
    const free = drag.kind === 'list' || drag.kind === 'chip'
    const speed = edgeSpeed(y, rect.top, rect.bottom, !free)
    if (speed) {
      const before = host.scroller.scrollTop
      host.scroller.scrollTop += speed * seconds
      ghost.scrolled(host.scroller.scrollTop - before)
      rest.since = now
    }
  }
  checkRest(now)
  update()
  ghost.frame(seconds)
  raf = window.requestAnimationFrame(frame)
}

/** Holding still over a time switches to the finer step for the rest of the drag. */
function checkRest(now: number): void {
  if (step === FINE_STEP) return
  if (Math.hypot(x - rest.x, y - rest.y) > REST_DISTANCE || !useDrag.getState().slot) {
    rest = { x, y, since: now }
  } else if (now - rest.since >= REST_MS) {
    step = FINE_STEP
    useDrag.setState({ fine: true })
  }
}

/** Where the landing spot is drawn on `date`. */
function slotBox(date: DateStr): Box | null {
  return layoutBox(document.querySelector<HTMLElement>(`[data-slot="${date}"]`))
}

/** How far a notched copy gives toward the pointer: barely near a stop, all the way halfway between two. */
function give(raw: number, stop: number): number {
  return clamp((raw - stop) / (step / 2), -1, 1) ** 3 * (step / 2) * PX_PER_MIN
}

/** Puts the copy on the landing spot itself. False if this drag follows the pointer instead. */
function followSlot(date: DateStr, giveTop: number, giveBottom: number, lean: number): boolean {
  const { follow } = useFeel.getState().feel
  if (follow === 'pointer') return false
  const box = slotBox(date)
  if (!box) return true
  if (follow === 'notch') {
    box.left += (lean - box.left - box.width / 2) * 0.06
    box.top += giveTop
    box.height += giveBottom - giveTop
  }
  ghost.aim(box)
  return true
}

function show(slot: Slot | null, over: { zone: 'allday' | 'month'; date: DateStr } | null = null): void {
  const now = useDrag.getState()
  const time = slot ? formatRange(slot.start, slot.end) : ''
  const sameSlot =
    now.slot === slot ||
    (now.slot && slot && now.slot.date === slot.date && now.slot.start === slot.start && now.slot.end === slot.end)
  const sameOver = now.over === over || (now.over && over && now.over.zone === over.zone && now.over.date === over.date)
  if (sameSlot && sameOver && now.time === time) return
  useDrag.setState({ slot, over, time })
}

function update(): void {
  if (!press || !drag) return
  if (drag.kind === 'move') updateMove()
  else if (drag.kind === 'draw') updateDraw()
  else if (drag.kind === 'resizeTop' || drag.kind === 'resizeBottom') updateResize()
  else updateCarry()
}

function updateMove(): void {
  if (!press || !drag?.host) return
  const { host, span } = drag
  // A repeating block only changes its time, so it resists leaving its column.
  const pointerX = drag.repeating ? press.x + (x - press.x) * 0.08 : x
  drag.start = moveStart(minuteAt(host, y), drag.grab, span, step, drag.from?.start)
  drag.end = drag.start + span
  const date = drag.repeating ? drag.base : dateAt(host, x)
  show({ date, start: drag.start, end: drag.end, fill: drag.look.fill })
  const off = give(minuteAt(host, y) - drag.grab, drag.start)
  if (followSlot(date, off, off, pointerX)) return
  const width = slotBox(date)?.width ?? columnWidth(host) - 8
  ghost.hold(pointerX, y)
  ghost.shape(width, blockHeight(0, span), drag.across * width, drag.grab * PX_PER_MIN)
}

function updateDraw(): void {
  if (!press || !drag?.host) return
  const { host } = drag
  const rect = press.el.getBoundingClientRect()
  // Where the press was on the calendar, not the screen, so scrolling keeps it.
  const anchor = drag.grab
  const raw = clamp(minuteAt(host, y), 0, 1440)
  const to = snapNear(raw, step, undefined, 0, 1440)
  let start = Math.min(anchor, to)
  let end = Math.max(anchor, to)
  if (end - start < 15) {
    if (to >= anchor) end = Math.min(1440, start + 15)
    else start = Math.max(0, end - 15)
    if (end - start < 15) start = end - 15
  }
  drag.start = start
  drag.end = end
  const top = Math.min(anchor, raw)
  const bottom = Math.max(anchor, raw, top + 15)
  show({ date: press.date, start, end, fill: drag.look.fill })
  const up = to < anchor
  if (followSlot(press.date, up ? give(raw, start) : 0, up ? 0 : give(raw, end), rect.left + rect.width / 2)) return
  const spot = slotBox(press.date)
  ghost.place({
    left: spot?.left ?? rect.left + 2,
    top: yOf(host, top),
    width: spot?.width ?? rect.width - 8,
    height: (bottom - top) * PX_PER_MIN - 1,
  })
}

function updateResize(): void {
  if (!press || !drag?.host) return
  const { host, base } = drag
  const session = useStore.getState().sessions[press.sessionId ?? '']
  if (!session || session.start == null || session.end == null) return
  const pointer = minuteAt(host, y) - drag.grab
  let rawTop: number
  let rawBottom: number
  if (drag.kind === 'resizeTop') {
    const max = Math.min(1435, drag.end - 15)
    const raw = clamp(pointer, 0, max)
    drag.start = snapNear(pointer, step, drag.from?.start, 0, max)
    rawTop = raw
    rawBottom = Math.min(drag.end, 1440)
  } else {
    const dates = host.dates()
    const nextVisible = dates.includes(addDays(base, 1))
    const cap = nextVisible ? 2880 : Math.max(1440, session.end)
    let days = clamp(diffDays(base, dateAt(host, x)), 0, 1)
    // Drifting sideways into the next column while resizing is not a request for a day-long block.
    if (days === 1 && !press.continuation && pointer + 1440 - drag.start > 720) days = 0
    const min = drag.start + 15
    const raw = clamp(days * 1440 + pointer, min, cap)
    drag.end = snapNear(raw, step, drag.from?.end, min, cap)
    rawTop = press.continuation ? 0 : drag.start
    rawBottom = press.continuation ? Math.max(1, raw - 1440) : Math.min(raw, 1440)
  }
  const column = press.el.closest('[data-zone="grid"]')?.getBoundingClientRect()
  show({ date: base, start: drag.start, end: drag.end, fill: drag.look.fill })
  const shift = press.continuation ? 1440 : 0
  const giveTop = drag.kind === 'resizeTop' ? give(rawTop, drag.start) : 0
  const giveBottom = drag.kind === 'resizeBottom' && drag.end - shift <= 1440 ? give(rawBottom, drag.end - shift) : 0
  if (followSlot(press.date, giveTop, giveBottom, column ? column.left + column.width / 2 : x)) return
  const spot = slotBox(press.date)
  const left = spot?.left ?? drag.origin.left
  const width = spot?.width ?? drag.origin.width
  ghost.place({ left, top: yOf(host, rawTop), width, height: Math.max(1, (rawBottom - rawTop) * PX_PER_MIN - 1) })
}

/** Carrying a list item or an all-day chip: a pill until it is over a day, then a block. */
function updateCarry(): void {
  if (!press || !drag) return
  const hit = zoneAt(x, y)
  const host = hit?.zone === 'grid' ? hostOf(hit.el) : null
  drag.host = host
  if (hit && host) {
    const height = blockHeight(0, drag.span)
    const grip = Math.min(14, height / 2)
    drag.start = moveStart(minuteAt(host, y), grip / PX_PER_MIN, drag.span, step)
    drag.end = drag.start + drag.span
    show({ date: hit.date, start: drag.start, end: drag.end, fill: drag.look.fill })
    dwell(null)
    const off = give(minuteAt(host, y) - grip / PX_PER_MIN, drag.start)
    if (followSlot(hit.date, off, off, x)) return
    const width = slotBox(hit.date)?.width ?? columnWidth(host) - 8
    ghost.hold(x, y)
    ghost.shape(width, height, clamp(drag.across, 0.1, 0.6) * width, grip)
    return
  }
  ghost.hold(x, y)
  ghost.shape(PILL.width, PILL.height, clamp(drag.across, 0.1, 0.6) * PILL.width, PILL.height / 2)
  if (drag.kind === 'list' && hit && (hit.zone === 'allday' || hit.zone === 'month')) {
    show(null, { zone: hit.zone, date: hit.date })
  } else show(null)
  dwell(hit?.zone === 'month' ? hit.date : null)
}

/** Resting on a month day opens it, so work can be dropped at a time. */
function dwell(date: DateStr | null): void {
  if (date === dwellDate) return
  dwellDate = date
  window.clearTimeout(dwellTimer)
  if (!date) return
  if (useStore.getState().monthOverlayDate) closeMonth()
  dwellTimer = window.setTimeout(() => openMonth(date), MONTH_DWELL_MS)
}

// ---- letting go ----

/** The floating copy glides into `target`, then the real element shows in its place. */
function settle(hiddenId: string | null, target: () => Box | null): void {
  quietTooltip()
  // A block that lands selected gets its outline on the way down, not all at once at the end.
  const { selection } = useStore.getState()
  ghost.land(target, hiddenId !== null && selection?.sessionId === hiddenId, () => {
    if (useDrag.getState().kind === null && useDrag.getState().hiddenId === hiddenId) useDrag.setState(IDLE)
  })
}

function drop(): void {
  if (!press || !drag) return
  const { kind, start, end, base } = drag
  const { slot, over } = useDrag.getState()
  const held = press
  let id: string | null = held.sessionId
  let landDate = slot?.date ?? over?.date ?? held.date
  const inGrid = slot !== null

  if (!slot && !over) {
    cancelGesture()
    return
  }
  // One synchronous render, so the block is already in its final place when the copy starts to settle.
  flushSync(() => {
    if (kind === 'move' && id) moveSession(id, landDate, start)
    else if (kind === 'resizeTop' && id) resizeSession(id, start, end)
    else if (kind === 'resizeBottom' && id) {
      resizeSession(id, start, end)
      landDate = held.continuation && end > 1440 ? held.date : base
    } else if (kind === 'draw') id = createPlain({ date: held.date, start, end })
    else if (kind === 'chip' && id) placeChip(id, landDate, start, drag?.span)
    else if (kind === 'list' && held.workItemId) {
      id = createLinked({
        workItemId: held.workItemId,
        date: landDate,
        start: inGrid ? start : null,
        end: inGrid ? end : null,
        disarm: true,
      })
    }
    useDrag.setState((state) => ({ ...state, kind: null, slot: null, over: null, workItemId: null, hiddenId: id, fine: false }))
  })
  const landed = id
  settle(landed, () => {
    if (!landed) return null
    return inGrid
      ? layoutBox(blockElement(landed, landDate))
      : layoutBox(document.querySelector<HTMLElement>(`[data-chip="${landed}"]`))
  })
  release()
}

/** Escape, or a drop somewhere that means nothing: the copy goes back where it came from. */
export function cancelGesture(): boolean {
  if (!press) return false
  const held = press
  const active = drag
  release()
  if (!active) return true
  useDrag.setState((state) => ({ ...state, kind: null, slot: null, over: null, time: '', fine: false }))
  if (active.kind === 'draw') {
    ghost.finishLanding()
    useDrag.setState(IDLE)
    return true
  }
  const el = held.el.closest<HTMLElement>('[data-block]') ?? held.el
  settle(held.sessionId, () => (el.isConnected ? layoutBox(el) : null))
  return true
}

function click(): void {
  if (!press) return
  if (press.kind === 'list' && press.workItemId) toggleRow(press.workItemId)
  else if ((press.kind === 'chip' || press.kind === 'block') && press.sessionId) {
    if (press.selected) {
      clearSelection()
      press.el.blur()
    } else openBlock(press.sessionId, press.date)
  }
  else if (press.kind === 'empty' && !press.dismissed) {
    // Pressing already cleared the selection. A click adds nothing unless work is waiting to be placed.
    const host = hostOf(press.el)
    const { armed } = useStore.getState()
    if (!host || !armed) return
    const slot = armedSlot(armed.workItemId, press.date, minuteAt(host, press.y))
    createLinked({ workItemId: armed.workItemId, date: slot.date, start: slot.start, end: slot.end, disarm: true })
  }
}

// ---- placing with a click, after the Plan button ----

function armedSlot(workItemId: string, date: DateStr, minute: number): Slot {
  const span = spanFor(workItemId)
  const start = moveStart(minute, Math.min(15, span / 2), span, STEP)
  return { date, start, end: start + span, fill: workLook(workItemId).fill }
}

export function hoverGrid(clientX: number, clientY: number): void {
  if (press) return
  const { armed } = useStore.getState()
  const host = currentHost()
  if (!armed || !host) return
  show(armedSlot(armed.workItemId, dateAt(host, clientX), minuteAt(host, clientY)))
}

export function leaveGrid(): void {
  if (!press && useDrag.getState().slot) show(null)
}

