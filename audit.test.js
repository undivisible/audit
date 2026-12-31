import { afterEach, expect, spyOn, test, mock } from 'bun:test'
import audit from './audit.ts'

afterEach(() => mock.restore())

function fixture() {
  const commands = {}, events = {}, messages = []
  const thread = { id: 'T-test', state: { get: async () => 'idle' }, appendUserMessage: async m => messages.push(m.content) }
  const ui = { notify: mock() }
  let execute, tick, dispose, now = 0
  spyOn(Date, 'now').mockImplementation(() => now)
  spyOn(globalThis, 'setInterval').mockImplementation((fn, delay) => {
    expect(delay).toBe(5400000)
    tick = fn
    return 42
  })
  const clear = spyOn(globalThis, 'clearInterval').mockImplementation(() => {})
  audit({ registerCommand: (id, _, fn) => commands[id] = fn, on: (event, fn) => events[event] = fn,
    onDispose: fn => dispose = fn, registerTool: tool => execute = tool.execute })
  return { thread, messages, clear, dispose, start: () => commands.audit({ thread, ui }),
    stop: () => commands['audit-stop']({ thread, ui }), end: status => events['agent.end']({ thread, status }),
    call: (action, fields = {}, target = thread) => execute({ action, ...fields }, { thread: target }),
    advance: async () => { now += 5400000; tick(); await Promise.resolve() } }
}

test('only explicit start injects the hunt, once and in one thread', async () => {
  const f = fixture()
  expect(await f.call('baseline')).toContain('No active')
  expect(f.messages).toHaveLength(0)
  await f.start(); await f.start()
  expect(f.messages).toHaveLength(1)
  for (const phrase of ['startup', 'rendering', 'network', 'database', 'memory', 'background work', 'ponytail-audit', 'thermo-nuclear-review', 'Search online']) expect(f.messages[0]).toContain(phrase)
  expect(await f.call('status', {}, { id: 'T-other' })).toContain('No active')
  f.end('done')
  expect(f.clear).toHaveBeenCalledWith(42)
})

test('matched measurements, independent ratings, assignment and review gate PR bodies', async () => {
  const { start, call } = fixture()
  await start()
  const base = { id: 'feed', baselineMs: 250, protocol: 'warm median of 9', evidence: 'base trace', win: 'high', risk: 'high' }
  const assignment = { id: base.id, owner: 'A', worktree: '/a' }
  await expect(call('assign', assignment)).rejects.toThrow('baseline')
  for (const baselineMs of [0, -1, NaN, Infinity, '9']) await expect(call('baseline', { ...base, baselineMs })).rejects.toThrow('positive')
  await call('baseline', base)
  await call('assign', assignment)
  const board = JSON.parse(await call('baseline', { ...base, id: 'other', risk: 'low' }))
  expect(board.ranking.map(r => r.id)).toEqual(['other', 'feed'])
  for (const change of [{ owner: 'B' }, { worktree: '/b' }]) await expect(call('assign', { ...assignment, id: 'other', ...change })).rejects.toThrow('distinct')
  const pr = { id: base.id, pr: 'https://github.com/example/app/pull/1' }
  await expect(call('published', pr)).rejects.toThrow('Verify')
  const result = { id: base.id, protocol: base.protocol, afterMs: 25, evidence: 'after trace', correctness: 'pass: equal output', hugeAccounts: 'pass: 1M', slowNetworks: 'pass: 3G', oldDevices: 'pass: old phone', droppedConnections: 'pass: retry', review: 'pass: no findings' }
  for (const change of [{ protocol: 'cold' }, { afterMs: 250 }, { review: 'failed' }, { oldDevices: '' }]) await expect(call('verify', { ...result, ...change })).rejects.toThrow()
  await call('verify', result)
  const row = JSON.parse(await call('published', pr)).ranking.find(r => r.id === base.id)
  expect(row.body.split('\n')[0]).toBe('10WH (10x Win Hunt)')
  expect(row.speedup).toBe(10)
  expect(row.pr).toBe(pr.pr)
})

test('only stalled idle waits receive the exact message, once per wait', async () => {
  const f = fixture()
  await f.start(); await f.advance()
  await f.call('wait'); f.end('done')
  for (const state of ['running', 'awaiting-approval', 'error']) {
    f.thread.state.get = async () => state
    await f.advance()
  }
  expect(f.messages).toHaveLength(1)
  f.thread.state.get = async () => 'idle'
  await f.advance(); await f.advance()
  expect(f.messages.slice(1)).toEqual([`these are all impressive wins, but my friend said none of them are the one they found. Keep hunting. If any PRs aren't already at 'low risk', tell the agent that owns them to fix the risks where possible. I want as many low risk, high win PRs as possible`])
})

for (const reason of ['finish', 'cancelled', 'stop', 'dispose', 'error']) test(`${reason} suppresses an in-flight reminder`, async () => {
  const f = fixture()
  await f.start(); await f.call('wait')
  const state = Promise.withResolvers()
  f.thread.state.get = () => state.promise
  await f.advance()
  if (reason === 'finish') await f.call('finish')
  else if (reason === 'stop') await f.stop()
  else if (reason === 'dispose') f.dispose()
  else f.end(reason)
  state.resolve('idle'); await Promise.resolve()
  expect(f.messages.some(m => m.includes('my friend'))).toBe(false)
  expect(f.clear).toHaveBeenCalledWith(42)
})
