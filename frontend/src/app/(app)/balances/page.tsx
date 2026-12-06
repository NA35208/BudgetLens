"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  History,
  Scale,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { AnimatedNumber, PageTransition } from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/context/ToastContext";
import {
  ApiClientError,
  apiRequest,
  GroupBalanceReport,
  SimplifiedTransfer,
} from "@/lib/api";
import { formatCurrency, formatShortDate } from "@/lib/format";

interface BalancesResponse {
  summary: {
    amountIOwe: number;
    amountOwedToMe: number;
    netBalance: number;
  };
  groupReports: GroupBalanceReport[];
}

export default function BalancesPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [data, setData] = useState<BalancesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedGroupId, setSelectedGroupId] = useState("all");
  const [settleModal, setSettleModal] = useState<{
    groupId: string;
    groupName: string;
    currency: string;
    transfer: SimplifiedTransfer;
  } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [settleNotes, setSettleNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadBalances = useCallback(async () => {
    try {
      const res = await apiRequest<BalancesResponse>(
        `/settlements/balances?groupId=${selectedGroupId}`
      );
      setData(res);
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load balances",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setLoading(false);
    }
  }, [selectedGroupId, showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadBalances();
    }, 0);
    return () => clearTimeout(t);
  }, [loadBalances]);

  const handleQuickSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleModal) return;
    setSubmitting(true);
    try {
      await apiRequest("/settlements", {
        method: "POST",
        body: JSON.stringify({
          groupId: settleModal.groupId,
          paidBy: settleModal.transfer.fromUserId,
          receivedBy: settleModal.transfer.toUserId,
          amount: settleModal.transfer.amount,
          currency: settleModal.currency,
          paymentMethod,
          notes: settleNotes || "Settled from Balances overview",
          status: "completed",
        }),
      });
      showToast({
        type: "success",
        title: "Settlement recorded & completed",
        description: "Group balances updated deterministically.",
      });
      setSettleModal(null);
      setSettleNotes("");
      await loadBalances();
    } catch (err) {
      showToast({
        type: "error",
        title: "Settlement failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <DashboardSkeleton />;
  if (!data) return null;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
              Deterministic Balances
            </h1>
            <p className="text-sm text-[#667085] mt-0.5">
              Verified who-owes-whom calculations, net member positions, and full
              calculation history.
            </p>
          </div>
          <select
            value={selectedGroupId}
            onChange={(e) => setSelectedGroupId(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-4 py-2.5 text-sm font-medium focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All My Groups</option>
            {data.groupReports.map((g) => (
              <option key={g.groupId} value={g.groupId}>
                {g.groupName}
              </option>
            ))}
          </select>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Amount I Owe
              </p>
              <ArrowUpRight className="h-5 w-5 text-[#EF4444]" />
            </div>
            <p className="mt-2.5 text-2xl font-bold text-[#EF4444]">
              <AnimatedNumber value={data.summary.amountIOwe} suffix=" MAD" />
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Owed To Me
              </p>
              <ArrowDownLeft className="h-5 w-5 text-[#10B981]" />
            </div>
            <p className="mt-2.5 text-2xl font-bold text-[#10B981]">
              <AnimatedNumber value={data.summary.amountOwedToMe} suffix=" MAD" />
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Net Position
              </p>
              <Scale className="h-5 w-5 text-[#2563EB]" />
            </div>
            <p
              className={`mt-2.5 text-2xl font-bold ${
                data.summary.netBalance >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
              }`}
            >
              {data.summary.netBalance > 0 ? "+" : ""}
              <AnimatedNumber value={data.summary.netBalance} suffix=" MAD" />
            </p>
          </div>
        </div>

        {data.groupReports.length === 0 ? (
          <EmptyState
            title="No active groups found"
            description="Create a group and add expenses to view deterministic balances."
            action={
              <button
                type="button"
                onClick={() => router.push("/groups")}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
              >
                Go to Groups
              </button>
            }
          />
        ) : (
          <div className="space-y-6">
            {data.groupReports.map((report) => (
              <div
                key={report.groupId}
                className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-6 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#101828]">
                      {report.groupName}
                    </h2>
                    <p className="text-xs text-[#667085]">
                      Total Expenses: {formatCurrency(report.totalExpenses, report.currency)}{" "}
                      &bull; Completed Settlements:{" "}
                      {formatCurrency(report.totalCompletedSettlements, report.currency)}
                    </p>
                  </div>
                  <Badge tone={report.transfers.length === 0 ? "success" : "blue"}>
                    {report.transfers.length === 0
                      ? "Fully Balanced"
                      : `${report.transfers.length} Open Transfer(s)`}
                  </Badge>
                </div>

                {/* Simplified Who Owes Whom */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#667085] mb-3">
                    Who Owes Whom (Simplified Settlement Plan)
                  </h3>
                  {report.transfers.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                      Every member in {report.groupName} is settled to 0.00{" "}
                      {report.currency}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {report.transfers.map((tr, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#EAECF0] bg-[#F7F9FC] p-3.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#101828]">
                              {tr.fromName}{" "}
                              <ArrowRight className="inline h-3.5 w-3.5 text-[#667085] mx-1" />{" "}
                              {tr.toName}
                            </p>
                            <p className="text-xs text-[#667085]">
                              Owes {formatCurrency(tr.amount, report.currency)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSettleModal({
                                groupId: report.groupId,
                                groupName: report.groupName,
                                currency: report.currency,
                                transfer: tr,
                              })
                            }
                            className="shrink-0 rounded-xl bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Settle Up
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Individual Member Ledger */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                        <th className="py-2.5 pr-4">Member</th>
                        <th className="py-2.5 px-3 text-right">Paid Upfront</th>
                        <th className="py-2.5 px-3 text-right">Total Share</th>
                        <th className="py-2.5 px-3 text-right hidden sm:table-cell">
                          Settled Out
                        </th>
                        <th className="py-2.5 px-3 text-right hidden sm:table-cell">
                          Settled In
                        </th>
                        <th className="py-2.5 pl-3 text-right">Net Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECF0] text-sm">
                      {report.memberBalances.map((mb) => (
                        <tr key={mb.userId}>
                          <td className="py-3 pr-4 font-semibold text-[#101828]">
                            {mb.name}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#667085]">
                            {formatCurrency(mb.totalPaid, report.currency)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#667085]">
                            {formatCurrency(mb.totalOwedShare, report.currency)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#667085] hidden sm:table-cell">
                            {formatCurrency(mb.settlementsPaid, report.currency)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#667085] hidden sm:table-cell">
                            {formatCurrency(mb.settlementsReceived, report.currency)}
                          </td>
                          <td
                            className={`py-3 pl-3 text-right font-bold tabular-nums ${
                              Math.abs(mb.netBalance) < 0.01
                                ? "text-[#667085]"
                                : mb.netBalance > 0
                                ? "text-[#10B981]"
                                : "text-[#EF4444]"
                            }`}
                          >
                            {mb.netBalance > 0 ? "+" : ""}
                            {formatCurrency(mb.netBalance, report.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Calculation History */}
                {report.history.length > 0 && (
                  <div className="pt-2 border-t border-[#EAECF0]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#667085] flex items-center gap-1.5 mb-3">
                      <History className="h-3.5 w-3.5" />
                      Ledger Calculation History
                    </h3>
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {report.history.slice(0, 8).map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-3 text-xs py-1.5"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#101828]">
                              {entry.title}
                            </span>{" "}
                            <span className="text-[#667085]">
                              &mdash; {entry.impactDescription}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {formatShortDate(entry.date)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Quick Settle Modal */}
        <Modal
          open={Boolean(settleModal)}
          onClose={() => setSettleModal(null)}
          title="Confirm Quick Settlement"
          subtitle={
            settleModal
              ? `${settleModal.transfer.fromName} paying ${settleModal.transfer.toName} in ${settleModal.groupName}`
              : ""
          }
          maxWidth="max-w-md"
        >
          {settleModal && (
            <form onSubmit={handleQuickSettle} className="space-y-4">
              <div className="rounded-xl bg-[#F7F9FC] border border-[#EAECF0] p-4 text-center">
                <p className="text-xs text-[#667085]">Settlement Amount</p>
                <p className="text-2xl font-bold text-[#101828] tabular-nums mt-1">
                  {formatCurrency(settleModal.transfer.amount, settleModal.currency)}
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="mobile_pay">Mobile Pay</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="Transfer reference..."
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSettleModal(null)}
                  className="rounded-xl border border-[#D0D5DD] px-4 py-2 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                >
                  {submitting ? "Recording..." : "Complete Settlement"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    </PageTransition>
  );
}
