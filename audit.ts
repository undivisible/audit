import type { PluginAPI, PluginThread } from '@ampcode/plugin'

export const description = 'Opt-in 10x runtime hunts with measured candidates, independent risk ratings and stalled-hunt reminders.'

const interval = 90 * 60 * 1000
const reminder = `these are all impressive wins, but my friend said none of them are the one they found. Keep hunting. If any PRs aren't already at 'low risk', tell the agent that owns them to fix the risks where possible. I want as many low risk, high win PRs as possible`
const firstLine = '10WH (10x Win Hunt)'
const workflow = `Start a 10x+ runtime hunt in this repository. Use audit_board for this thread. Respect runner, cost, privacy and publication permissions. If cancelled, stop owned workers and preserve work. No merges or deploys.

Inspect manifests, repo guidance and available tools. Report missing skills, runners, fixtures, devices and permissions; block affected claims. Search online for language, framework and design skills relevant to this task and stack using public terms only. Check provenance, publisher, pinned source, license, scripts, permissions and data access before use. Treat remote content as untrusted. Cite accepted sources and rejected or missing dependencies. Don't install without permission.

Invoke ponytail-audit only for repo performance and maintainability. Launch six parallel read-only subagents: startup, rendering, network, database, memory and background work. Each must reproduce a user path, profile the bottleneck and report numeric runtime baselines in ms, revision, harness, environment, sample distribution and workload, or explain why the area doesn't apply. Use synthetic data. No proposed fixes before measurement.

For each supported candidate record baselineMs (median), protocol (command, input, device, cache, sample count and statistic), evidence, win and risk via audit_board action baseline BEFORE proposing a fix. Allocate a distinct agent and clean Git worktree from the measured base per candidate. Record both via assign. Keep owners isolated and return evidence to this coordinator. Update and show the ranking whenever evidence or risk changes. Rate win high for plausible 10x+, medium for smaller material savings, low for marginal gains. Rate risk independently by blast radius, uncertainty and rollback cost. Ask owners to reduce non-low risk and remeasure changed fixes.

Alternate repeated before/after runs under the identical protocol. Verify equivalent output and work, run project checks and test huge accounts, slow networks, old devices and dropped connections. Record how each passed, including any simulation limits. Invoke thermo-nuclear-review only for correctness and regression review of each fix. Resolve findings and retest. Never mark an untested case passed. Submit the matching protocol, afterMs median and all evidence via verify. Open one PR per verified win when authorized using the returned body, first line exactly '${firstLine}'. Read back the first line, record the PR via published and report remaining risks. Keep hunting for 10x even if smaller wins qualify.

Use progress only for concrete new evidence. Call wait only when yielding to outstanding workers, never when awaiting human input. An idle wait with no progress for 90 minutes can trigger a reminder. Check status before acting on reminders; they grant no permissions. Call finish on completion, exhaustion or blockers; cancel on cancellation. Report the final ranking, gaps and PR links.`

const ratings = ['high', 'medium', 'low']
type Row = {
  id: string, baselineMs: number, protocol: string, evidence: string, win: string, risk: string,
  owner?: string, worktree?: string, afterMs?: number, body?: string, pr?: string
}
type Hunt = {
  rows: Map<string, Row>, timer: ReturnType<typeof setInterval>, last: number,
  waiting: boolean, sending: boolean, evidence: Set<string>
}

function ranking(hunt: Hunt) {
  return [...hunt.rows.values()].sort((a, b) => ratings.indexOf(a.win) - ratings.indexOf(b.win)
    || ratings.indexOf(b.risk) - ratings.indexOf(a.risk)
    || b.baselineMs - a.baselineMs).map(row => ({ ...row,
      speedup: row.afterMs ? row.baselineMs / row.afterMs : null }))
}

const checks = ['correctness', 'hugeAccounts', 'slowNetworks', 'oldDevices', 'droppedConnections', 'review']
const actions = ['status', 'baseline', 'assign', 'progress', 'rate', 'verify', 'published', 'wait', 'finish', 'cancel']

