import { describe, expect, it } from 'vitest'
import { labelOf, trackedSlots, trackedSpans } from './summarize.ts'

const at = (h: number, m: number) => new Date(2026, 11, 22, h, m).getTime()
const line = (s: number, e: number, app: string, title = '') => JSON.stringify({ s, e, app, title })

describe('labelOf', () => {
  it('names the site for a browser and the app otherwise', () => {
    expect(labelOf('Firefox', 'Some video - YouTube — Mozilla Firefox')).toBe('YouTube')
    expect(labelOf('Google Chrome', 'Home / X - Google Chrome')).toBe('X')
    expect(labelOf('Firefox', 'Essay draft - Google Docs — Mozilla Firefox')).toBe('Google Docs')
    expect(labelOf('Firefox', '')).toBe('Firefox')
    expect(labelOf('Text Editor', 'youtube ideas.txt')).toBe('Text Editor')
  })
})

describe('trackedSlots', () => {
  it('splits time across half hours and lists the biggest first', () => {
    const text = [line(at(16, 20), at(16, 40), 'Terminal'), line(at(16, 40), at(16, 58), 'Files')].join('\n')
    expect(trackedSlots(text)).toEqual([
      { start: 960, text: 'Terminal 10m' },
      { start: 990, text: 'Files 18m, Terminal 10m' },
    ])
  })

  it('leaves a barely used slot empty and skips broken lines', () => {
    expect(trackedSlots(`${line(at(9, 0), at(9, 4), 'Files')}\n{"s":1`)).toEqual([])
  })
})

describe('trackedSpans', () => {
  const tab = (title: string) => `${title} — Mozilla Firefox`
  const text = [
    line(at(9, 0), at(9, 2), 'Firefox', tab('(3) Lecture 4 - YouTube')),
    line(at(9, 2), at(9, 3), 'Firefox', tab('[Shorts] Cat - YouTube')),
    line(at(9, 3), at(9, 4), 'Terminal'),
    line(at(9, 6), at(9, 7), 'Terminal'),
  ].join('\n')

  it('is green for videos, red for Shorts, unmarked otherwise, with gaps left out', () => {
    expect(trackedSpans(text, {}).map((s) => [s.start, s.end, s.verdict, s.label])).toEqual([
      [540, 542, 'good', 'YouTube: Lecture 4'],
      [542, 543, 'bad', 'YouTube Shorts: Cat'],
      [543, 544, null, 'Terminal'],
      [546, 547, null, 'Terminal'],
    ])
  })

  it('lets the person overrule one video', () => {
    const verdicts = trackedSpans(text, { 'YouTube: Lecture 4': 'bad' }).map((s) => s.verdict)
    expect(verdicts).toEqual(['bad', 'bad', null, null])
  })
})
