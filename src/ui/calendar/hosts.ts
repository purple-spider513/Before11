import type { DateStr } from '../../model/types.ts'
import type { Box } from '../drag/ghost.ts'

/** A time grid on screen: the week, or the day opened from the month. */
export interface GridHost {
  scroller: HTMLElement
  columns: HTMLElement
  dates: () => DateStr[]
}

const hosts: GridHost[] = []
const blocks = new Map<string, HTMLElement>()

/** Registers a grid, and returns the cleanup. During a view change two grids can exist for a moment. */
export function addHost(host: GridHost): () => void {
  hosts.push(host)
  return () => {
    const index = hosts.indexOf(host)
    if (index >= 0) hosts.splice(index, 1)
  }
}

export function hostOf(el: Element | null): GridHost | null {
  return (el && hosts.find((host) => host.columns.contains(el))) || null
}

export function currentHost(): GridHost | null {
  return hosts[hosts.length - 1] ?? null
}

function key(sessionId: string, date: DateStr): string {
  return `${sessionId}@${date}`
}

export function addBlock(sessionId: string, date: DateStr, el: HTMLElement): () => void {
  const id = key(sessionId, date)
  blocks.set(id, el)
  return () => {
    if (blocks.get(id) === el) blocks.delete(id)
  }
}

export function blockElement(sessionId: string, date: DateStr): HTMLElement | null {
  return blocks.get(key(sessionId, date)) ?? null
}

/** Where an element sits on screen, ignoring any scale or fade running on the element itself. */
export function layoutBox(el: HTMLElement | null): Box | null {
  const parent = el?.offsetParent
  if (!el || !parent) return null
  const rect = parent.getBoundingClientRect()
  return {
    left: rect.left + parent.clientLeft + el.offsetLeft,
    top: rect.top + parent.clientTop + el.offsetTop,
    width: el.offsetWidth,
    height: el.offsetHeight,
  }
}

let scrolled: number | null = null

/** The week's scroll position, kept while another view is open. */
export function savedScroll(): number | null {
  return scrolled
}

export function saveScroll(top: number): void {
  scrolled = top
}
