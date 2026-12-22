import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript shared with the GNOME extension
import { createRecorder } from '../../desktop/tracker/gnome-extension/recorder.js'

type Segment = { s: number; e: number; app: string; title: string }

function setup() {
  const out: Segment[] = []
  const recorder = createRecorder((_date: string, segment: Segment) => out.push({ ...segment }))
  return { out, recorder }
}

const t0 = new Date(2026, 11, 22, 12).getTime()
const code = { app: 'Code', title: 'a.ts' }

describe('recorder', () => {
  it('ends a segment when the window changes or the person leaves', () => {
    const { out, recorder } = setup()
    recorder.sample(t0, code)
    recorder.sample(t0 + 5000, code)
    recorder.sample(t0 + 10000, { app: 'Files', title: '' })
    recorder.sample(t0 + 15000, null)
    expect(out).toEqual([
      { s: t0, e: t0 + 10000, ...code },
      { s: t0 + 10000, e: t0 + 15000, app: 'Files', title: '' },
    ])
  })

  it('does not count a gap such as sleep', () => {
    const { out, recorder } = setup()
    recorder.sample(t0, code)
    recorder.sample(t0 + 5000, code)
    recorder.sample(t0 + 3_600_000, code)
    recorder.flush()
    expect(out).toEqual([{ s: t0, e: t0 + 5000, ...code }])
  })

  it('drops the title of a private window', () => {
    const { out, recorder } = setup()
    recorder.sample(t0, { app: 'Firefox', title: 'secret — Mozilla Firefox Private Browsing' })
    recorder.sample(t0 + 5000, null)
    expect(out[0].title).toBe('')
  })
})
