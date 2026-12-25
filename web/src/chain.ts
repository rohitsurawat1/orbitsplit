import { Buffer } from 'buffer'
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk'
import {
  getAddress,
  getNetwork,
  isConnected,
  requestAccess,
  signTransaction,
} from '@stellar/freighter-api'
import { CONTRACT_ID, NETWORK_PASSPHRASE, RPC_URL } from './config'

if (typeof window !== 'undefined') {
  ;(window as unknown as { Buffer: typeof Buffer }).Buffer ||= Buffer
}

export const server = new rpc.Server(RPC_URL)
const contract = new Contract(CONTRACT_ID)

export type Recipient = { address: string; bps: number }
export type Milestone = {
  title: string
  amount: bigint
  recipients: Recipient[]
  status: number
  updated_at: bigint
}
export type Project = {
  id: bigint
  client: string
  lead: string
  arbiter: string
  token: string
  title: string
  total: bigint
  released: bigint
  refunded: bigint
  status: number
  milestones: Milestone[]
  created_at: bigint
}
export type MilestoneInput = { title: string; amount: bigint; recipients: Recipient[] }

export const PROJECT_STATUS = ['Created', 'Funded', 'Completed', 'Cancelled']
export const MILESTONE_STATUS = ['Pending', 'Submitted', 'Released', 'Disputed', 'Refunded']

export const ERRORS: Record<number, string> = {
  1: 'Project not found',
  2: 'A project needs between 1 and 20 milestones',
  3: 'Each milestone needs between 1 and 10 recipients',
  4: 'Amounts must be greater than zero',
  5: 'Recipient shares must add up to exactly 100%',
  6: 'A recipient appears twice in the same milestone',
  7: 'The arbiter must be different from the client and the lead',
  8: 'Titles are limited to 120 characters',
  9: 'That action is not allowed in the current status',
  10: 'Milestone not found',
  11: 'Only the client or the lead can open a dispute',
  12: 'Refund share must be between 0% and 100%',
  13: 'That milestone is not under dispute',
}

function friendly(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err)
  const m = msg.match(/Error\(Contract, #(\d+)\)/)
  if (m && ERRORS[Number(m[1])]) return new Error(ERRORS[Number(m[1])])
  return new Error(msg)
}

/** Read-only simulation. Uses a throwaway source account, so no wallet is needed. */
async function simulateRead<T>(method: string, args: xdr.ScVal[] = []): Promise<T> {
  const source = new Account(Keypair.random().publicKey(), '0')
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw friendly(sim.error)
  if (!sim.result) throw new Error('Empty simulation result')
  return scValToNative(sim.result.retval) as T
}

function unwrap<T>(v: unknown): T {
  // Contract functions returning Result<T, Error> decode to { tag, values }.
  if (v && typeof v === 'object' && 'tag' in (v as Record<string, unknown>)) {
    const r = v as { tag: string; values?: unknown[] }
    if (r.tag === 'Err') throw new Error('Contract returned an error')
    return (r.values ? r.values[0] : undefined) as T
  }
  return v as T
}

export async function projectCount(): Promise<number> {
  return Number(await simulateRead<bigint>('project_count'))
}

export async function getProject(id: number): Promise<Project> {
  const raw = await simulateRead<unknown>('get_project', [nativeToScVal(BigInt(id), { type: 'u64' })])
  return unwrap<Project>(raw)
}

export async function listProjects(): Promise<Project[]> {
  const n = await projectCount()
  const ids = Array.from({ length: n }, (_, i) => i)
  return Promise.all(ids.map(getProject))
}

export async function projectsBy(role: 'client' | 'lead', address: string): Promise<number[]> {
  const method = role === 'client' ? 'projects_by_client' : 'projects_by_lead'
  const ids = await simulateRead<bigint[]>(method, [new Address(address).toScVal()])
  return ids.map(Number)
}

// ------------------------------------------------------------------ wallet

export async function connectFreighter(): Promise<string> {
  const conn = await isConnected()
  if (!conn.isConnected) {
    throw new Error('Freighter wallet not detected. Install it from freighter.app, or use read-only mode.')
  }
  const access = await requestAccess()
  if (access.error) throw new Error(String(access.error))
  const net = await getNetwork()
  if (net.networkPassphrase && net.networkPassphrase !== NETWORK_PASSPHRASE) {
    throw new Error('Switch Freighter to Test Net, then reconnect.')
  }
  const addr = access.address || (await getAddress()).address
  if (!addr) throw new Error('Freighter did not return an address')
  return addr
}

export type TxResult = { hash: string; returnValue: unknown }

/** Build, simulate, sign with Freighter, submit, and wait for confirmation. */
export async function invoke(source: string, method: string, args: xdr.ScVal[]): Promise<TxResult> {
  const account = await server.getAccount(source)
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(contract.call(method, ...args))
    .setTimeout(120)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw friendly(sim.error)
  const prepared = rpc.assembleTransaction(tx, sim).build()
  const signed = await signTransaction(prepared.toXDR(), {
    networkPassphrase: NETWORK_PASSPHRASE,
    address: source,
  })
  if (signed.error) throw new Error(String(signed.error))
  const sent = await server.sendTransaction(
    TransactionBuilder.fromXDR(signed.signedTxXdr, NETWORK_PASSPHRASE),
  )
  if (sent.status === 'ERROR') throw new Error('Transaction rejected by RPC: ' + JSON.stringify(sent.errorResult))
  for (let i = 0; i < 40; i++) {
    const res = await server.getTransaction(sent.hash)
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return { hash: sent.hash, returnValue: res.returnValue ? scValToNative(res.returnValue) : undefined }
    }
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error('Transaction failed on-chain: ' + sent.hash)
    }
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('Timed out waiting for confirmation: ' + sent.hash)
}

