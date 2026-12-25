#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events as _},
    token::{StellarAssetClient, TokenClient},
    vec, Env,
};

struct Setup<'a> {
    env: Env,
    contract: OrbitSplitClient<'a>,
    token: TokenClient<'a>,
    client: Address,
    lead: Address,
    arbiter: Address,
    dev: Address,
    designer: Address,
    pm: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token_addr = sac.address();
    let client = Address::generate(&env);
    StellarAssetClient::new(&env, &token_addr).mint(&client, &1_000_0000000);
    let contract_id = env.register(OrbitSplit, ());
    Setup {
        contract: OrbitSplitClient::new(&env, &contract_id),
        token: TokenClient::new(&env, &token_addr),
        client,
        lead: Address::generate(&env),
        arbiter: Address::generate(&env),
        dev: Address::generate(&env),
        designer: Address::generate(&env),
        pm: Address::generate(&env),
        env,
    }
}

fn team(s: &Setup) -> Vec<Recipient> {
    vec![
        &s.env,
        Recipient { address: s.dev.clone(), bps: 6_000 },
        Recipient { address: s.designer.clone(), bps: 3_000 },
        Recipient { address: s.pm.clone(), bps: 1_000 },
    ]
}

fn milestones(s: &Setup) -> Vec<MilestoneInput> {
    vec![
        &s.env,
        MilestoneInput {
            title: String::from_str(&s.env, "Design"),
            amount: 300_0000000,
            recipients: team(s),
        },
        MilestoneInput {
            title: String::from_str(&s.env, "Build"),
            amount: 700_0000000,
            recipients: team(s),
        },
    ]
}

fn create(s: &Setup) -> u64 {
    s.contract.create_project(
        &s.client,
        &s.lead,
        &s.arbiter,
        &s.token.address,
        &String::from_str(&s.env, "Marketing site"),
        &milestones(s),
    )
}

#[test]
fn create_fund_submit_approve_splits_payout() {
    let s = setup();
    let id = create(&s);
    assert_eq!(id, 0);
    assert_eq!(s.contract.project_count(), 1);

    let p = s.contract.get_project(&id);
    assert_eq!(p.status, ProjectStatus::Created);
    assert_eq!(p.total, 1_000_0000000);

    s.contract.fund(&id);
    assert_eq!(s.token.balance(&s.contract.address), 1_000_0000000);
    assert_eq!(s.token.balance(&s.client), 0);

    s.contract.submit_milestone(&id, &0);
    assert_eq!(s.contract.get_project(&id).milestones.get(0).unwrap().status, MilestoneStatus::Submitted);

    s.contract.approve_milestone(&id, &0);
    assert_eq!(s.token.balance(&s.dev), 180_0000000);
    assert_eq!(s.token.balance(&s.designer), 90_0000000);
    assert_eq!(s.token.balance(&s.pm), 30_0000000);

    s.contract.approve_milestone(&id, &1);
    assert_eq!(s.token.balance(&s.dev), 600_0000000);
    assert_eq!(s.token.balance(&s.designer), 300_0000000);
    assert_eq!(s.token.balance(&s.pm), 100_0000000);
    assert_eq!(s.token.balance(&s.contract.address), 0);

    let p = s.contract.get_project(&id);
    assert_eq!(p.status, ProjectStatus::Completed);
    assert_eq!(p.released, 1_000_0000000);
    assert_eq!(s.contract.projects_by_client(&s.client), vec![&s.env, 0u64]);
    assert_eq!(s.contract.projects_by_lead(&s.lead), vec![&s.env, 0u64]);
}

#[test]
fn rounding_remainder_goes_to_last_recipient() {
    let s = setup();
    let recipients = vec![
        &s.env,
        Recipient { address: s.dev.clone(), bps: 3_333 },
        Recipient { address: s.designer.clone(), bps: 3_333 },
        Recipient { address: s.pm.clone(), bps: 3_334 },
    ];
    let shares = s.contract.preview_split(&recipients, &100);
    assert_eq!(shares, vec![&s.env, 33i128, 33i128, 34i128]);

    let ms = vec![
        &s.env,
        MilestoneInput { title: String::from_str(&s.env, "Tiny"), amount: 100, recipients },
    ];
    let id = s.contract.create_project(
        &s.client, &s.lead, &s.arbiter, &s.token.address,
        &String::from_str(&s.env, "Rounding"), &ms,
    );
    s.contract.fund(&id);
    s.contract.approve_milestone(&id, &0);
    assert_eq!(s.token.balance(&s.dev), 33);
    assert_eq!(s.token.balance(&s.designer), 33);
    assert_eq!(s.token.balance(&s.pm), 34);
    assert_eq!(s.token.balance(&s.contract.address), 0);
}