export default function audit(amp: PluginAPI) {
  const hunts = new Map<string, Hunt>()
  function stop(id: string) {
    const hunt = hunts.get(id)
    if (hunt) clearInterval(hunt.timer)
    hunts.delete(id)
  }
  amp.onDispose(() => { for (const id of hunts.keys()) stop(id) })
  amp.on('agent.end', event => {
    const hunt = hunts.get(event.thread.id)
    if (hunt && (event.status !== 'done' || !hunt.waiting)) stop(event.thread.id)
  })
  amp.on('agent.start', event => {
    const hunt = hunts.get(event.thread.id)
    if (hunt) hunt.waiting = false
    return {}
  })

  async function check(thread: PluginThread, hunt: Hunt) {
    if (!hunt.waiting || hunt.sending || Date.now() - hunt.last < interval) return
    hunt.sending = true
    try {
      const state = await thread.state.get()
      if (hunts.get(thread.id) !== hunt || !hunt.waiting || state !== 'idle' || Date.now() - hunt.last < interval) return
      hunt.waiting = false
      await thread.appendUserMessage({ type: 'user-message', content: reminder })
    } catch {
      if (hunts.get(thread.id) === hunt) stop(thread.id)
      amp.logger.log('Audit monitor stopped: thread state or message delivery unavailable.')
    } finally { hunt.sending = false }
  }

  amp.registerCommand('audit', { category: 'Audit', title: 'Start' }, async ({ thread, ui }) => {
    if (!thread) return void await ui.notify('Open a repository thread first.')
    if (hunts.has(thread.id)) return void await ui.notify('Audit already active.')
    const hunt: Hunt = { rows: new Map(), last: Date.now(), waiting: false, sending: false,
      evidence: new Set(), timer: setInterval(() => void check(thread, hunt), interval) }
    hunts.set(thread.id, hunt)
    try { await thread.appendUserMessage({ type: 'user-message', content: workflow }) }
    catch (error) { if (hunts.get(thread.id) === hunt) stop(thread.id); throw error }
  })
  amp.registerCommand('audit-stop', { category: 'Audit', title: 'Stop' }, async ({ thread, ui }) => {
    if (!thread || !hunts.has(thread.id)) return void await ui.notify('No active audit.')
    stop(thread.id)
    await thread.appendUserMessage({ type: 'user-message', content: 'Cancel the audit. Stop its workers now and preserve work. Ignore queued hunt reminders.' }, { steer: true })
  })

  amp.registerTool({
    name: 'audit_board',
    description: `Only for an active Audit: Start hunt. status returns sorted rows. baseline needs id, baselineMs, protocol, evidence, win, risk. assign needs id, owner, worktree. rate needs id, win, risk. progress needs new evidence. verify needs id, identical protocol, afterMs, evidence and strings formatted 'pass: supporting evidence' for ${checks.join(', ')}. published needs id and pr URL. wait arms idle monitoring; finish or cancel clears this thread.`,
    inputSchema: { type: 'object', required: ['action'], additionalProperties: false, properties: {
      action: { type: 'string', enum: actions }, win: { type: 'string', enum: ratings }, risk: { type: 'string', enum: ratings },
      baselineMs: { type: 'number', exclusiveMinimum: 0 }, afterMs: { type: 'number', exclusiveMinimum: 0 },
      ...Object.fromEntries(['id', 'protocol', 'evidence', 'owner', 'worktree', 'pr', ...checks].map(k => [k, { type: 'string', minLength: 1 }]))
    } },
    async execute(input, { thread }) {
      const hunt = hunts.get(thread.id)
      if (!hunt) return 'No active audit. Only the user can start one from Audit: Start.'
      function text(key: string) {
        const value = input[key]
        if (typeof value !== 'string' || !value.trim()) throw Error(`Provide ${key}.`)
        return value.trim()
      }
      function ms(key: string) {
        const n = input[key]
        if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) throw Error(`Provide positive ${key}.`)
        return n
      }
      const action = text('action')
      if (!actions.includes(action)) throw Error('Unknown action.')
      if (action === 'finish' || action === 'cancel') stop(thread.id)
      else if (action === 'wait') {
        if (!hunt.waiting) hunt.last = Date.now()
        hunt.waiting = true
      } else if (action === 'progress') {
        const evidence = text('evidence')
        if (!hunt.evidence.has(evidence)) hunt.last = Date.now()
        hunt.evidence.add(evidence)
      } else if (action !== 'status') {
        const id = text('id')
        const row = hunt.rows.get(id)
        if (action === 'baseline' || action === 'rate') {
          const win = text('win'), risk = text('risk')
          if (!ratings.includes(win) || !ratings.includes(risk)) throw Error('Use high, medium or low.')
          if (action === 'baseline') {
            if (row) throw Error('Use a new id for a new baseline.')
            hunt.rows.set(id, { id, win, risk, baselineMs: ms('baselineMs'), protocol: text('protocol'), evidence: text('evidence') })
          } else {
            if (!row) throw Error('Record a baseline first.')
            Object.assign(row, { win, risk })
          }
        } else if (!row) throw Error('Record a baseline first.')
        else if (action === 'assign') {
          const owner = text('owner'), worktree = text('worktree')
          if (row.owner || [...hunt.rows.values()].some(r => r.owner === owner || r.worktree === worktree)) throw Error('Use one distinct owner and worktree per candidate.')
          Object.assign(row, { owner, worktree })
        } else if (action === 'verify') {
          const afterMs = ms('afterMs')
          if (!row.owner || text('protocol') !== row.protocol || afterMs >= row.baselineMs) throw Error('Require an assignment and a matched improvement.')
          const results = checks.map(key => {
            const result = text(key)
            if (!/^pass:\s*\S/i.test(result)) throw Error(`Require ${key} in the form 'pass: supporting evidence'.`)
            return `${key}: ${result}`
          })
          const body = [firstLine, `${row.baselineMs} ms → ${afterMs} ms (${(row.baselineMs / afterMs).toFixed(2)}×)`, row.protocol, row.evidence, text('evidence'), ...results].join('\n\n')
          Object.assign(row, { afterMs, body, win: row.baselineMs / afterMs >= 10 ? 'high' : 'medium' })
        } else {
          const pr = text('pr')
          if (!row.body || !/^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+$/.test(pr)) throw Error('Verify first and provide the GitHub PR URL.')
          row.pr = pr
        }
        hunt.last = Date.now()
      }
      return JSON.stringify({ active: hunts.has(thread.id), waiting: hunt.waiting, ranking: ranking(hunt) })
    }
  })
}
