import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Types } from "mongoose";
import { calculateExpenseShares, computeGroupBalances } from "../src/services/finance.service";

describe("calculateExpenseShares", () => {
  const u1 = new Types.ObjectId().toString();
  const u2 = new Types.ObjectId().toString();
  const u3 = new Types.ObjectId().toString();

  it("splits an indivisible amount equally with exact cent conservation", () => {
    const result = calculateExpenseShares({
      totalAmount: 100,
      splitMethod: "equal",
      participantIds: [u1, u2, u3],
    });

    assert.equal(result.shares.length, 3);
    assert.deepEqual(
      result.shares.map((s) => s.amount),
      [33.34, 33.33, 33.33]
    );
    const total = result.shares.reduce((acc, s) => acc + Math.round(s.amount * 100), 0);
    assert.equal(total, 10000);
  });

  it("handles excluded members and recomputes shares for active participants", () => {
    const result = calculateExpenseShares({
      totalAmount: 450,
      splitMethod: "excluded",
      participantIds: [u1, u2, u3],
      excludedMemberIds: [u3],
    });

    assert.equal(result.splitBetween.length, 2);
    assert.equal(result.excludedMembers.length, 1);
    assert.deepEqual(
      result.shares.map((s) => s.amount),
      [225, 225]
    );
  });

  it("calculates percentage splits with largest-remainder rounding", () => {
    const result = calculateExpenseShares({
      totalAmount: 100.01,
      splitMethod: "percentage",
      participantIds: [u1, u2, u3],
      rawShares: [
        { userId: u1, percentage: 50 },
        { userId: u2, percentage: 25 },
        { userId: u3, percentage: 25 },
      ],
    });

    const totalCents = result.shares.reduce((acc, s) => acc + Math.round(s.amount * 100), 0);
    assert.equal(totalCents, 10001);
  });

  it("rejects percentage splits that do not sum to 100%", () => {
    assert.throws(
      () =>
        calculateExpenseShares({
          totalAmount: 200,
          splitMethod: "percentage",
          participantIds: [u1, u2],
          rawShares: [
            { userId: u1, percentage: 60 },
            { userId: u2, percentage: 30 },
          ],
        }),
      /Percentages must sum to 100%/
    );
  });

  it("rejects exact splits whose shares do not match the total", () => {
    assert.throws(
      () =>
        calculateExpenseShares({
          totalAmount: 500,
          splitMethod: "exact",
          participantIds: [u1, u2],
          rawShares: [
            { userId: u1, amount: 200 },
            { userId: u2, amount: 250 },
          ],
        }),
      /Sum of participant shares/
    );
  });
});

describe("computeGroupBalances", () => {
  it("computes deterministic member balances, ignores pending/cancelled settlements, and simplifies transfers", () => {
    const id1 = new Types.ObjectId();
    const id2 = new Types.ObjectId();
    const id3 = new Types.ObjectId();

    const members = [
      { user: { _id: id1, name: "Salma", email: "salma@example.com" }, role: "admin" },
      { user: { _id: id2, name: "Youssef", email: "youssef@example.com" }, role: "member" },
      { user: { _id: id3, name: "Nadia", email: "nadia@example.com" }, role: "member" },
    ];

    const expenses = [
      {
        _id: new Types.ObjectId(),
        title: "Rent",
        amount: 3000,
        paidBy: id1,
        shares: [
          { user: id1, amount: 1000 },
          { user: id2, amount: 1000 },
          { user: id3, amount: 1000 },
        ],
        expenseDate: new Date("2026-12-01"),
      },
      {
        _id: new Types.ObjectId(),
        title: "Groceries",
        amount: 300,
        paidBy: id2,
        shares: [
          { user: id1, amount: 100 },
          { user: id2, amount: 100 },
          { user: id3, amount: 100 },
        ],
        expenseDate: new Date("2026-12-02"),
      },
    ];

    const settlements = [
      {
        _id: new Types.ObjectId(),
        paidBy: id3,
        receivedBy: id1,
        amount: 500,
        status: "completed",
        paymentDate: new Date("2026-12-03"),
        paymentMethod: "bank_transfer",
      },
      {
        _id: new Types.ObjectId(),
        paidBy: id2,
        receivedBy: id1,
        amount: 800,
        status: "pending",
        paymentDate: new Date("2026-12-04"),
        paymentMethod: "cash",
      },
      {
        _id: new Types.ObjectId(),
        paidBy: id3,
        receivedBy: id1,
        amount: 600,
        status: "cancelled",
        paymentDate: new Date("2026-12-05"),
        paymentMethod: "cash",
      },
    ];

    const report = computeGroupBalances({
      groupId: new Types.ObjectId().toString(),
      groupName: "Casablanca Flat 4B",
      currency: "MAD",
      members,
      expenses,
      settlements,
    });

    assert.equal(report.totalExpenses, 3300);
    assert.equal(report.totalCompletedSettlements, 500);

    const salma = report.memberBalances.find((m) => m.name === "Salma")!;
    const youssef = report.memberBalances.find((m) => m.name === "Youssef")!;
    const nadia = report.memberBalances.find((m) => m.name === "Nadia")!;

    // Salma: paid 3000, share 1100, received 500 => +1400
    assert.equal(salma.netBalance, 1400);
    // Youssef: paid 300, share 1100 => -800 (pending settlement ignored)
    assert.equal(youssef.netBalance, -800);
    // Nadia: paid 0, share 1100, settled out 500 => -600 (cancelled ignored)
    assert.equal(nadia.netBalance, -600);

    // Zero-sum invariant
    const netSum = salma.netBalance + youssef.netBalance + nadia.netBalance;
    assert.equal(netSum, 0);

    assert.deepEqual(report.transfers, [
      { fromUserId: id2.toString(), fromName: "Youssef", toUserId: id1.toString(), toName: "Salma", amount: 800 },
      { fromUserId: id3.toString(), fromName: "Nadia", toUserId: id1.toString(), toName: "Salma", amount: 600 },
    ]);
  });
});