#[test]
fn rejects_shares_not_summing_to_100_percent() {
    let s = setup();
    let bad = vec![
        &s.env,
        Recipient { address: s.dev.clone(), bps: 5_000 },
        Recipient { address: s.designer.clone(), bps: 4_000 },
    ];
    let ms = vec![
        &s.env,
        MilestoneInput { title: String::from_str(&s.env, "Bad"), amount: 100, recipients: bad },
    ];
    let res = s.contract.try_create_project(
        &s.client, &s.lead, &s.arbiter, &s.token.address,
        &String::from_str(&s.env, "Bad shares"), &ms,
    );
    assert_eq!(res, Err(Ok(Error::SharesMustSumTo10000)));
}

#[test]
fn rejects_duplicate_recipient_and_bad_parties() {
    let s = setup();
    let dup = vec![
        &s.env,
        Recipient { address: s.dev.clone(), bps: 5_000 },
        Recipient { address: s.dev.clone(), bps: 5_000 },
    ];
    let ms = vec![
        &s.env,
        MilestoneInput { title: String::from_str(&s.env, "Dup"), amount: 100, recipients: dup },
    ];
    let res = s.contract.try_create_project(
        &s.client, &s.lead, &s.arbiter, &s.token.address,
        &String::from_str(&s.env, "Dup"), &ms,
    );
    assert_eq!(res, Err(Ok(Error::DuplicateRecipient)));

    let res = s.contract.try_create_project(
        &s.client, &s.lead, &s.client, &s.token.address,
        &String::from_str(&s.env, "Arbiter is client"), &milestones(&s),
    );
    assert_eq!(res, Err(Ok(Error::InvalidParties)));
}

#[test]
fn rejects_zero_amount_and_empty_milestones() {
    let s = setup();
    let ms = vec![
        &s.env,
        MilestoneInput { title: String::from_str(&s.env, "Zero"), amount: 0, recipients: team(&s) },
    ];
    let res = s.contract.try_create_project(
        &s.client, &s.lead, &s.arbiter, &s.token.address,
        &String::from_str(&s.env, "Zero"), &ms,
    );
    assert_eq!(res, Err(Ok(Error::InvalidAmount)));

    let empty: Vec<MilestoneInput> = Vec::new(&s.env);
    let res = s.contract.try_create_project(
        &s.client, &s.lead, &s.arbiter, &s.token.address,
        &String::from_str(&s.env, "Empty"), &empty,
    );
    assert_eq!(res, Err(Ok(Error::InvalidMilestoneCount)));
}

#[test]
fn cannot_fund_twice_or_approve_before_funding() {
    let s = setup();
    let id = create(&s);
    assert_eq!(s.contract.try_approve_milestone(&id, &0), Err(Ok(Error::WrongStatus)));
    s.contract.fund(&id);
    assert_eq!(s.contract.try_fund(&id), Err(Ok(Error::WrongStatus)));
    s.contract.approve_milestone(&id, &0);
    assert_eq!(s.contract.try_approve_milestone(&id, &0), Err(Ok(Error::WrongStatus)));
    assert_eq!(s.contract.try_approve_milestone(&id, &7), Err(Ok(Error::MilestoneNotFound)));
}

