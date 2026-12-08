import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "capstone-finance-test-"));
process.env.TURSO_DATABASE_URL = `file:${path.join(tempDir, "test.db")}`;
process.env.JWT_SECRET = "test-secret-at-least-16-characters-long";
process.env.DISABLE_RATE_LIMIT = "1";

const { createApp } = await import("../server/app.js");
const { resetDbForTests } = await import("../server/db.js");

let server: Server;
let baseUrl = "";

class TestClient {
  cookie = "";

  async request(
    method: string,
    urlPath: string,
    body?: Record<string, unknown>,
    extraHeaders: Record<string, string> = {}
  ) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...extraHeaders,
    };
    if (this.cookie) headers.Cookie = this.cookie;

    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      const pair = setCookie.split(";")[0];
      if (pair.endsWith("=")) {
        this.cookie = "";
      } else {
        this.cookie = pair;
      }
    }

    const data = await res.json().catch(() => null);
    return { status: res.status, data, headers: res.headers };
  }
}

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  resetDbForTests();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("Capstone Finance API — Security, Speed & Financial Integrity", () => {
  const treasurer = new TestClient();
  const member = new TestClient();
  const outsider = new TestClient();

  let groupId = 0;
  let groupInviteCode = "";
  let outsiderGroupId = 0;
  let outsiderMemberId = 0;

  it("serves instant /api/ping, /api/health, security headers, and JSON 404", async () => {
    const ping = await treasurer.request("GET", "/api/ping");
    assert.equal(ping.status, 200);
    assert.equal(ping.data.status, "ok");
    assert.equal(ping.headers.get("x-content-type-options"), "nosniff");
    assert.equal(ping.headers.get("x-frame-options"), "DENY");
    assert.equal(ping.headers.get("x-powered-by"), null);

    const health = await treasurer.request("GET", "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.database, "connected");

    const notFound = await treasurer.request("GET", "/api/does-not-exist");
    assert.equal(notFound.status, 404);
    assert.equal(notFound.data.error, "API endpoint not found.");
  });

  it("enforces password policy and authenticates users with async scrypt", async () => {
    const weak = await treasurer.request("POST", "/api/auth/register", {
      email: "treasurer@test.edu",
      password: "short",
      name: "Alex",
    });
    assert.equal(weak.status, 400);

    const reg1 = await treasurer.request("POST", "/api/auth/register", {
      email: "treasurer@test.edu",
      password: "Password123!",
      name: "Alex",
    });
    assert.equal(reg1.status, 201);
    assert.equal(reg1.data.user.name, "Alex");

    const reg2 = await member.request("POST", "/api/auth/register", {
      email: "member@test.edu",
      password: "Password123!",
      name: "Alex", // Deliberately same display name to test name-collision fix
    });
    assert.equal(reg2.status, 201);

    const reg3 = await outsider.request("POST", "/api/auth/register", {
      email: "outsider@test.edu",
      password: "Password123!",
      name: "Secret Outsider",
    });
    assert.equal(reg3.status, 201);

    const badLogin = await new TestClient().request("POST", "/api/auth/login", {
      email: "nobody@test.edu",
      password: "Password123!",
    });
    assert.equal(badLogin.status, 401);
  });

  it("blocks cross-origin mutations when Origin header does not match Host", async () => {
    const csrf = await treasurer.request(
      "POST",
      "/api/wallet/transactions",
      {
        type: "allowance",
        amount: 500,
        wallet: "cash",
        date: "2026-12-01",
      },
      { Origin: "https://evil.example" }
    );
    assert.equal(csrf.status, 403);
  });

  it("creates groups, prevents duplicate joins, and stops cross-tenant member_id IDOR", async () => {
    const g1 = await treasurer.request("POST", "/api/groups", {
      name: "IoT Capstone",
      funding_goal: 2000,
      split_mode: "equal_goal",
    });
    assert.equal(g1.status, 201);
    groupId = g1.data.id;
    groupInviteCode = g1.data.invite_code;

    // Outsider creates their own group
    const g2 = await outsider.request("POST", "/api/groups", {
      name: "Private Team",
      funding_goal: 5000,
      split_mode: "equal_goal",
    });
    assert.equal(g2.status, 201);
    outsiderGroupId = g2.data.id;
    const g2Members = await outsider.request(
      "GET",
      `/api/groups/${outsiderGroupId}/members`
    );
    outsiderMemberId = g2Members.data[0].id;

    // Member joins Group 1 twice — should stay idempotent
    const join1 = await member.request("POST", "/api/groups/join", {
      inviteCode: groupInviteCode,
    });
    assert.equal(join1.status, 201);
    assert.equal(join1.data.alreadyMember, false);

    const join2 = await member.request("POST", "/api/groups/join", {
      inviteCode: groupInviteCode,
    });
    assert.equal(join2.status, 200);
    assert.equal(join2.data.alreadyMember, true);

    // Cross-tenant IDOR attempt: treasurer tries referencing outsider's member_id in Group 1
    const idor = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/transactions`,
      {
        type: "contribution",
        amount: 100,
        member_id: outsiderMemberId,
        date: "2026-12-05",
      }
    );
    assert.equal(idor.status, 400);
  });

  it("enforces role permissions: non-treasurer cannot log expenses, rename treasurer, or buy BOM", async () => {
    const expAttempt = await member.request(
      "POST",
      `/api/groups/${groupId}/transactions`,
      {
        type: "expense",
        amount: 500,
        date: "2026-12-05",
        description: "Unauthorized spend",
      }
    );
    assert.equal(expAttempt.status, 403);

    const membersRes = await treasurer.request(
      "GET",
      `/api/groups/${groupId}/members`
    );
    const treasurerMember = membersRes.data.find(
      (m: { role: string }) => m.role === "treasurer"
    );

    const renameAttempt = await member.request(
      "PUT",
      `/api/groups/${groupId}/members/${treasurerMember.id}`,
      { display_name: "Hacked Name" }
    );
    assert.equal(renameAttempt.status, 403);

    const bom = await treasurer.request("POST", `/api/groups/${groupId}/bom`, {
      name: "ESP32-S3",
      price: 450,
      quantity: 2,
    });
    assert.equal(bom.status, 201);

    // Non-treasurer cannot buy or delete BOM item
    const buyAttempt = await member.request(
      "POST",
      `/api/groups/${groupId}/bom/${bom.data.id}/buy`,
      { recordAsExpense: true }
    );
    assert.equal(buyAttempt.status, 403);

    const delAttempt = await member.request(
      "DELETE",
      `/api/groups/${groupId}/bom/${bom.data.id}`
    );
    assert.equal(delAttempt.status, 403);

    // Treasurer buys once -> 200; buying a second time -> 409 Conflict (no duplicate expense)
    const buy1 = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/bom/${bom.data.id}/buy`,
      { actualPrice: 900, recordAsExpense: true }
    );
    assert.equal(buy1.status, 200);

    const buy2 = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/bom/${bom.data.id}/buy`,
      { actualPrice: 900, recordAsExpense: true }
    );
    assert.equal(buy2.status, 409);
  });

  it("keeps cross-ledger transfers atomic on rejection, verification, and name collisions", async () => {
    // Seed member's personal wallet with ₱1,000
    const inflow = await member.request("POST", "/api/wallet/transactions", {
      type: "allowance",
      amount: 1000,
      wallet: "gcash",
      date: "2026-12-01",
    });
    assert.equal(inflow.status, 201);

    // Member pays ₱300 to Group 1 -> pending
    const transfer1 = await member.request(
      "POST",
      "/api/wallet/contribute-to-group",
      {
        groupId,
        amount: 300,
        wallet: "gcash",
        date: "2026-12-06",
        proofRef: "GCASH-001",
      }
    );
    assert.equal(transfer1.status, 201);
    assert.equal(transfer1.data.status, "pending");

    // Personal balance is ₱700 and summary includes obligations directly
    const summaryBeforeReject = await member.request("GET", "/api/wallet/summary");
    assert.equal(summaryBeforeReject.status, 200);
    assert.equal(summaryBeforeReject.data.personalBalance, 700);
    assert.equal(summaryBeforeReject.data.obligations.length, 1);
    assert.equal(summaryBeforeReject.data.obligations[0].pendingPaid, 300);

    // Treasurer rejects -> must refund member's personal wallet back to ₱1,000!
    const reject = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/transactions/${transfer1.data.groupTransactionId}/verify`,
      { action: "reject" }
    );
    assert.equal(reject.status, 200);

    const summaryAfterReject = await member.request("GET", "/api/wallet/summary");
    assert.equal(summaryAfterReject.data.personalBalance, 1000);
    assert.equal(summaryAfterReject.data.obligations[0].pendingPaid, 0);

    // Member pays ₱400 and treasurer verifies it
    const transfer2 = await member.request(
      "POST",
      "/api/wallet/contribute-to-group",
      {
        groupId,
        amount: 400,
        wallet: "gcash",
        date: "2026-12-07",
      }
    );
    assert.equal(transfer2.status, 201);

    const verify = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/transactions/${transfer2.data.groupTransactionId}/verify`,
      { action: "verify" }
    );
    assert.equal(verify.status, 200);

    // Member cannot independently delete a verified group_transfer from personal wallet
    const delPersonal = await member.request(
      "DELETE",
      `/api/wallet/transactions/${transfer2.data.personalTransactionId}`
    );
    assert.equal(delPersonal.status, 403);

    // Treasurer (also named "Alex") contributes ₱250; stats must separate both "Alex" members by member_id!
    const tTransfer = await treasurer.request(
      "POST",
      "/api/wallet/contribute-to-group",
      {
        groupId,
        amount: 250,
        wallet: "cash",
        date: "2026-12-07",
      }
    );
    assert.equal(tTransfer.status, 201);
    assert.equal(tTransfer.data.status, "verified");

    const overview = await treasurer.request(
      "GET",
      `/api/groups/${groupId}/overview`
    );
    assert.equal(overview.status, 200);
    assert.equal(overview.data.stats.totalContributions, 650);
    assert.equal(overview.data.stats.memberStats.length, 2);
    const totals = overview.data.stats.memberStats
      .map((s: { total_contribution: number }) => s.total_contribution)
      .sort((a: number, b: number) => a - b);
    assert.deepEqual(totals, [250, 400]);
  });

  it("handles wallet-to-wallet transfers and centavo-exact arithmetic without distorting inflow/outflow", async () => {
    // Add 0.10 and 0.20 expenses to verify centavo precision
    await member.request("POST", "/api/wallet/transactions", {
      type: "expense",
      amount: 0.1,
      wallet: "gcash",
      category: "Food & Drinks",
      date: "2026-12-07",
    });
    await member.request("POST", "/api/wallet/transactions", {
      type: "expense",
      amount: 0.2,
      wallet: "gcash",
      category: "Food & Drinks",
      date: "2026-12-07",
    });

    const before = await member.request("GET", "/api/wallet/summary");
    assert.equal(before.data.totalOutflow, 400.3);
    assert.equal(before.data.walletBreakdown.gcash, 599.7);
    assert.equal(before.data.walletBreakdown.cash, 0);

    // Move ₱200 from GCash -> Cash
    const move = await member.request("POST", "/api/wallet/transfers", {
      from_wallet: "gcash",
      to_wallet: "cash",
      amount: 200,
      date: "2026-12-07",
      note: "ATM cash out",
    });
    assert.equal(move.status, 201);

    const after = await member.request("GET", "/api/wallet/summary");
    assert.equal(after.data.totalInflow, before.data.totalInflow);
    assert.equal(after.data.totalOutflow, before.data.totalOutflow);
    assert.equal(after.data.walletBreakdown.gcash, 399.7);
    assert.equal(after.data.walletBreakdown.cash, 200);

    // Delete transfer restores wallet breakdown
    const del = await member.request(
      "DELETE",
      `/api/wallet/transfers/${move.data.id}`
    );
    assert.equal(del.status, 200);
    const restored = await member.request("GET", "/api/wallet/summary");
    assert.equal(restored.data.walletBreakdown.gcash, 599.7);
    assert.equal(restored.data.walletBreakdown.cash, 0);

    // Pagination query returns exact slice
    const page1 = await member.request(
      "GET",
      "/api/wallet/transactions?limit=1&offset=0"
    );
    assert.equal(page1.status, 200);
    assert.equal(page1.data.length, 1);
  });

  it("supports group invite code rotation, treasurer handoff, leaving, and deleting groups", async () => {
    const rotated = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/regenerate-code`
    );
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.data.invite_code, groupInviteCode);

    // Sole treasurer cannot leave before handing off role
    const blockedLeave = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/leave`
    );
    assert.equal(blockedLeave.status, 400);

    // Hand off treasurer role to member
    const membersRes = await treasurer.request(
      "GET",
      `/api/groups/${groupId}/members`
    );
    const memberRow = membersRes.data.find(
      (m: { role: string }) => m.role === "member"
    );
    const handoff = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/transfer-treasurer`,
      { memberId: memberRow.id }
    );
    assert.equal(handoff.status, 200);

    // Old treasurer (now a regular member) can leave cleanly
    const leaveOk = await treasurer.request(
      "POST",
      `/api/groups/${groupId}/leave`
    );
    assert.equal(leaveOk.status, 200);

    // New treasurer can delete the group cleanly
    const delGroup = await member.request("DELETE", `/api/groups/${groupId}`);
    assert.equal(delGroup.status, 200);
  });

  it("revokes old device sessions immediately on password change and logout-all", async () => {
    // Simulate a second device logging in as outsider
    const device2 = new TestClient();
    const login2 = await device2.request("POST", "/api/auth/login", {
      email: "outsider@test.edu",
      password: "Password123!",
    });
    assert.equal(login2.status, 200);

    // Device 1 changes password -> device 1 stays logged in, device 2 is revoked!
    const changePw = await outsider.request("POST", "/api/auth/change-password", {
      currentPassword: "Password123!",
      newPassword: "NewPassword456!",
    });
    assert.equal(changePw.status, 200);

    const d1Me = await outsider.request("GET", "/api/auth/me");
    assert.equal(d1Me.data.user.email, "outsider@test.edu");

    const d2Wallet = await device2.request("GET", "/api/wallet/summary");
    assert.equal(d2Wallet.status, 401);

    // Logout-all revokes device 1 as well
    const logoutAll = await outsider.request("POST", "/api/auth/logout-all");
    assert.equal(logoutAll.status, 200);
    const d1After = await outsider.request("GET", "/api/wallet/summary");
    assert.equal(d1After.status, 401);
  });

  it("supports custom wallets, 1-tap balance sync, bulk import, and SMS auto-capture webhook", async () => {
    // 1. Default 4 wallets are seeded automatically
    const initialWallets = await member.request("GET", "/api/wallet/wallets");
    assert.equal(initialWallets.status, 200);
    assert.equal(initialWallets.data.length, 4);

    // 2. Create custom GoTyme wallet with ₱500 starting balance
    const created = await member.request("POST", "/api/wallet/wallets", {
      name: "GoTyme",
      kind: "bank",
      icon_key: "gotyme",
      color_key: "cyan",
      initial_balance: 500,
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.name, "GoTyme");
    assert.equal(created.data.balance, 500);

    // 3. 1-Tap Balance Sync from ₱500 -> ₱625.50 (+₱125.50 delta)
    const syncUp = await member.request(
      "POST",
      `/api/wallet/wallets/${created.data.id}/reconcile`,
      { targetBalance: 625.5 }
    );
    assert.equal(syncUp.status, 201);
    assert.equal(syncUp.data.adjusted, true);
    assert.equal(syncUp.data.delta, 125.5);
    assert.equal(syncUp.data.newBalance, 625.5);

    // Syncing to same balance is a clean no-op
    const syncNoop = await member.request(
      "POST",
      `/api/wallet/wallets/${created.data.id}/reconcile`,
      { targetBalance: 625.5 }
    );
    assert.equal(syncNoop.status, 200);
    assert.equal(syncNoop.data.adjusted, false);

    // 4. Bulk import into GoTyme
    const bulk = await member.request("POST", "/api/wallet/transactions/bulk", {
      items: [
        {
          type: "expense",
          amount: 25.5,
          wallet_id: created.data.id,
          category: "Food & Coffee",
          date: "2026-12-08",
          note: "Iced coffee",
        },
      ],
    });
    assert.equal(bulk.status, 201);
    assert.equal(bulk.data.imported, 1);

    const afterBulk = await member.request("GET", "/api/wallet/wallets");
    const gotyme = afterBulk.data.find(
      (w: { id: number }) => w.id === created.data.id
    );
    assert.equal(gotyme.balance, 600);

    // 5. Auto-capture webhook: fetch token (no-store), ingest via Bearer header & legacy path, rotate -> old rejected
    const tokRes = await member.request("GET", "/api/auth/webhook-token");
    assert.equal(tokRes.status, 200);
    assert.equal(tokRes.headers.get("cache-control"), "no-store");
    assert.ok(tokRes.headers.get("content-security-policy")?.includes("default-src 'self'"));
    const oldToken = tokRes.data.token;
    assert.ok(oldToken.length >= 32);

    const anonClient = new TestClient();
    const ingest = await anonClient.request(
      "POST",
      "/api/wallet/ingest",
      {
        text: "You have paid PHP 145.50 to Jollibee via GoTyme on 2026-12-08. Ref 99213",
      },
      { Authorization: `Bearer ${oldToken}` }
    );
    assert.equal(ingest.status, 201);
    assert.equal(ingest.data.walletName, "GoTyme");
    assert.equal(ingest.data.transaction.amount, 145.5);
    assert.equal(ingest.data.transaction.category, "Food & Coffee");

    const rotated = await member.request("POST", "/api/auth/webhook-token/rotate");
    assert.equal(rotated.status, 200);
    assert.equal(rotated.headers.get("cache-control"), "no-store");
    assert.notEqual(rotated.data.token, oldToken);

    const revokedAttempt = await anonClient.request(
      "POST",
      "/api/wallet/ingest",
      { text: "Paid PHP 50 to Store" },
      { Authorization: `Bearer ${oldToken}` }
    );
    assert.equal(revokedAttempt.status, 401);

    // 6. Removing a wallet with history archives it cleanly
    const delWallet = await member.request(
      "DELETE",
      `/api/wallet/wallets/${created.data.id}`
    );
    assert.equal(delWallet.status, 200);
    assert.equal(delWallet.data.archived, true);
  });
});
