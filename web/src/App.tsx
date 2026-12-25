import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  MILESTONE_STATUS,
  PROJECT_STATUS,
  actions,
  connectFreighter,
  fmtAmount,
  listProjects,
  short,
  type MilestoneInput,
  type Project,
} from './chain'
import { CONTRACT_ID, DEMO_ACCOUNTS, EXPLORER, NATIVE_SAC } from './config'
import './App.css'

type Notice = { kind: 'ok' | 'err' | 'info'; text: string; hash?: string } | null

type RecipientDraft = { address: string; pct: string }
type MilestoneDraft = { title: string; amount: string; recipients: RecipientDraft[] }

const defaultDraft = (): MilestoneDraft[] => [
  {
    title: 'Design',
    amount: '300',
    recipients: [
      { address: DEMO_ACCOUNTS.dev, pct: '60' },
      { address: DEMO_ACCOUNTS.designer, pct: '30' },
      { address: DEMO_ACCOUNTS.pm, pct: '10' },
    ],
  },
  {
    title: 'Build',
    amount: '700',
    recipients: [
      { address: DEMO_ACCOUNTS.dev, pct: '60' },
      { address: DEMO_ACCOUNTS.designer, pct: '30' },
      { address: DEMO_ACCOUNTS.pm, pct: '10' },
    ],
  },
]

function toStroops(xlm: string): bigint {
  const [w, f = ''] = xlm.trim().split('.')
  if (!/^\d*$/.test(w) || !/^\d*$/.test(f) || f.length > 7) throw new Error('Invalid amount: ' + xlm)
  return BigInt(w || '0') * 10_000_000n + BigInt((f + '0000000').slice(0, 7))
}

