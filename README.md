# OrbitSplit

**Milestone escrow with automatic multi-party payout splits, on Stellar (Soroban).**

OrbitSplit lets a client lock a whole project budget in escrow on Stellar and release it milestone by milestone. Each milestone carries its own payout split, for example developer 60%, designer 30%, project manager 10%. When the client approves a milestone, the contract pays every team member **atomically, in the same transaction**. If something goes wrong, the client or the lead can open a dispute, and a neutral arbiter splits that milestone between a refund to the client and a payout to the team.

Built for **Stellar Hacks: Full Orbit** (DoraHacks, December 2026).

![OrbitSplit web app reading live Stellar Testnet state](docs/screenshot.png)

---

## Live on Stellar Testnet

| Item | Value |
| --- | --- |
| **Contract ID** | [`CCXTMWOYZQBCJ4INJSKDXS3COM6HDFSPIEAXLG2BFCPD44KQ5DJGWG7P`](https://stellar.expert/explorer/testnet/contract/CCXTMWOYZQBCJ4INJSKDXS3COM6HDFSPIEAXLG2BFCPD44KQ5DJGWG7P) |
| Network | Stellar Testnet (Protocol 30), RPC `https://soroban-testnet.stellar.org` |
| Token used | Native XLM via its Stellar Asset Contract [`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |
| WASM size | 16,922 bytes |

### Verified testnet transactions

All hashes below were checked against Horizon Testnet (`successful: true`) on Dec 25, 2026.

| # | Step | Signed by | Transaction |
| --- | --- | --- | --- |
| 1 | Deploy OrbitSplit contract | deployer | [`5acaab7a…d7d406`](https://stellar.expert/explorer/testnet/tx/5acaab7a09117b5d304f5c6670f5b38e11bf1d2324c6dd480a1cb631fdd7d406) |
| 2 | Create project #0 "Marketing site for a remote team" (1,000 XLM, 2 milestones, split 60/30/10) | client | [`66b6c81b…1ec0e`](https://stellar.expert/explorer/testnet/tx/66b6c81bafd354103c071452bccec1dfd13c23520c6766d5ea7743313d71ec0e) |
| 3 | Fund project #0 (1,000 XLM into escrow) | client | [`067a9733…462b`](https://stellar.expert/explorer/testnet/tx/067a97334fcf16ea2fe15bc1fba04aa51bf816977de5b62e16e1ab4747b6462b) |
| 4 | Lead submits milestone 0 "Design" | lead | [`6db00e52…5ee0`](https://stellar.expert/explorer/testnet/tx/6db00e5265c0d725d66352dec8533b0e146143ec8be7ae133d174c7b7d2c5ee0) |
| 5 | Client approves milestone 0, so 300 XLM is split 180 / 90 / 30 | client | [`4193c5ae…1d54`](https://stellar.expert/explorer/testnet/tx/4193c5aeada7b04b960d9e6790bdfcce9a18a85a02348b187a31950418c51d54) |
| 6 | Lead submits milestone 1 "Build" | lead | [`7a934d1a…0423`](https://stellar.expert/explorer/testnet/tx/7a934d1ae5d6bd6fba23987767dc0c63826d62c5a36aea8965a3c97a38a30423) |
| 7 | Client disputes milestone 1 | client | [`31101b1e…d167`](https://stellar.expert/explorer/testnet/tx/31101b1e03ce040bab2f725df5f563431ea631413b45d05e970d3da381c3d167) |
| 8 | Arbiter resolves with 30% refund: 210 XLM back to client, 490 XLM split 294 / 147 / 49 | arbiter | [`d22ce9a3…e256`](https://stellar.expert/explorer/testnet/tx/d22ce9a3f5d9a25a7c3008299d935a63432e7693ec29d8598e63c329a9cfe256) |
| 9 | Create project #1 "Open demo: mobile app sprint" (1,000 XLM, 3 milestones) | client | [`f9204d2d…9a60`](https://stellar.expert/explorer/testnet/tx/f9204d2d35bf34ce4396a9f8b7ab41ec16c94efd23896c8963a5daf610d49a60) |
| 10 | Fund project #1 | client | [`02698827…021a`](https://stellar.expert/explorer/testnet/tx/0269882762cca618c6fc9888e7262a9a95097f36e5973ee996bea4de0b4b021a) |
| 11 | Lead submits project #1 milestone 0 | lead | [`1919472c…edb7`](https://stellar.expert/explorer/testnet/tx/1919472cb0c2d680bd52a05a70f144c182b31aa49a7ed959ccaf0e246ae7edb7) |

Full hashes:

```
deploy            5acaab7a09117b5d304f5c6670f5b38e11bf1d2324c6dd480a1cb631fdd7d406
create #0         66b6c81bafd354103c071452bccec1dfd13c23520c6766d5ea7743313d71ec0e
fund #0           067a97334fcf16ea2fe15bc1fba04aa51bf816977de5b62e16e1ab4747b6462b
submit #0/0       6db00e5265c0d725d66352dec8533b0e146143ec8be7ae133d174c7b7d2c5ee0
approve #0/0      4193c5aeada7b04b960d9e6790bdfcce9a18a85a02348b187a31950418c51d54
submit #0/1       7a934d1ae5d6bd6fba23987767dc0c63826d62c5a36aea8965a3c97a38a30423
dispute #0/1      31101b1e03ce040bab2f725df5f563431ea631413b45d05e970d3da381c3d167
resolve #0/1      d22ce9a3f5d9a25a7c3008299d935a63432e7693ec29d8598e63c329a9cfe256
create #1         f9204d2d35bf34ce4396a9f8b7ab41ec16c94efd23896c8963a5daf610d49a60
fund #1           0269882762cca618c6fc9888e7262a9a95097f36e5973ee996bea4de0b4b021a
submit #1/0       1919472cb0c2d680bd52a05a70f144c182b31aa49a7ed959ccaf0e246ae7edb7
```

Resulting on-chain state: project #0 is **Completed** (790 XLM released to the team, 210 XLM refunded to the client). Project #1 is **Funded**, with milestone 0 submitted and waiting for the client's approval, so judges can try the approve flow themselves.

Demo accounts (public keys only):

| Role | Address |
| --- | --- |
| Client | `GC66G32BMVI5ZSNDPQ6HLVA5RQS7YBFZO6TNUDUD7D7TW4LLNAMPLSAL` |
| Lead | `GCQJ2DM5UENKCFGUZ5KFNI4YURP6AL4LIPB2ZQOXOH5NM4LM37Y6FJIP` |
| Arbiter | `GDY3BYOOLEQXGPVLFZ4SWIOTAVT3T3BXYNLHTXDDMXOVJN7IXI23JHGJ` |
| Developer (60%) | `GCZIGQR4U3DIVCEX6RBBAKTE4Q3DPJNZDRBUBFV2IHWCHB3WS5HSVYLO` |
| Designer (30%) | `GBPGOPBRW6AD4QMJNL3FI6YQOST2WDYD3W66MBETCGISNIYBEKFYNVS5` |
| PM (10%) | `GDVISQ5LRGPDRHZQRYGZKISFM7WI7OHCBKOAHETPFYJXME34ESSCOHRW` |

---

## Problem

Remote freelancers and small agencies usually work in teams: a developer, a designer, a project manager. Today a client pays one person, who then forwards shares to the others by hand. That causes three problems:

1. **Trust.** Freelancers deliver work before they are paid, and clients pay before they see the work.
2. **Middlemen and fees.** Escrow platforms and cross-border transfers take a cut and settle in days.
3. **Manual splits.** The person who receives the money has to split it and pay everyone else, which causes delays and disputes inside the team.

## Solution

OrbitSplit puts the whole agreement on-chain:

- The **client** creates a project with milestones. Each milestone has an amount and a list of recipients with percentage shares.
- The client **funds** the full budget once. The contract holds it.
- The **lead** submits a milestone when the work is delivered.
- The client **approves**, and the contract pays every recipient their share in one atomic transaction. Nobody forwards money by hand.
- If there is a disagreement, the client or the lead **disputes** the milestone. Funds stay locked until the **arbiter** decides what percentage goes back to the client. The rest is split among the team by the same shares.

Stellar fits this well: settlement takes about 5 seconds, fees are a fraction of a cent, and any Stellar Asset Contract token works (XLM, USDC, EURC, and others), which suits cross-border teams.

**Who it is for:** remote freelancers and small agencies, clients hiring distributed teams, DAOs and open-source teams paying contributors per milestone, and hackathon or bounty organizers paying teams.

## Architecture

```
 ┌────────────────────────────┐        Freighter wallet (signs)
 │  OrbitSplit web app        │◄──────────────────────────────────┐
 │  React + Vite + TS         │                                   │
 │  @stellar/stellar-sdk 17.4 │                                   │
 └─────────────┬──────────────┘                                   │
               │ read-only simulation (no wallet needed)          │
               ▼                                                  │
 ┌────────────────────────────┐   signed transactions             │
 │ Stellar Testnet RPC        │◄──────────────────────────────────┘
 │ soroban-testnet.stellar.org│
 └─────────────┬──────────────┘
               ▼
 ┌──────────────────────────────────────────────┐
 │ OrbitSplit Soroban contract (Rust)           │
 │  create_project ─► fund ─► submit_milestone  │
 │        │                     │               │
 │        │             approve_milestone ──► split payout to recipients
 │        │                     │               │
 │        │             dispute_milestone       │
 │        │                     ▼               │
 │        │             resolve_dispute ──► refund client + split to team
 │  persistent storage: Project(id), indexes by client / lead
 └─────────────┬────────────────────────────────┘
               │ token::Client transfers
               ▼
 ┌────────────────────────────┐
 │ Stellar Asset Contract     │  (native XLM, or USDC / EURC / ...)
 └────────────────────────────┘
```

### Contract interface

| Function | Auth | Description |
| --- | --- | --- |
| `create_project(client, lead, arbiter, token, title, milestones)` | client | Validates milestones and shares, stores the project as `Created`. |
| `fund(project_id)` | client | Moves the full budget from the client into the contract. |
| `submit_milestone(project_id, index)` | lead | Marks a milestone as delivered. |
| `approve_milestone(project_id, index)` | client | Pays the milestone to its recipients by basis-point shares. |
| `dispute_milestone(project_id, index, caller)` | client or lead | Freezes a milestone until the arbiter rules. |
| `resolve_dispute(project_id, index, client_bps)` | arbiter | Refunds `client_bps` to the client and splits the rest among recipients. |
| `cancel_unfunded(project_id)` | client | Cancels a project that was never funded. |
| `get_project`, `project_count`, `projects_by_client`, `projects_by_lead`, `preview_split` | none | Read-only views. |

Safety rules enforced on-chain:

- Recipient shares must add up to exactly 10,000 bps (100%), each share above 0, no duplicate recipients.
- 1–20 milestones per project, 1–10 recipients per milestone, amounts above zero.
- The arbiter must be different from the client and the lead.
- Rounding: the last recipient receives the remainder, so payouts always equal the milestone amount exactly.
- Strict state machine: no double funding, no double approval, disputed milestones cannot be approved directly, disputes can be resolved only once.
- Storage TTL is extended on every read and write (about 120 days).

Contract events: `ProjectCreated`, `ProjectFunded`, `MilestoneSubmitted`, `MilestoneReleased`, `MilestoneDisputed`, `DisputeResolved`, `ProjectCancelled`.

### Repository layout

```
contracts/orbit-split/     Soroban contract (Rust) + unit tests
packages/orbit-split/      TypeScript bindings generated by Stellar CLI from the deployed contract
web/                       React + Vite frontend (Freighter signing, read-only mode)
scripts/read_state.sh      Read-only CLI check of live testnet state
docs/screenshot.png        Web app screenshot
```

## How to run

Prerequisites: Rust (1.91+), Stellar CLI 30.x (`wasm32v1-none` target), Node.js 22.12+.

### 1. Contract: test and build

```bash
cargo test                 # 14 unit tests
stellar contract build     # -> target/wasm32v1-none/release/orbit_split.wasm
```

### 2. Web app

```bash
cd web
npm install
npm run dev                # http://localhost:5173
# or production build:
npm run build && npm run preview
```

No environment variables or secrets are needed. The app points at the deployed testnet contract by default (`web/src/config.ts`).

- **Without a wallet:** the app reads live contract state from testnet RPC in read-only mode. You can browse every project, milestone, split and status.
- **With Freighter:** install [Freighter](https://www.freighter.app/), switch it to **Test Net**, fund the account with [Friendbot](https://friendbot.stellar.org), then click **Connect Freighter**. You can create a project, fund it, submit, approve, dispute and resolve. Buttons are shown per milestone state, and the contract enforces which role may call what.

### 3. Read live state from the CLI (optional)

```bash
./scripts/read_state.sh
```

### 4. Deploy your own instance (optional)

```bash
stellar keys generate my-deployer --fund --network testnet
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/orbit_split.wasm \
  --source-account my-deployer --network testnet --alias my-orbit-split
```

Then put the new contract ID in `web/src/config.ts`.

## Status and limitations (honest list)

- Deployed and exercised on **Stellar Testnet** only, not mainnet.
- The web app has been verified to build and to read live testnet state in headless Chrome. Freighter signing is implemented with `@stellar/freighter-api`, but the on-chain write transactions listed above were executed with the Stellar CLI, because no browser wallet extension was available in the build environment.
- There is no public hosted demo link yet. Run it locally with the steps above.
- Not audited. Arbiter selection is up to the parties. There is no arbiter timeout or auto-refund yet.
- Possible next steps: arbiter timeout, partial milestone approvals, USDC trustline helper in the UI, notifications from contract events.

## Tech stack

- Soroban smart contract in Rust, `soroban-sdk = 30.0.0`, built with Stellar CLI 30.0.1 for `wasm32v1-none`
- Stellar Testnet (Protocol 30), native XLM Stellar Asset Contract
- React 19 + Vite + TypeScript frontend
- `@stellar/stellar-sdk` 17.4.0, `@stellar/freighter-api` 6.0.2
- TypeScript contract bindings generated by Stellar CLI

## DoraHacks submission copy

**Short description**

OrbitSplit is milestone escrow on Stellar where approving a milestone pays the whole team automatically. A client locks the project budget, and each milestone carries its own payout split (for example dev 60%, designer 30%, PM 10%). Approval pays everyone atomically in one transaction, and a neutral arbiter resolves disputes.

**Long description**

Remote teams get paid badly. A client pays one freelancer, who then forwards shares to the designer and the project manager by hand, across borders, days later, minus fees. Trust runs both ways: freelancers deliver before they are paid, and clients pay before they see results.

OrbitSplit puts the agreement on Stellar. The client defines milestones, and each milestone lists recipients with percentage shares. The client funds the full budget once, and the Soroban contract holds it. The lead submits a milestone, and when the client approves, the contract pays every recipient their exact share in the same transaction. If there is a disagreement, the client or the lead opens a dispute, and the funds stay locked until a neutral arbiter decides what percentage goes back to the client. The rest is split among the team by the same shares.

The contract works with any Stellar Asset Contract token (XLM, USDC, EURC), enforces that shares total 100%, prevents double payment, and handles rounding so no stroop is lost. The React web app reads live testnet state without a wallet and signs with Freighter. The contract is deployed on Stellar Testnet with a full recorded lifecycle: create, fund, submit, approve and split, dispute, and arbiter resolution.

**Tech stack:** Rust, Soroban SDK 30, Stellar CLI 30, React, Vite, TypeScript, @stellar/stellar-sdk 17.4, Freighter API, Stellar Testnet.

**Demo script (about 2 minutes)**

1. Open the web app. It loads live testnet state with no wallet: 2 projects, 1,000 XLM in escrow, 790 XLM paid out.
2. Open project #0 (Completed). Show milestone "Design" released with the 60/30/10 split, and milestone "Build" resolved by the arbiter with a 30% refund.
3. Open the contract on Stellar Expert and show the transactions and transfer events.
4. Open project #1 (Funded, milestone 1 submitted). Connect Freighter on Test Net as the client and click "Approve & pay team". Show the three recipient transfers in the transaction.
5. Optional: create a new project from the "New" form, fund it, and open a dispute to show the arbiter flow.
6. Run `cargo test` to show the 14 passing contract tests.

## License

[MIT](LICENSE)