#[test]
fn dispute_partial_resolution_refunds_client_and_pays_team() {
    let s = setup();
    let id = create(&s);
    s.contract.fund(&id);
    s.contract.submit_milestone(&id, &0);
    s.contract.dispute_milestone(&id, &0, &s.lead);
    assert_eq!(s.contract.get_project(&id).milestones.get(0).unwrap().status, MilestoneStatus::Disputed);
    // Disputed milestone cannot be approved directly.
    assert_eq!(s.contract.try_approve_milestone(&id, &0), Err(Ok(Error::WrongStatus)));

    // Arbiter: 40% back to client, 60% to the team.
    s.contract.resolve_dispute(&id, &0, &4_000);
    assert_eq!(s.token.balance(&s.client), 120_0000000);
    assert_eq!(s.token.balance(&s.dev), 108_0000000);
    assert_eq!(s.token.balance(&s.designer), 54_0000000);
    assert_eq!(s.token.balance(&s.pm), 18_0000000);

    let p = s.contract.get_project(&id);
    assert_eq!(p.refunded, 120_0000000);
    assert_eq!(p.released, 180_0000000);
    assert_eq!(p.status, ProjectStatus::Funded);

    // Resolving again fails.
    assert_eq!(s.contract.try_resolve_dispute(&id, &0, &0), Err(Ok(Error::NotDisputed)));

    s.contract.approve_milestone(&id, &1);
    let p = s.contract.get_project(&id);
    assert_eq!(p.status, ProjectStatus::Completed);
    assert_eq!(s.token.balance(&s.contract.address), 0);
}

#[test]
fn dispute_full_refund_marks_milestone_refunded() {
    let s = setup();
    let id = create(&s);
    s.contract.fund(&id);
    s.contract.dispute_milestone(&id, &1, &s.client);
    s.contract.resolve_dispute(&id, &1, &10_000);
    assert_eq!(s.token.balance(&s.client), 700_0000000);
    let p = s.contract.get_project(&id);
    assert_eq!(p.milestones.get(1).unwrap().status, MilestoneStatus::Refunded);
    s.contract.approve_milestone(&id, &0);
    assert_eq!(s.contract.get_project(&id).status, ProjectStatus::Completed);
    assert_eq!(s.token.balance(&s.contract.address), 0);
}

#[test]
fn resolution_rejects_invalid_bps() {
    let s = setup();
    let id = create(&s);
    s.contract.fund(&id);
    s.contract.dispute_milestone(&id, &0, &s.client);
    assert_eq!(s.contract.try_resolve_dispute(&id, &0, &10_001), Err(Ok(Error::InvalidResolution)));
}

#[test]
fn outsider_cannot_dispute() {
    let s = setup();
    let id = create(&s);
    s.contract.fund(&id);
    let outsider = Address::generate(&s.env);
    assert_eq!(s.contract.try_dispute_milestone(&id, &0, &outsider), Err(Ok(Error::Unauthorized)));
}

#[test]
fn cancel_only_before_funding() {
    let s = setup();
    let id = create(&s);
    s.contract.cancel_unfunded(&id);
    assert_eq!(s.contract.get_project(&id).status, ProjectStatus::Cancelled);
    assert_eq!(s.contract.try_fund(&id), Err(Ok(Error::WrongStatus)));

    let id2 = create(&s);
    s.contract.fund(&id2);
    assert_eq!(s.contract.try_cancel_unfunded(&id2), Err(Ok(Error::WrongStatus)));
}

#[test]
fn missing_project_errors() {
    let s = setup();
    assert_eq!(s.contract.try_get_project(&42), Err(Ok(Error::ProjectNotFound)));
}

#[test]
fn auth_is_required_from_the_right_party() {
    let s = setup();
    let id = create(&s);
    // create_project required the client's auth.
    let auths = s.env.auths();
    assert_eq!(auths.first().unwrap().0, s.client);

    s.contract.fund(&id);
    assert_eq!(s.env.auths().first().unwrap().0, s.client);
    s.contract.submit_milestone(&id, &0);
    assert_eq!(s.env.auths().first().unwrap().0, s.lead);
    s.contract.approve_milestone(&id, &0);
    assert_eq!(s.env.auths().first().unwrap().0, s.client);
    s.contract.dispute_milestone(&id, &1, &s.lead);
    assert_eq!(s.env.auths().first().unwrap().0, s.lead);
    s.contract.resolve_dispute(&id, &1, &5_000);
    assert_eq!(s.env.auths().first().unwrap().0, s.arbiter);
}

#[test]
fn emits_events() {
    let s = setup();
    let id = create(&s);
    s.contract.fund(&id);
    let events = s.env.events().all();
    // token transfer event + ProjectFunded
    assert!(events.events().len() >= 2);
}