function Addr({ a }: { a: string }) {
  return (
    <a className="mono" href={EXPLORER + '/account/' + a} target="_blank" rel="noreferrer" title={a}>
      {short(a)}
    </a>
  )
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [wallet, setWallet] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [resolvePct, setResolvePct] = useState<Record<string, string>>({})

  const [title, setTitle] = useState('Website redesign')
  const [lead, setLead] = useState(DEMO_ACCOUNTS.lead)
  const [arbiter, setArbiter] = useState(DEMO_ACCOUNTS.arbiter)
  const [token, setToken] = useState(NATIVE_SAC)
  const [drafts, setDrafts] = useState<MilestoneDraft[]>(defaultDraft)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const ps = await listProjects()
      setProjects(ps)
      setSelected((s) => (s === null && ps.length ? Number(ps[ps.length - 1].id) : s))
    } catch (e) {
      setNotice({ kind: 'err', text: 'Could not read testnet: ' + (e as Error).message })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const project = useMemo(
    () => projects.find((p) => Number(p.id) === selected) ?? null,
    [projects, selected],
  )

  const role = useMemo(() => {
    if (!project || !wallet) return 'viewer'
    if (wallet === project.client) return 'client'
    if (wallet === project.lead) return 'lead'
    if (wallet === project.arbiter) return 'arbiter'
    if (project.milestones.some((m) => m.recipients.some((r) => r.address === wallet))) return 'recipient'
    return 'viewer'
  }, [project, wallet])

  async function connect() {
    try {
      const a = await connectFreighter()
      setWallet(a)
      setNotice({ kind: 'ok', text: 'Connected ' + short(a) })
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message })
    }
  }

  async function run(label: string, fn: () => Promise<{ hash: string; returnValue?: unknown }>) {
    setBusy(label)
    setNotice({ kind: 'info', text: label + '… confirm in Freighter' })
    try {
      const res = await fn()
      setNotice({ kind: 'ok', text: label + ' confirmed on testnet', hash: res.hash })
      await refresh()
      return res
    } catch (e) {
      setNotice({ kind: 'err', text: label + ' failed: ' + (e as Error).message })
    } finally {
      setBusy(null)
    }
  }

  async function create() {
    if (!wallet) return setNotice({ kind: 'err', text: 'Connect Freighter to create a project.' })
    try {
      const milestones: MilestoneInput[] = drafts.map((d) => ({
        title: d.title,
        amount: toStroops(d.amount),
        recipients: d.recipients.map((r) => ({ address: r.address.trim(), bps: Math.round(Number(r.pct) * 100) })),
      }))
      for (const m of milestones) {
        const sum = m.recipients.reduce((a, r) => a + r.bps, 0)
        if (sum !== 10_000) throw new Error('Shares for "' + m.title + '" add up to ' + sum / 100 + '%, need 100%')
      }
      const res = await run('Create project', () => actions.createProject(wallet, lead.trim(), arbiter.trim(), token.trim(), title, milestones))
      if (res && res.returnValue !== undefined) {
        const rv = res.returnValue as { value?: bigint } | bigint
        const id = typeof rv === 'bigint' ? rv : rv.value
        if (id !== undefined) setSelected(Number(id))
      }
      setShowCreate(false)
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message })
    }
  }

  const totals = useMemo(() => {
    let escrowed = 0n
    let released = 0n
    for (const p of projects) {
      released += p.released
      if (p.status === 1) escrowed += p.total - p.released - p.refunded
    }
    return { escrowed, released }
  }, [projects])

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <div className="logo">◎</div>
          <div>
            <h1>OrbitSplit</h1>
            <p>Milestone escrow with automatic team payout splits · Stellar Testnet</p>
          </div>
        </div>
        <div className="top-actions">
          <a className="pill" href={EXPLORER + '/contract/' + CONTRACT_ID} target="_blank" rel="noreferrer" title={CONTRACT_ID}>
            Contract {short(CONTRACT_ID)}
          </a>
          {wallet ? (
            <span className="pill ok">
              <Addr a={wallet} />
            </span>
          ) : (
            <button className="primary" onClick={connect}>
              Connect Freighter
            </button>
          )}
        </div>
      </header>

      <section className="stats">
        <div>
          <span>Projects on-chain</span>
          <strong>{projects.length}</strong>
        </div>
        <div>
          <span>Currently in escrow</span>
          <strong>{fmtAmount(totals.escrowed)} XLM</strong>
        </div>
        <div>
          <span>Paid out to teams</span>
          <strong>{fmtAmount(totals.released)} XLM</strong>
        </div>
        <div>
          <span>Your role on selected project</span>
          <strong className="cap">{role}</strong>
        </div>
      </section>

      {notice && (
        <div className={'notice ' + notice.kind}>
          {notice.text}
          {notice.hash && (
            <>
              {' · '}
              <a href={EXPLORER + '/tx/' + notice.hash} target="_blank" rel="noreferrer">
                view transaction
              </a>
            </>
          )}
          <button className="link" onClick={() => setNotice(null)}>
            dismiss
          </button>
        </div>
      )}

      <main className="grid">
        <aside className="panel list">
          <div className="panel-head">
            <h2>Projects</h2>
            <div>
              <button className="ghost" onClick={() => void refresh()} disabled={loading}>
                {loading ? 'Loading…' : 'Refresh'}
              </button>
              <button className="primary" onClick={() => setShowCreate((v) => !v)}>
                {showCreate ? 'Close' : 'New'}
              </button>
            </div>
          </div>
          {projects.length === 0 && !loading && <p className="muted">No projects yet.</p>}
          <ul>
            {[...projects].reverse().map((p) => (
              <li key={String(p.id)}>
                <button
                  className={'item' + (Number(p.id) === selected ? ' active' : '')}
                  onClick={() => {
                    setSelected(Number(p.id))
                    setShowCreate(false)
                  }}
                >
                  <div className="item-top">
                    <span>#{String(p.id)}</span>
                    <span className={'badge s' + p.status}>{PROJECT_STATUS[p.status]}</span>
                  </div>
                  <div className="item-title">{p.title}</div>
                  <div className="muted small">
                    {fmtAmount(p.total)} XLM · {p.milestones.length} milestones
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="panel detail">
          {showCreate ? (
            <div>
              <h2>Create a project</h2>
              <p className="muted">
                You are the client. Name the lead contributor and a neutral arbiter, then define milestones and how each
                milestone's payment is split across the team.
              </p>
              <div className="form-row">
                <label>
                  Project title
                  <input value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label>
                  Token contract (SAC)
                  <input className="mono" value={token} onChange={(e) => setToken(e.target.value)} />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Lead contributor
                  <input className="mono" value={lead} onChange={(e) => setLead(e.target.value)} />
                </label>
                <label>
                  Arbiter
                  <input className="mono" value={arbiter} onChange={(e) => setArbiter(e.target.value)} />
                </label>
              </div>
              {drafts.map((d, i) => (
                <div className="milestone-draft" key={i}>
                  <div className="form-row">
                    <label>
                      Milestone {i + 1}
                      <input
                        value={d.title}
                        onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                      />
                    </label>
                    <label>
                      Amount (XLM)
                      <input
                        value={d.amount}
                        onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
                      />
                    </label>
                  </div>
                  {d.recipients.map((r, k) => (
                    <div className="recipient-row" key={k}>
                      <input
                        className="mono"
                        placeholder="G… recipient address"
                        value={r.address}
                        onChange={(e) =>
                          setDrafts(
                            drafts.map((x, j) =>
                              j === i
                                ? { ...x, recipients: x.recipients.map((y, l) => (l === k ? { ...y, address: e.target.value } : y)) }
                                : x,
                            ),
                          )
                        }
                      />
                      <input
                        className="pct"
                        value={r.pct}
                        onChange={(e) =>
                          setDrafts(
                            drafts.map((x, j) =>
                              j === i
                                ? { ...x, recipients: x.recipients.map((y, l) => (l === k ? { ...y, pct: e.target.value } : y)) }
                                : x,
                            ),
                          )
                        }
                      />
                      <span>%</span>
                    </div>
                  ))}
                  <button
                    className="ghost small"
                    onClick={() =>
                      setDrafts(
                        drafts.map((x, j) =>
                          j === i ? { ...x, recipients: [...x.recipients, { address: '', pct: '0' }] } : x,
                        ),
                      )
                    }
                  >
                    + recipient
                  </button>
                </div>
              ))}
              <div className="actions">
                <button className="ghost" onClick={() => setDrafts([...drafts, { title: '', amount: '', recipients: [{ address: '', pct: '100' }] }])}>
                  + milestone
                </button>
                <button className="primary" disabled={!wallet || busy !== null} onClick={() => void create()}>
                  Create project
                </button>
              </div>
              {!wallet && <p className="muted small">Connect Freighter (Test Net) to sign.</p>}
            </div>
          ) : project ? (
            <div>
              <div className="detail-head">
                <div>
                  <h2>
                    #{String(project.id)} · {project.title}
                  </h2>
                  <span className={'badge s' + project.status}>{PROJECT_STATUS[project.status]}</span>
                </div>
                <div className="muted small">
                  Created {new Date(Number(project.created_at) * 1000).toLocaleString()}
                </div>
              </div>

              <div className="parties">
                <div>
                  <span>Client</span>
                  <Addr a={project.client} />
                </div>
                <div>
                  <span>Lead</span>
                  <Addr a={project.lead} />
                </div>
                <div>
                  <span>Arbiter</span>
                  <Addr a={project.arbiter} />
                </div>
                <div>
                  <span>Token</span>
                  <a className="mono" href={EXPLORER + '/contract/' + project.token} target="_blank" rel="noreferrer">
                    {project.token === NATIVE_SAC ? 'XLM (native)' : short(project.token)}
                  </a>
                </div>
              </div>

              <div className="money">
                <div>
                  <span>Budget</span>
                  <strong>{fmtAmount(project.total)}</strong>
                </div>
                <div>
                  <span>Released to team</span>
                  <strong>{fmtAmount(project.released)}</strong>
                </div>
                <div>
                  <span>Refunded to client</span>
                  <strong>{fmtAmount(project.refunded)}</strong>
                </div>
                <div>
                  <span>Still in escrow</span>
                  <strong>
                    {fmtAmount(project.status === 1 ? project.total - project.released - project.refunded : 0n)}
                  </strong>
                </div>
              </div>
              <div className="bar">
                <div className="bar-rel" style={{ width: Number((project.released * 1000n) / project.total) / 10 + '%' }} />
                <div className="bar-ref" style={{ width: Number((project.refunded * 1000n) / project.total) / 10 + '%' }} />
              </div>

              {project.status === 0 && (
                <div className="actions">
                  <button
                    className="primary"
                    disabled={!wallet || busy !== null}
                    onClick={() => wallet && void run('Fund escrow', () => actions.fund(wallet, Number(project.id)))}
                  >
                    Fund escrow ({fmtAmount(project.total)} XLM)
                  </button>
                  <button
                    className="ghost"
                    disabled={!wallet || busy !== null}
                    onClick={() => wallet && void run('Cancel project', () => actions.cancel(wallet, Number(project.id)))}
                  >
                    Cancel
                  </button>
                </div>
              )}

              <h3>Milestones</h3>
              <div className="milestones">
                {project.milestones.map((m, i) => {
                  const key = String(project.id) + ':' + i
                  const open = m.status === 0 || m.status === 1
                  return (
                    <div className="milestone" key={i}>
                      <div className="milestone-head">
                        <div>
                          <strong>
                            {i + 1}. {m.title}
                          </strong>
                          <span className="muted"> · {fmtAmount(m.amount)} XLM</span>
                        </div>
                        <span className={'badge m' + m.status}>{MILESTONE_STATUS[m.status]}</span>
                      </div>
                      <table>
                        <thead>
                          <tr>
                            <th>Recipient</th>
                            <th>Share</th>
                            <th>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {m.recipients.map((r) => (
                            <tr key={r.address}>
                              <td>
                                <Addr a={r.address} />
                              </td>
                              <td>{r.bps / 100}%</td>
                              <td>{fmtAmount((m.amount * BigInt(r.bps)) / 10_000n)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {project.status === 1 && (
                        <div className="actions">
                          {m.status === 0 && (
                            <button
                              className="ghost"
                              disabled={!wallet || busy !== null}
                              onClick={() => wallet && void run('Submit milestone', () => actions.submit(wallet, Number(project.id), i))}
                            >
                              Submit work (lead)
                            </button>
                          )}
                          {open && (
                            <>
                              <button
                                className="primary"
                                disabled={!wallet || busy !== null}
                                onClick={() => wallet && void run('Approve & split payout', () => actions.approve(wallet, Number(project.id), i))}
                              >
                                Approve & pay team (client)
                              </button>
                              <button
                                className="danger"
                                disabled={!wallet || busy !== null}
                                onClick={() => wallet && void run('Open dispute', () => actions.dispute(wallet, Number(project.id), i))}
                              >
                                Dispute
                              </button>
                            </>
                          )}
                          {m.status === 3 && (
                            <div className="resolve">
                              <label>
                                Refund to client (%)
                                <input
                                  className="pct"
                                  value={resolvePct[key] ?? '50'}
                                  onChange={(e) => setResolvePct({ ...resolvePct, [key]: e.target.value })}
                                />
                              </label>
                              <button
                                className="primary"
                                disabled={!wallet || busy !== null}
                                onClick={() =>
                                  wallet &&
                                  void run('Resolve dispute', () =>
                                    actions.resolve(wallet, Number(project.id), i, Math.round(Number(resolvePct[key] ?? '50') * 100)),
                                  )
                                }
                              >
                                Resolve (arbiter)
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              {!wallet && (
                <p className="muted small">
                  Read-only mode: everything above is live state read from Stellar Testnet RPC. Connect Freighter on Test
                  Net to sign actions.
                </p>
              )}
            </div>
          ) : (
            <p className="muted">{loading ? 'Reading contract state from testnet…' : 'Select a project.'}</p>
          )}
        </section>
      </main>

      <section className="panel how">
        <h3>How it works</h3>
        <ol>
          <li>
            <strong>Create.</strong> The client defines milestones and each milestone's payout split (shares must total
            100%).
          </li>
          <li>
            <strong>Fund.</strong> The full budget moves into the contract in one transaction.
          </li>
          <li>
            <strong>Submit.</strong> The lead marks a milestone delivered.
          </li>
          <li>
            <strong>Approve.</strong> The client approves and the contract pays every recipient atomically, in the same
            transaction.
          </li>
          <li>
            <strong>Dispute.</strong> Client or lead can freeze a milestone; the arbiter splits it between a client refund
            and the team.
          </li>
        </ol>
        <p className="muted small">
          Demo accounts (public keys): client <span className="mono">{short(DEMO_ACCOUNTS.client)}</span>, lead{' '}
          <span className="mono">{short(DEMO_ACCOUNTS.lead)}</span>, arbiter{' '}
          <span className="mono">{short(DEMO_ACCOUNTS.arbiter)}</span>. Project #0 shows a completed run including a
          resolved dispute; project #1 is funded with milestone 1 submitted, ready to approve.
        </p>
      </section>
    </div>
  )
}
