#![no_std]
//! OrbitSplit — milestone escrow with automatic multi-party payout splits on Soroban.
//!
//! A client locks the full budget of a project in any Stellar Asset Contract token
//! (XLM, USDC, ...). The budget is split into milestones. Each milestone names its own
//! recipients with basis-point shares (e.g. dev 60%, designer 30%, PM 10%). When the
//! client approves a milestone, the contract pays every recipient atomically in the
//! same transaction. Either party can dispute; a neutral arbiter then splits the
//! remaining escrow between client (refund) and the milestone recipients.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

/// Basis points denominator (100% = 10_000 bps).
pub const BPS_DENOM: u32 = 10_000;
pub const MAX_MILESTONES: u32 = 20;
pub const MAX_RECIPIENTS: u32 = 10;
pub const MAX_TITLE_LEN: u32 = 120;

const DAY_LEDGERS: u32 = 17_280;
const BUMP_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const BUMP_TO: u32 = 120 * DAY_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    ProjectNotFound = 1,
    InvalidMilestoneCount = 2,
    InvalidRecipientCount = 3,
    InvalidAmount = 4,
    SharesMustSumTo10000 = 5,
    DuplicateRecipient = 6,
    InvalidParties = 7,
    TitleTooLong = 8,
    WrongStatus = 9,
    MilestoneNotFound = 10,
    Unauthorized = 11,
    InvalidResolution = 12,
    NotDisputed = 13,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum ProjectStatus {
    /// Created, waiting for the client to deposit the budget.
    Created = 0,
    /// Budget escrowed; milestones can be submitted / approved.
    Funded = 1,
    /// Every milestone has been settled (released or refunded).
    Completed = 2,
    /// Cancelled by the client before funding.
    Cancelled = 3,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum MilestoneStatus {
    Pending = 0,
    Submitted = 1,
    Released = 2,
    Disputed = 3,
    Refunded = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Recipient {
    pub address: Address,
    pub bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneInput {
    pub title: String,
    pub amount: i128,
    pub recipients: Vec<Recipient>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Milestone {
    pub title: String,
    pub amount: i128,
    pub recipients: Vec<Recipient>,
    pub status: MilestoneStatus,
    /// Ledger timestamp of the last status change.
    pub updated_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Project {
    pub id: u64,
    pub client: Address,
    /// Lead contributor; may submit milestones and open disputes.
    pub lead: Address,
    /// Neutral party that resolves disputes.
    pub arbiter: Address,
    pub token: Address,
    pub title: String,
    pub total: i128,
    /// Amount paid out to recipients so far.
    pub released: i128,
    /// Amount returned to the client so far.
    pub refunded: i128,
    pub status: ProjectStatus,
    pub milestones: Vec<Milestone>,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    NextId,
    Project(u64),
    ClientProjects(Address),
    LeadProjects(Address),
}

// ---------------------------------------------------------------- events

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCreated {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub client: Address,
    pub lead: Address,
    pub total: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectFunded {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub client: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneSubmitted {
    #[topic]
    pub project_id: u64,
    pub index: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneReleased {
    #[topic]
    pub project_id: u64,
    pub index: u32,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneDisputed {
    #[topic]
    pub project_id: u64,
    #[topic]
    pub by: Address,
    pub index: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeResolved {
    #[topic]
    pub project_id: u64,
    pub index: u32,
    pub client_bps: u32,
    pub refunded: i128,
    pub paid_out: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectCancelled {
    #[topic]
    pub project_id: u64,
}

// ---------------------------------------------------------------- contract

#[contract]
pub struct OrbitSplit;

#[contractimpl]
impl OrbitSplit {
    /// Create a project. The client signs. No funds move until `fund`.
    pub fn create_project(
        env: Env,
        client: Address,
        lead: Address,
        arbiter: Address,
        token: Address,
        title: String,
        milestones: Vec<MilestoneInput>,
    ) -> Result<u64, Error> {
        client.require_auth();

        if lead == arbiter || client == arbiter {
            return Err(Error::InvalidParties);
        }
        if title.len() > MAX_TITLE_LEN {
            return Err(Error::TitleTooLong);
        }
        if milestones.is_empty() || milestones.len() > MAX_MILESTONES {
            return Err(Error::InvalidMilestoneCount);
        }

        let now = env.ledger().timestamp();
        let mut total: i128 = 0;
        let mut stored: Vec<Milestone> = Vec::new(&env);
        for m in milestones.iter() {
            if m.title.len() > MAX_TITLE_LEN {
                return Err(Error::TitleTooLong);
            }
            if m.amount <= 0 {
                return Err(Error::InvalidAmount);
            }
            validate_recipients(&m.recipients)?;
            total = total.checked_add(m.amount).ok_or(Error::InvalidAmount)?;
            stored.push_back(Milestone {
                title: m.title,
                amount: m.amount,
                recipients: m.recipients,
                status: MilestoneStatus::Pending,
                updated_at: now,
            });
        }

        let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(0);
        env.storage().instance().set(&DataKey::NextId, &(id + 1));

        let project = Project {
            id,
            client: client.clone(),
            lead: lead.clone(),
            arbiter,
            token,
            title,
            total,
            released: 0,
            refunded: 0,
            status: ProjectStatus::Created,
            milestones: stored,
            created_at: now,
        };
        save_project(&env, &project);
        index_push(&env, DataKey::ClientProjects(client.clone()), id);
        index_push(&env, DataKey::LeadProjects(lead.clone()), id);
        bump_instance(&env);

        ProjectCreated { project_id: id, client, lead, total }.publish(&env);
        Ok(id)
    }

    /// Client deposits the full budget into escrow.
    pub fn fund(env: Env, project_id: u64) -> Result<(), Error> {
        let mut p = load_project(&env, project_id)?;
        p.client.require_auth();
        if p.status != ProjectStatus::Created {
            return Err(Error::WrongStatus);
        }
        token::Client::new(&env, &p.token).transfer(
            &p.client,
            env.current_contract_address(),
            &p.total,
        );
        p.status = ProjectStatus::Funded;
        save_project(&env, &p);
        bump_instance(&env);
        ProjectFunded { project_id, client: p.client.clone(), amount: p.total }.publish(&env);
        Ok(())
    }

    /// Lead marks a milestone as delivered and ready for review.
    pub fn submit_milestone(env: Env, project_id: u64, index: u32) -> Result<(), Error> {
        let mut p = load_project(&env, project_id)?;
        p.lead.require_auth();
        if p.status != ProjectStatus::Funded {
            return Err(Error::WrongStatus);
        }
        let mut m = get_milestone(&p, index)?;
        if m.status != MilestoneStatus::Pending {
            return Err(Error::WrongStatus);
        }
        m.status = MilestoneStatus::Submitted;
        m.updated_at = env.ledger().timestamp();
        p.milestones.set(index, m);
        save_project(&env, &p);
        MilestoneSubmitted { project_id, index }.publish(&env);
        Ok(())
    }

    /// Client approves a pending or submitted milestone; recipients are paid atomically.
    pub fn approve_milestone(env: Env, project_id: u64, index: u32) -> Result<(), Error> {
        let mut p = load_project(&env, project_id)?;
        p.client.require_auth();
        if p.status != ProjectStatus::Funded {
            return Err(Error::WrongStatus);
        }
        let mut m = get_milestone(&p, index)?;
        if m.status != MilestoneStatus::Pending && m.status != MilestoneStatus::Submitted {
            return Err(Error::WrongStatus);
        }
        let paid = pay_recipients(&env, &p.token, &m.recipients, m.amount);
        m.status = MilestoneStatus::Released;
        m.updated_at = env.ledger().timestamp();
        p.milestones.set(index, m);
        p.released += paid;
        settle_if_done(&mut p);
        save_project(&env, &p);
        MilestoneReleased { project_id, index, amount: paid }.publish(&env);
        Ok(())
    }

    /// Client or lead flags a milestone as disputed; funds stay locked until the arbiter rules.
    pub fn dispute_milestone(
        env: Env,
        project_id: u64,
        index: u32,
        caller: Address,
    ) -> Result<(), Error> {
        caller.require_auth();
        let mut p = load_project(&env, project_id)?;
        if caller != p.client && caller != p.lead {
            return Err(Error::Unauthorized);
        }
        if p.status != ProjectStatus::Funded {
            return Err(Error::WrongStatus);
        }
        let mut m = get_milestone(&p, index)?;
        if m.status != MilestoneStatus::Pending && m.status != MilestoneStatus::Submitted {
            return Err(Error::WrongStatus);
        }
        m.status = MilestoneStatus::Disputed;
        m.updated_at = env.ledger().timestamp();
        p.milestones.set(index, m);
        save_project(&env, &p);
        MilestoneDisputed { project_id, by: caller, index }.publish(&env);
        Ok(())
    }

    /// Arbiter resolves a dispute: `client_bps` of the milestone goes back to the client,
    /// the rest is split among the milestone recipients by their shares.
    pub fn resolve_dispute(
        env: Env,
        project_id: u64,
        index: u32,
        client_bps: u32,
    ) -> Result<(), Error> {
        let mut p = load_project(&env, project_id)?;
        p.arbiter.require_auth();
        if client_bps > BPS_DENOM {
            return Err(Error::InvalidResolution);
        }
        let mut m = get_milestone(&p, index)?;
        if m.status != MilestoneStatus::Disputed {
            return Err(Error::NotDisputed);
        }
        let refund = m.amount * (client_bps as i128) / (BPS_DENOM as i128);
        let payout = m.amount - refund;
        let tok = token::Client::new(&env, &p.token);
        if refund > 0 {
            tok.transfer(&env.current_contract_address(), &p.client, &refund);
        }
        let paid = if payout > 0 {
            pay_recipients(&env, &p.token, &m.recipients, payout)
        } else {
            0
        };
        m.status = if payout > 0 { MilestoneStatus::Released } else { MilestoneStatus::Refunded };
        m.updated_at = env.ledger().timestamp();
        p.milestones.set(index, m);
        p.refunded += refund;
        p.released += paid;
        settle_if_done(&mut p);
        save_project(&env, &p);
        DisputeResolved { project_id, index, client_bps, refunded: refund, paid_out: paid }
            .publish(&env);
        Ok(())
    }

    /// Client cancels a project that was never funded.
    pub fn cancel_unfunded(env: Env, project_id: u64) -> Result<(), Error> {
        let mut p = load_project(&env, project_id)?;
        p.client.require_auth();
        if p.status != ProjectStatus::Created {
            return Err(Error::WrongStatus);
        }
        p.status = ProjectStatus::Cancelled;
        save_project(&env, &p);
        ProjectCancelled { project_id }.publish(&env);
        Ok(())
    }

    // ------------------------------------------------------------ views

    pub fn get_project(env: Env, project_id: u64) -> Result<Project, Error> {
        load_project(&env, project_id)
    }

    pub fn project_count(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::NextId).unwrap_or(0)
    }

    pub fn projects_by_client(env: Env, client: Address) -> Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::ClientProjects(client))
            .unwrap_or(Vec::new(&env))
    }

    pub fn projects_by_lead(env: Env, lead: Address) -> Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::LeadProjects(lead))
            .unwrap_or(Vec::new(&env))
    }

    /// Pure helper: preview how `amount` would be split across `recipients`.
    pub fn preview_split(
        env: Env,
        recipients: Vec<Recipient>,
        amount: i128,
    ) -> Result<Vec<i128>, Error> {
        validate_recipients(&recipients)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        Ok(compute_shares(&env, &recipients, amount))
    }
}

// ---------------------------------------------------------------- helpers

fn validate_recipients(recipients: &Vec<Recipient>) -> Result<(), Error> {
    if recipients.is_empty() || recipients.len() > MAX_RECIPIENTS {
        return Err(Error::InvalidRecipientCount);
    }
    let mut sum: u32 = 0;
    for (i, r) in recipients.iter().enumerate() {
        if r.bps == 0 {
            return Err(Error::SharesMustSumTo10000);
        }
        sum += r.bps;
        for (j, o) in recipients.iter().enumerate() {
            if j > i && o.address == r.address {
                return Err(Error::DuplicateRecipient);
            }
        }
    }
    if sum != BPS_DENOM {
        return Err(Error::SharesMustSumTo10000);
    }
    Ok(())
}

/// Pro-rata shares; the last recipient receives the rounding remainder so the
/// payout always equals `amount` exactly.
fn compute_shares(env: &Env, recipients: &Vec<Recipient>, amount: i128) -> Vec<i128> {
    let mut out: Vec<i128> = Vec::new(env);
    let mut allocated: i128 = 0;
    let last = recipients.len() - 1;
    for (i, r) in recipients.iter().enumerate() {
        let share = if i as u32 == last {
            amount - allocated
        } else {
            amount * (r.bps as i128) / (BPS_DENOM as i128)
        };
        allocated += share;
        out.push_back(share);
    }
    out
}

fn pay_recipients(env: &Env, token: &Address, recipients: &Vec<Recipient>, amount: i128) -> i128 {
    let tok = token::Client::new(env, token);
    let shares = compute_shares(env, recipients, amount);
    let mut paid: i128 = 0;
    for (i, r) in recipients.iter().enumerate() {
        let share = shares.get(i as u32).unwrap();
        if share > 0 {
            tok.transfer(&env.current_contract_address(), &r.address, &share);
            paid += share;
        }
    }
    paid
}

fn settle_if_done(p: &mut Project) {
    let done = p.milestones.iter().all(|m| {
        m.status == MilestoneStatus::Released || m.status == MilestoneStatus::Refunded
    });
    if done {
        p.status = ProjectStatus::Completed;
    }
}

fn get_milestone(p: &Project, index: u32) -> Result<Milestone, Error> {
    p.milestones.get(index).ok_or(Error::MilestoneNotFound)
}

fn load_project(env: &Env, id: u64) -> Result<Project, Error> {
    let key = DataKey::Project(id);
    let p: Project = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::ProjectNotFound)?;
    env.storage().persistent().extend_ttl(&key, BUMP_THRESHOLD, BUMP_TO);
    Ok(p)
}

fn save_project(env: &Env, p: &Project) {
    let key = DataKey::Project(p.id);
    env.storage().persistent().set(&key, p);
    env.storage().persistent().extend_ttl(&key, BUMP_THRESHOLD, BUMP_TO);
}

fn index_push(env: &Env, key: DataKey, id: u64) {
    let mut ids: Vec<u64> = env.storage().persistent().get(&key).unwrap_or(Vec::new(env));
    ids.push_back(id);
    env.storage().persistent().set(&key, &ids);
    env.storage().persistent().extend_ttl(&key, BUMP_THRESHOLD, BUMP_TO);
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(BUMP_THRESHOLD, BUMP_TO);
}

mod test;
