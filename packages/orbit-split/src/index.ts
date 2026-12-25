import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCXTMWOYZQBCJ4INJSKDXS3COM6HDFSPIEAXLG2BFCPD44KQ5DJGWG7P",
  }
} as const

export const Errors = {
  1: {message:"ProjectNotFound"},
  2: {message:"InvalidMilestoneCount"},
  3: {message:"InvalidRecipientCount"},
  4: {message:"InvalidAmount"},
  5: {message:"SharesMustSumTo10000"},
  6: {message:"DuplicateRecipient"},
  7: {message:"InvalidParties"},
  8: {message:"TitleTooLong"},
  9: {message:"WrongStatus"},
  10: {message:"MilestoneNotFound"},
  11: {message:"Unauthorized"},
  12: {message:"InvalidResolution"},
  13: {message:"NotDisputed"}
}


export interface Project {
  /**
 * Neutral party that resolves disputes.
 */
arbiter: string;
  client: string;
  created_at: u64;
  id: u64;
  /**
 * Lead contributor; may submit milestones and open disputes.
 */
lead: string;
  milestones: Array<Milestone>;
  /**
 * Amount returned to the client so far.
 */
refunded: i128;
  /**
 * Amount paid out to recipients so far.
 */
released: i128;
  status: ProjectStatus;
  title: string;
  token: string;
  total: i128;
}


export interface Milestone {
  amount: i128;
  recipients: Array<Recipient>;
  status: MilestoneStatus;
  title: string;
  /**
 * Ledger timestamp of the last status change.
 */
updated_at: u64;
}


export interface Recipient {
  address: string;
  bps: u32;
}

export enum ProjectStatus {
  Created = 0,
  Funded = 1,
  Completed = 2,
  Cancelled = 3,
}



export interface MilestoneInput {
  amount: i128;
  recipients: Array<Recipient>;
  title: string;
}


export enum MilestoneStatus {
  Pending = 0,
  Submitted = 1,
  Released = 2,
  Disputed = 3,
  Refunded = 4,
}






