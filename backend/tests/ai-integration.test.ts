import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";

// Configure test environment before importing app
process.env.NODE_ENV = "test";
process.env.USE_MEMORY_DB = "true";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/budgetlens-ai-test";
process.env.JWT_SECRET = "test-jwt-secret-key-with-at-least-32-characters";

// Mutable mock behavior for the Flask AI server
let aiMockMode: "valid" | "malformed" | "error" = "valid";
let mockAiServer: http.Server;

async function startMockAiServer(): Promise<string> {
  mockAiServer = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (aiMockMode === "error") {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ success: false }));
        return;
      }
      if (aiMockMode === "malformed") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ unexpected: "invalid-schema" }));
        return;
      }

      const payload = JSON.parse(raw || "{}") as Record<string, unknown>;
      res.writeHead(200, { "Content-Type": "application/json" });

      if (req.url === "/ai/suggest-split") {
        const members = (payload.members as { id: string; name: string }[]) || [];
        const firstId = members[0]?.id || "m1";
        res.end(
          JSON.stringify({
            suggestedTitle: "Dinner Groceries",
            suggestedCategory: "Groceries",
            suggestedAmount: 300,
            splitMethod: "excluded",
            participantIds: members.slice(0, 1).map((m) => m.id),
            excludedMemberIds: members.slice(1).map((m) => m.id),
            suggestedShares: [{ userId: firstId, name: members[0]?.name || "User", amount: 300, percentage: 100 }],
            explanation: "Mock AI excluded absent member.",
            confidence: 0.94,
            source: "ai",
          })
        );
        return;
      }

      if (req.url === "/ai/detect-anomaly") {
        const exp = (payload.expense as { amount?: number }) || {};
        const isSpike = Number(exp.amount || 0) >= 2000;
        res.end(
          JSON.stringify({
            isAnomaly: isSpike,
            severity: isSpike ? "review_needed" : "info",
            category: "high_amount",
            reason: isSpike ? "Mock AI flagged unusually high charge." : "Normal charge.",
            confidence: 0.91,
            source: "ai",
          })
        );
        return;
      }

      if (req.url === "/ai/monthly-digest") {
        res.end(
          JSON.stringify({
            insights: ["Mock AI insight 1", "Mock AI insight 2", "Mock AI insight 3"],
            recommendations: ["Mock AI recommendation 1"],
            source: "ai",
          })
        );
        return;
      }

      res.writeHead(404);
      res.end();
    });
  });

  await new Promise<void>((resolve) => mockAiServer.listen(0, () => resolve()));
  const addr = mockAiServer.address();
  if (!addr || typeof addr === "string") throw new Error("Mock AI server failed");
  return `http://127.0.0.1:${addr.port}`;
}

