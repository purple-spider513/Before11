import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent: string[] = []
const rejectIds = new Set<string>()

vi.mock('./client.ts', () => {
  const table = (name: string) => ({
    upsert: async (row: { id?: string }) => {
      sent.push(`${name}:${row.id}`)
      return { error: rejectIds.has(String(row.id)) ? { code: 'PGRST204', message: 'column missing' } : null }
    },
    delete: () => ({
      in: async (_col: string, ids: string[]) => {
        sent.push(`${name}:del:${ids.join(',')}`)
        return { error: null }
      },
    }),
  })
  return {
    supabase: { from: table, auth: { refreshSession: async () => ({ error: null }) } },
    errorCode: () => 'error',
  }
})

const { flush, loadOutbox, stageChange } = await import('./outbox.ts')
const { useStore } = await import('../store/store.ts')

function stage(table: 'work_items' | 'courses', id: string, name = id) {
  stageChange({ upserts: [{ table, id, model: { id, name }, row: { id, name } }] })
}

beforeEach(() => {
  localStorage.clear()
  sent.length = 0
  rejectIds.clear()
  useStore.setState({ sync: { state: 'ok' } })
})

describe('outbox flush', () => {
  it('sends every write in order and empties the queue', async () => {
    stage('courses', 'c1')
    stage('work_items', 'w1')
    stageChange({ deletes: [{ table: 'work_items', ids: ['w0'] }] })
    await flush()
    expect(sent).toEqual(['courses:c1', 'work_items:w1', 'work_items:del:w0'])
    expect(loadOutbox()).toEqual([])
    expect(useStore.getState().sync.state).toBe('ok')
  })

  it('keeps a rejected write queued without holding back later writes', async () => {
    rejectIds.add('bad')
    stage('work_items', 'bad')
    stage('work_items', 'w2')
    stage('courses', 'c3')
    await flush()
    expect(sent).toEqual(['work_items:bad', 'work_items:w2', 'courses:c3'])
    expect(loadOutbox()).toEqual([expect.objectContaining({ id: 'bad' })])
    expect(useStore.getState().sync).toEqual({ state: 'error', code: 'PGRST204' })
  })

  it('sends the rejected write once the server accepts it', async () => {
    rejectIds.add('bad')
    stage('work_items', 'bad')
    await flush()
    rejectIds.clear()
    await flush()
    expect(loadOutbox()).toEqual([])
    expect(useStore.getState().sync.state).toBe('ok')
  })
})
