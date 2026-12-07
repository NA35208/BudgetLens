import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";

// Configure isolated test environment before importing app/env
process.env.NODE_ENV = "test";
process.env.USE_MEMORY_DB = "true";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/budgetlens-test";
process.env.JWT_SECRET = "test-jwt-secret-key-with-at-least-32-characters";
process.env.AI_SERVICE_URL = "http://127.0.0.1:59998";

import app from "../src/app";
import { disconnectDatabase } from "../src/config/database";

let server: http.Server;
let baseUrl: string;

async function api(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const body = (await res.json()) as {
    success: boolean;
    message?: string;
    data?: Record<string, unknown>;
  };
  return { status: res.status, body };
}

describe("Access control, RBAC, and group isolation", () => {
  let ownerToken = "";
  let outsiderToken = "";
  let viewerToken = "";
  let ownerId = "";
  let outsiderId = "";
  let groupMateId = "";
  let viewerId = "";
  let groupId = "";
  let expenseId = "";
  let settlementId = "";
  let unassignedSettlementId = "";

  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Failed to bind test server");
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

    const ownerReg = await api("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Owner Alice",
        email: "alice.test@budgetlens.app",
        password: "Password123!",
      }),
    });
    assert.equal(ownerReg.status, 201);
    ownerToken = ownerReg.body.data!.token as string;
    ownerId = (ownerReg.body.data!.user as { id: string }).id;

    const outsiderReg = await api("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Outsider Bob",
        email: "bob.test@budgetlens.app",
        password: "Password123!",
      }),
    });
    assert.equal(outsiderReg.status, 201);
    outsiderToken = outsiderReg.body.data!.token as string;
    outsiderId = (outsiderReg.body.data!.user as { id: string }).id;

    const groupMateReg = await api("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Group Member Dave",
        email: "dave.test@budgetlens.app",
        password: "Password123!",
      }),
    });
    assert.equal(groupMateReg.status, 201);
    groupMateId = (groupMateReg.body.data!.user as { id: string }).id;

    const viewerReg = await api("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Viewer Charlie",
        email: "charlie.test@budgetlens.app",
        password: "Password123!",
      }),
    });
    assert.equal(viewerReg.status, 201);
    viewerToken = viewerReg.body.data!.token as string;
    viewerId = (viewerReg.body.data!.user as { id: string }).id;

    const grpRes = await api(
      "/groups",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Private Test Flat",
          type: "household",
          defaultSplitRule: "equal",
          currency: "MAD",
        }),
      },
      ownerToken
    );
    assert.equal(grpRes.status, 201);
    groupId = (grpRes.body.data!.group as { _id: string })._id;

    // Add Charlie as viewer
    const addViewerRes = await api(
      `/groups/${groupId}/members`,
      {
        method: "POST",
        body: JSON.stringify({
          email: "charlie.test@budgetlens.app",
          role: "viewer",
        }),
      },
      ownerToken
    );
    assert.equal(addViewerRes.status, 200);
    const addedViewerGroup = addViewerRes.body.data!.group as {
      members: { user: { _id: string }; role: string }[];
    };
    assert.equal(
      addedViewerGroup.members.find((member) => member.user._id === viewerId)?.role,
      "viewer"
    );

    const addMemberRes = await api(
      `/groups/${groupId}/members`,
      {
        method: "POST",
        body: JSON.stringify({
          email: "dave.test@budgetlens.app",
          role: "member",
        }),
      },
      ownerToken
    );
    assert.equal(addMemberRes.status, 200);

    // Owner logs an expense with an unusual note so an alert is raised
    const expRes = await api(
      "/expenses",
      {
        method: "POST",
        body: JSON.stringify({
          groupId,
          title: "Urgent Plumbing Check",
          amount: 500,
          currency: "MAD",
          category: "Utilities",
          paidBy: ownerId,
          splitMethod: "equal",
          splitBetween: [ownerId, viewerId],
          notes: "Urgent verify invoice",
        }),
      },
      ownerToken
    );
    assert.equal(expRes.status, 201);
    expenseId = (expRes.body.data!.expense as { _id: string })._id;

    // Owner creates a pending settlement where viewer Charlie is payer
    const stlRes = await api(
      "/settlements",
      {
        method: "POST",
        body: JSON.stringify({
          groupId,
          paidBy: viewerId,
          receivedBy: ownerId,
          amount: 250,
          currency: "MAD",
          paymentMethod: "cash",
          status: "pending",
        }),
      },
      ownerToken
    );
    assert.equal(stlRes.status, 201);
    settlementId = (stlRes.body.data!.settlement as { _id: string })._id;

    const unassignedStlRes = await api(
      "/settlements",
      {
        method: "POST",
        body: JSON.stringify({
          groupId,
          paidBy: ownerId,
          receivedBy: groupMateId,
          amount: 125,
          currency: "MAD",
          paymentMethod: "cash",
          status: "pending",
        }),
      },
      ownerToken
    );
    assert.equal(unassignedStlRes.status, 201);
    unassignedSettlementId = (unassignedStlRes.body.data!.settlement as { _id: string })._id;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
  });

  it("rejects unauthenticated requests", async () => {
    const res = await api("/groups");
    assert.equal(res.status, 401);
  });

  it("blocks non-members from reading another group's details, expenses, settlements, balances, alerts, and digests", async () => {
    const endpoints = [
      `/groups/${groupId}`,
      `/expenses?groupId=${groupId}`,
      `/settlements?groupId=${groupId}`,
      `/settlements/balances?groupId=${groupId}`,
      `/alerts?groupId=${groupId}`,
      `/digests?month=2026-12&groupId=${groupId}`,
    ];

    for (const ep of endpoints) {
      const res = await api(ep, {}, outsiderToken);
      assert.equal(res.status, 403, `Expected 403 for outsider on ${ep}, got ${res.status}`);
    }
  });

  it("isolates 'All Groups' monthly digests per user", async () => {
    const ownerDigest = await api("/digests?month=2026-12&groupId=all", {}, ownerToken);
    assert.equal(ownerDigest.status, 200);
    const ownerSpend = (ownerDigest.body.data!.digest as { totalSpending: number }).totalSpending;
    assert.ok(ownerSpend >= 500);

    // Outsider has 0 groups/expenses and must NOT receive Owner's or seeded global digest
    const outsiderDigest = await api("/digests?month=2026-12&groupId=all", {}, outsiderToken);
    assert.equal(outsiderDigest.status, 200);
    const outsiderSpend = (outsiderDigest.body.data!.digest as { totalSpending: number }).totalSpending;
    assert.equal(outsiderSpend, 0);
  });

  it("allows viewers to log expenses they paid, but not edit or delete expenses or review alerts", async () => {
    const createRes = await api(
      "/expenses",
      {
        method: "POST",
        body: JSON.stringify({
          groupId,
          title: "Viewer Expense Paid by Another Member",
          amount: 100,
          category: "Groceries",
          paidBy: ownerId,
          splitMethod: "equal",
          splitBetween: [ownerId, viewerId],
        }),
      },
      viewerToken
    );
    assert.equal(createRes.status, 403);

    const unassignedRes = await api(
      `/settlements/${unassignedSettlementId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "completed" }) },
      viewerToken
    );
    assert.equal(unassignedRes.status, 403);

    const ownExpenseRes = await api(
      "/expenses",
      {
        method: "POST",
        body: JSON.stringify({
          groupId,
          title: "Viewer Expense",
          amount: 100,
          category: "Groceries",
          paidBy: viewerId,
          splitMethod: "equal",
          splitBetween: [ownerId, viewerId],
        }),
      },
      viewerToken
    );
    assert.equal(ownExpenseRes.status, 201);
    const viewerExpenseId = (ownExpenseRes.body.data!.expense as { _id: string })._id;

    const editRes = await api(
      `/expenses/${viewerExpenseId}`,
      { method: "PATCH", body: JSON.stringify({ title: "Tampered" }) },
      viewerToken
    );
    assert.equal(editRes.status, 403);

    const deleteRes = await api(`/expenses/${viewerExpenseId}`, { method: "DELETE" }, viewerToken);
    assert.equal(deleteRes.status, 403);

    const alertsRes = await api(`/alerts?groupId=${groupId}`, {}, viewerToken);
    assert.equal(alertsRes.status, 200);
    const alerts = alertsRes.body.data!.alerts as { _id: string }[];
    assert.ok(alerts.length >= 1);

    const reviewRes = await api(
      `/alerts/${alerts[0]._id}/review`,
      { method: "PATCH", body: JSON.stringify({ reviewStatus: "confirmed_legit" }) },
      viewerToken
    );
    assert.equal(reviewRes.status, 403);

    const adminRes = await api("/admin/overview", {}, viewerToken);
    assert.equal(adminRes.status, 403);
  });

  it("allows viewer to read group details and confirm a settlement involving themselves", async () => {
    const grpRes = await api(`/groups/${groupId}`, {}, viewerToken);
    assert.equal(grpRes.status, 200);

    const createRes = await api(
      "/settlements",
      {
        method: "POST",
        body: JSON.stringify({
          groupId,
          paidBy: viewerId,
          receivedBy: ownerId,
          amount: 10,
          currency: "MAD",
          paymentMethod: "cash",
          status: "pending",
        }),
      },
      viewerToken
    );
    assert.equal(createRes.status, 403);

    const cancelRes = await api(
      `/settlements/${settlementId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "cancelled" }) },
      viewerToken
    );
    assert.equal(cancelRes.status, 403);

    const confirmRes = await api(
      `/settlements/${settlementId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "completed" }) },
      viewerToken
    );
    assert.equal(confirmRes.status, 200);
    assert.equal((confirmRes.body.data!.settlement as { status: string }).status, "completed");
  });

  it("allows updating user profile and notification preferences via PATCH /auth/me", async () => {
    const res = await api(
      "/auth/me",
      {
        method: "PATCH",
        body: JSON.stringify({
          name: "Charlie Updated",
          preferences: { currency: "EUR", language: "fr", notificationsEnabled: false },
        }),
      },
      viewerToken
    );
    assert.equal(res.status, 200);
    const updatedUser = res.body.data!.user as {
      name: string;
      preferences: { currency: string; language: string; notificationsEnabled: boolean };
    };
    assert.equal(updatedUser.name, "Charlie Updated");
    assert.equal(updatedUser.preferences.currency, "EUR");
    assert.equal(updatedUser.preferences.language, "fr");
    assert.equal(updatedUser.preferences.notificationsEnabled, false);
  });
});