describe("AI service integration, schema validation, and fallbacks", () => {
  let appServer: http.Server;
  let baseUrl: string;
  let token = "";
  let userId = "";
  let member2Id = "";
  let groupId = "";

  before(async () => {
    const aiUrl = await startMockAiServer();
    process.env.AI_SERVICE_URL = aiUrl;

    const { default: app } = await import("../src/app");
    appServer = app.listen(0);
    await new Promise<void>((resolve) => appServer.once("listening", () => resolve()));
    const addr = appServer.address();
    if (!addr || typeof addr === "string") throw new Error("App server failed");
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

    const u1Res = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Nadia Tester",
        email: "nadia.ai@budgetlens.app",
        password: "Password123!",
      }),
    });
    const u1Json = (await u1Res.json()) as { data: { token: string; user: { id: string } } };
    token = u1Json.data.token;
    userId = u1Json.data.user.id;

    const u2Res = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Sara Tester",
        email: "sara.ai@budgetlens.app",
        password: "Password123!",
      }),
    });
    const u2Json = (await u2Res.json()) as { data: { user: { id: string } } };
    member2Id = u2Json.data.user.id;

    const grpRes = await fetch(`${baseUrl}/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: "AI Test Apartment",
        type: "household",
        defaultSplitRule: "equal",
        currency: "MAD",
        memberEmails: ["sara.ai@budgetlens.app"],
      }),
    });
    const grpJson = (await grpRes.json()) as { data: { group: { _id: string } } };
    groupId = grpJson.data.group._id;
  });

  after(async () => {
    const { disconnectDatabase } = await import("../src/config/database");
    await new Promise<void>((resolve) => appServer.close(() => resolve()));
    await new Promise<void>((resolve) => mockAiServer.close(() => resolve()));
    await disconnectDatabase();
  });

  it("validates AI split suggestion response and recalculates deterministic shares", async () => {
    aiMockMode = "valid";
    const res = await fetch(`${baseUrl}/ai/suggest-split`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        groupId,
        note: "300 MAD groceries without Sara",
        amount: 300,
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      data: {
        suggestion: {
          source: string;
          splitMethod: string;
          suggestedShares: { amount: number }[];
        };
      };
    };
    assert.equal(json.data.suggestion.source, "ai");
    assert.equal(json.data.suggestion.splitMethod, "excluded");
    assert.equal(json.data.suggestion.suggestedShares[0].amount, 300);
  });

  it("falls back deterministically when Flask returns malformed JSON or HTTP 503", async () => {
    for (const mode of ["malformed", "error"] as const) {
      aiMockMode = mode;
      const res = await fetch(`${baseUrl}/ai/suggest-split`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          groupId,
          note: "400 MAD groceries with Nadia, Sara was absent",
          amount: 400,
        }),
      });
      assert.equal(res.status, 200);
      const json = (await res.json()) as {
        data: {
          suggestion: {
            source: string;
            excludedMemberIds: string[];
            suggestedShares: { amount: number }[];
          };
        };
      };
      assert.equal(json.data.suggestion.source, "fallback");
      assert.deepEqual(json.data.suggestion.excludedMemberIds, [member2Id]);
      assert.equal(json.data.suggestion.suggestedShares[0].amount, 400);
    }
  });

  it("evaluates anomalies on both expense creation and expense update", async () => {
    aiMockMode = "valid";
    // 1. Create normal expense
    const createRes = await fetch(`${baseUrl}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        groupId,
        title: "Normal Groceries",
        amount: 200,
        category: "Groceries",
        paidBy: userId,
        splitMethod: "equal",
        splitBetween: [userId, member2Id],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      data: { expense: { _id: string }; alert: unknown };
    };
    assert.equal(created.data.alert, null);

    // 2. Update expense to an anomalous amount -> should trigger anomaly alert
    const updateRes = await fetch(`${baseUrl}/expenses/${created.data.expense._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amount: 3500 }),
    });
    assert.equal(updateRes.status, 200);
    const updated = (await updateRes.json()) as {
      data: { alert: { severity: string; reason: string } | null };
    };
    assert.ok(updated.data.alert !== null);
    assert.equal(updated.data.alert?.severity, "review_needed");
  });

  it("generates monthly digest with AI insights and degrades gracefully on AI error", async () => {
    aiMockMode = "valid";
    const okRes = await fetch(`${baseUrl}/digests/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ month: "2026-12", groupId }),
    });
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as {
      data: { digest: { source: string; insights: string[] } };
    };
    assert.equal(okJson.data.digest.source, "ai");
    assert.equal(okJson.data.digest.insights[0], "Mock AI insight 1");

    aiMockMode = "error";
    const fbRes = await fetch(`${baseUrl}/digests/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ month: "2026-12", groupId }),
    });
    assert.equal(fbRes.status, 200);
    const fbJson = (await fbRes.json()) as {
      data: { digest: { source: string; insights: string[] } };
    };
    assert.equal(fbJson.data.digest.source, "fallback");
    assert.ok(fbJson.data.digest.insights.length >= 1);
  });
});