export interface Client {
  /**
   * Construct and simulate a fund transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Client deposits the full budget into escrow.
   */
  fund: ({project_id}: {project_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_project transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_project: ({project_id}: {project_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Project>>>

  /**
   * Construct and simulate a preview_split transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pure helper: preview how `amount` would be split across `recipients`.
   */
  preview_split: ({recipients, amount}: {recipients: Array<Recipient>, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Array<i128>>>>

  /**
   * Construct and simulate a project_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  project_count: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a create_project transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create a project. The client signs. No funds move until `fund`.
   */
  create_project: ({client, lead, arbiter, token, title, milestones}: {client: string, lead: string, arbiter: string, token: string, title: string, milestones: Array<MilestoneInput>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a cancel_unfunded transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Client cancels a project that was never funded.
   */
  cancel_unfunded: ({project_id}: {project_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a resolve_dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Arbiter resolves a dispute: `client_bps` of the milestone goes back to the client,
   * the rest is split among the milestone recipients by their shares.
   */
  resolve_dispute: ({project_id, index, client_bps}: {project_id: u64, index: u32, client_bps: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a projects_by_lead transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  projects_by_lead: ({lead}: {lead: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<u64>>>

  /**
   * Construct and simulate a submit_milestone transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Lead marks a milestone as delivered and ready for review.
   */
  submit_milestone: ({project_id, index}: {project_id: u64, index: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a approve_milestone transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Client approves a pending or submitted milestone; recipients are paid atomically.
   */
  approve_milestone: ({project_id, index}: {project_id: u64, index: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a dispute_milestone transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Client or lead flags a milestone as disputed; funds stay locked until the arbiter rules.
   */
  dispute_milestone: ({project_id, index, caller}: {project_id: u64, index: u32, caller: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a projects_by_client transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  projects_by_client: ({client}: {client: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<u64>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAADQAAAAAAAAAPUHJvamVjdE5vdEZvdW5kAAAAAAEAAAAAAAAAFUludmFsaWRNaWxlc3RvbmVDb3VudAAAAAAAAAIAAAAAAAAAFUludmFsaWRSZWNpcGllbnRDb3VudAAAAAAAAAMAAAAAAAAADUludmFsaWRBbW91bnQAAAAAAAAEAAAAAAAAABRTaGFyZXNNdXN0U3VtVG8xMDAwMAAAAAUAAAAAAAAAEkR1cGxpY2F0ZVJlY2lwaWVudAAAAAAABgAAAAAAAAAOSW52YWxpZFBhcnRpZXMAAAAAAAcAAAAAAAAADFRpdGxlVG9vTG9uZwAAAAgAAAAAAAAAC1dyb25nU3RhdHVzAAAAAAkAAAAAAAAAEU1pbGVzdG9uZU5vdEZvdW5kAAAAAAAACgAAAAAAAAAMVW5hdXRob3JpemVkAAAACwAAAAAAAAARSW52YWxpZFJlc29sdXRpb24AAAAAAAAMAAAAAAAAAAtOb3REaXNwdXRlZAAAAAAN",
        "AAAAAQAAAAAAAAAAAAAAB1Byb2plY3QAAAAADAAAACVOZXV0cmFsIHBhcnR5IHRoYXQgcmVzb2x2ZXMgZGlzcHV0ZXMuAAAAAAAAB2FyYml0ZXIAAAAAEwAAAAAAAAAGY2xpZW50AAAAAAATAAAAAAAAAApjcmVhdGVkX2F0AAAAAAAGAAAAAAAAAAJpZAAAAAAABgAAADpMZWFkIGNvbnRyaWJ1dG9yOyBtYXkgc3VibWl0IG1pbGVzdG9uZXMgYW5kIG9wZW4gZGlzcHV0ZXMuAAAAAAAEbGVhZAAAABMAAAAAAAAACm1pbGVzdG9uZXMAAAAAA+oAAAfQAAAACU1pbGVzdG9uZQAAAAAAACVBbW91bnQgcmV0dXJuZWQgdG8gdGhlIGNsaWVudCBzbyBmYXIuAAAAAAAACHJlZnVuZGVkAAAACwAAACVBbW91bnQgcGFpZCBvdXQgdG8gcmVjaXBpZW50cyBzbyBmYXIuAAAAAAAACHJlbGVhc2VkAAAACwAAAAAAAAAGc3RhdHVzAAAAAAfQAAAADVByb2plY3RTdGF0dXMAAAAAAAAAAAAABXRpdGxlAAAAAAAAEAAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAAAAAAV0b3RhbAAAAAAAAAs=",
        "AAAAAQAAAAAAAAAAAAAACU1pbGVzdG9uZQAAAAAAAAUAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAKcmVjaXBpZW50cwAAAAAD6gAAB9AAAAAJUmVjaXBpZW50AAAAAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAPTWlsZXN0b25lU3RhdHVzAAAAAAAAAAAFdGl0bGUAAAAAAAAQAAAAK0xlZGdlciB0aW1lc3RhbXAgb2YgdGhlIGxhc3Qgc3RhdHVzIGNoYW5nZS4AAAAACnVwZGF0ZWRfYXQAAAAAAAY=",
        "AAAAAQAAAAAAAAAAAAAACVJlY2lwaWVudAAAAAAAAAIAAAAAAAAAB2FkZHJlc3MAAAAAEwAAAAAAAAADYnBzAAAAAAQ=",
        "AAAAAwAAAAAAAAAAAAAADVByb2plY3RTdGF0dXMAAAAAAAAEAAAANkNyZWF0ZWQsIHdhaXRpbmcgZm9yIHRoZSBjbGllbnQgdG8gZGVwb3NpdCB0aGUgYnVkZ2V0LgAAAAAAB0NyZWF0ZWQAAAAAAAAAADhCdWRnZXQgZXNjcm93ZWQ7IG1pbGVzdG9uZXMgY2FuIGJlIHN1Ym1pdHRlZCAvIGFwcHJvdmVkLgAAAAZGdW5kZWQAAAAAAAEAAAA4RXZlcnkgbWlsZXN0b25lIGhhcyBiZWVuIHNldHRsZWQgKHJlbGVhc2VkIG9yIHJlZnVuZGVkKS4AAAAJQ29tcGxldGVkAAAAAAAAAgAAACdDYW5jZWxsZWQgYnkgdGhlIGNsaWVudCBiZWZvcmUgZnVuZGluZy4AAAAACUNhbmNlbGxlZAAAAAAAAAM=",
        "AAAABQAAAAAAAAAAAAAADVByb2plY3RGdW5kZWQAAAAAAAABAAAADnByb2plY3RfZnVuZGVkAAAAAAADAAAAAAAAAApwcm9qZWN0X2lkAAAAAAAGAAAAAQAAAAAAAAAGY2xpZW50AAAAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAAAQAAAAAAAAAAAAAADk1pbGVzdG9uZUlucHV0AAAAAAADAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAACnJlY2lwaWVudHMAAAAAA+oAAAfQAAAACVJlY2lwaWVudAAAAAAAAAAAAAAFdGl0bGUAAAAAAAAQ",
        "AAAABQAAAAAAAAAAAAAADlByb2plY3RDcmVhdGVkAAAAAAABAAAAD3Byb2plY3RfY3JlYXRlZAAAAAAEAAAAAAAAAApwcm9qZWN0X2lkAAAAAAAGAAAAAQAAAAAAAAAGY2xpZW50AAAAAAATAAAAAQAAAAAAAAAEbGVhZAAAABMAAAAAAAAAAAAAAAV0b3RhbAAAAAAAAAsAAAAAAAAAAg==",
        "AAAAAwAAAAAAAAAAAAAAD01pbGVzdG9uZVN0YXR1cwAAAAAFAAAAAAAAAAdQZW5kaW5nAAAAAAAAAAAAAAAACVN1Ym1pdHRlZAAAAAAAAAEAAAAAAAAACFJlbGVhc2VkAAAAAgAAAAAAAAAIRGlzcHV0ZWQAAAADAAAAAAAAAAhSZWZ1bmRlZAAAAAQ=",
        "AAAABQAAAAAAAAAAAAAAD0Rpc3B1dGVSZXNvbHZlZAAAAAABAAAAEGRpc3B1dGVfcmVzb2x2ZWQAAAAFAAAAAAAAAApwcm9qZWN0X2lkAAAAAAAGAAAAAQAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAAAAAAKY2xpZW50X2JwcwAAAAAABAAAAAAAAAAAAAAACHJlZnVuZGVkAAAACwAAAAAAAAAAAAAACHBhaWRfb3V0AAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEFByb2plY3RDYW5jZWxsZWQAAAABAAAAEXByb2plY3RfY2FuY2VsbGVkAAAAAAAAAQAAAAAAAAAKcHJvamVjdF9pZAAAAAAABgAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAAEU1pbGVzdG9uZURpc3B1dGVkAAAAAAAAAQAAABJtaWxlc3RvbmVfZGlzcHV0ZWQAAAAAAAMAAAAAAAAACnByb2plY3RfaWQAAAAAAAYAAAABAAAAAAAAAAJieQAAAAAAEwAAAAEAAAAAAAAABWluZGV4AAAAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEU1pbGVzdG9uZVJlbGVhc2VkAAAAAAAAAQAAABJtaWxlc3RvbmVfcmVsZWFzZWQAAAAAAAMAAAAAAAAACnByb2plY3RfaWQAAAAAAAYAAAABAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEk1pbGVzdG9uZVN1Ym1pdHRlZAAAAAAAAQAAABNtaWxlc3RvbmVfc3VibWl0dGVkAAAAAAIAAAAAAAAACnByb2plY3RfaWQAAAAAAAYAAAABAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAAAg==",
        "AAAAAAAAACxDbGllbnQgZGVwb3NpdHMgdGhlIGZ1bGwgYnVkZ2V0IGludG8gZXNjcm93LgAAAARmdW5kAAAAAQAAAAAAAAAKcHJvamVjdF9pZAAAAAAABgAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAALZ2V0X3Byb2plY3QAAAAAAQAAAAAAAAAKcHJvamVjdF9pZAAAAAAABgAAAAEAAAPpAAAH0AAAAAdQcm9qZWN0AAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAEVQdXJlIGhlbHBlcjogcHJldmlldyBob3cgYGFtb3VudGAgd291bGQgYmUgc3BsaXQgYWNyb3NzIGByZWNpcGllbnRzYC4AAAAAAAANcHJldmlld19zcGxpdAAAAAAAAAIAAAAAAAAACnJlY2lwaWVudHMAAAAAA+oAAAfQAAAACVJlY2lwaWVudAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAQAAA+kAAAPqAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAANcHJvamVjdF9jb3VudAAAAAAAAAAAAAABAAAABg==",
        "AAAAAAAAAD9DcmVhdGUgYSBwcm9qZWN0LiBUaGUgY2xpZW50IHNpZ25zLiBObyBmdW5kcyBtb3ZlIHVudGlsIGBmdW5kYC4AAAAADmNyZWF0ZV9wcm9qZWN0AAAAAAAGAAAAAAAAAAZjbGllbnQAAAAAABMAAAAAAAAABGxlYWQAAAATAAAAAAAAAAdhcmJpdGVyAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAFdGl0bGUAAAAAAAAQAAAAAAAAAAptaWxlc3RvbmVzAAAAAAPqAAAH0AAAAA5NaWxlc3RvbmVJbnB1dAAAAAAAAQAAA+kAAAAGAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAC9DbGllbnQgY2FuY2VscyBhIHByb2plY3QgdGhhdCB3YXMgbmV2ZXIgZnVuZGVkLgAAAAAPY2FuY2VsX3VuZnVuZGVkAAAAAAEAAAAAAAAACnByb2plY3RfaWQAAAAAAAYAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAJRBcmJpdGVyIHJlc29sdmVzIGEgZGlzcHV0ZTogYGNsaWVudF9icHNgIG9mIHRoZSBtaWxlc3RvbmUgZ29lcyBiYWNrIHRvIHRoZSBjbGllbnQsCnRoZSByZXN0IGlzIHNwbGl0IGFtb25nIHRoZSBtaWxlc3RvbmUgcmVjaXBpZW50cyBieSB0aGVpciBzaGFyZXMuAAAAD3Jlc29sdmVfZGlzcHV0ZQAAAAADAAAAAAAAAApwcm9qZWN0X2lkAAAAAAAGAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAACmNsaWVudF9icHMAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAQcHJvamVjdHNfYnlfbGVhZAAAAAEAAAAAAAAABGxlYWQAAAATAAAAAQAAA+oAAAAG",
        "AAAAAAAAADlMZWFkIG1hcmtzIGEgbWlsZXN0b25lIGFzIGRlbGl2ZXJlZCBhbmQgcmVhZHkgZm9yIHJldmlldy4AAAAAAAAQc3VibWl0X21pbGVzdG9uZQAAAAIAAAAAAAAACnByb2plY3RfaWQAAAAAAAYAAAAAAAAABWluZGV4AAAAAAAABAAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAFFDbGllbnQgYXBwcm92ZXMgYSBwZW5kaW5nIG9yIHN1Ym1pdHRlZCBtaWxlc3RvbmU7IHJlY2lwaWVudHMgYXJlIHBhaWQgYXRvbWljYWxseS4AAAAAAAARYXBwcm92ZV9taWxlc3RvbmUAAAAAAAACAAAAAAAAAApwcm9qZWN0X2lkAAAAAAAGAAAAAAAAAAVpbmRleAAAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAFhDbGllbnQgb3IgbGVhZCBmbGFncyBhIG1pbGVzdG9uZSBhcyBkaXNwdXRlZDsgZnVuZHMgc3RheSBsb2NrZWQgdW50aWwgdGhlIGFyYml0ZXIgcnVsZXMuAAAAEWRpc3B1dGVfbWlsZXN0b25lAAAAAAAAAwAAAAAAAAAKcHJvamVjdF9pZAAAAAAABgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAZjYWxsZXIAAAAAABMAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAScHJvamVjdHNfYnlfY2xpZW50AAAAAAABAAAAAAAAAAZjbGllbnQAAAAAABMAAAABAAAD6gAAAAY=" ]),
      options
    )
  }
  public readonly fromJSON = {
    fund: this.txFromJSON<Result<void>>,
        get_project: this.txFromJSON<Result<Project>>,
        preview_split: this.txFromJSON<Result<Array<i128>>>,
        project_count: this.txFromJSON<u64>,
        create_project: this.txFromJSON<Result<u64>>,
        cancel_unfunded: this.txFromJSON<Result<void>>,
        resolve_dispute: this.txFromJSON<Result<void>>,
        projects_by_lead: this.txFromJSON<Array<u64>>,
        submit_milestone: this.txFromJSON<Result<void>>,
        approve_milestone: this.txFromJSON<Result<void>>,
        dispute_milestone: this.txFromJSON<Result<void>>,
        projects_by_client: this.txFromJSON<Array<u64>>
  }
}