const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: 'u64' })
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' })
const addr = (a: string) => new Address(a).toScVal()

export const actions = {
  createProject: (
    client: string,
    lead: string,
    arbiter: string,
    token: string,
    title: string,
    milestones: MilestoneInput[],
  ) =>
    invoke(client, 'create_project', [
      addr(client),
      addr(lead),
      addr(arbiter),
      addr(token),
      nativeToScVal(title, { type: 'string' }),
      xdr.ScVal.scvVec(
        milestones.map((m) =>
          xdr.ScVal.scvMap([
            new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('amount'), val: nativeToScVal(m.amount, { type: 'i128' }) }),
            new xdr.ScMapEntry({
              key: xdr.ScVal.scvSymbol('recipients'),
              val: xdr.ScVal.scvVec(
                m.recipients.map((r) =>
                  xdr.ScVal.scvMap([
                    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('address'), val: addr(r.address) }),
                    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('bps'), val: u32(r.bps) }),
                  ]),
                ),
              ),
            }),
            new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('title'), val: nativeToScVal(m.title, { type: 'string' }) }),
          ]),
        ),
      ),
    ]),
  fund: (client: string, id: number) => invoke(client, 'fund', [u64(id)]),
  submit: (lead: string, id: number, index: number) => invoke(lead, 'submit_milestone', [u64(id), u32(index)]),
  approve: (client: string, id: number, index: number) => invoke(client, 'approve_milestone', [u64(id), u32(index)]),
  dispute: (caller: string, id: number, index: number) =>
    invoke(caller, 'dispute_milestone', [u64(id), u32(index), addr(caller)]),
  resolve: (arbiter: string, id: number, index: number, clientBps: number) =>
    invoke(arbiter, 'resolve_dispute', [u64(id), u32(index), u32(clientBps)]),
  cancel: (client: string, id: number) => invoke(client, 'cancel_unfunded', [u64(id)]),
}

export function fmtAmount(stroops: bigint): string {
  const neg = stroops < 0n
  const v = neg ? -stroops : stroops
  const whole = v / 10_000_000n
  const frac = (v % 10_000_000n).toString().padStart(7, '0').replace(/0+$/, '')
  return (neg ? '-' : '') + whole.toLocaleString('en-US') + (frac ? '.' + frac : '')
}

export function short(a: string): string {
  return a ? a.slice(0, 5) + '…' + a.slice(-4) : ''
}
