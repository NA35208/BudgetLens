"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  Award,
  Lightbulb,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Badge, severityTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { AnimatedNumber, PageTransition } from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/context/ToastContext";
import {
  ApiClientError,
  apiRequest,
  GroupItem,
  MonthlyDigestItem,
} from "@/lib/api";
import { formatCurrency } from "@/lib/format";

export default function MonthlyDigestPage() {
  const { showToast } = useToast();
  const [month, setMonth] = useState("2026-12");
  const [monthOptions, setMonthOptions] = useState<
    { val: string; label: string }[]
  >([
    { val: "2026-12", label: "December 2026" },
    { val: "2026-11", label: "November 2026" },
    { val: "2026-10", label: "October 2026" },
    { val: "2026-09", label: "September 2026" },
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      const now = new Date();
      const current = `${now.getUTCFullYear()}-${String(
        now.getUTCMonth() + 1
      ).padStart(2, "0")}`;
      setMonth(current);
      setMonthOptions(
        Array.from({ length: 6 }, (_, idx) => {
          const d = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - idx, 1)
          );
          const val = `${d.getUTCFullYear()}-${String(
            d.getUTCMonth() + 1
          ).padStart(2, "0")}`;
          const label = d.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          });
          return { val, label };
        })
      );
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const [groupId, setGroupId] = useState("all");
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [digest, setDigest] = useState<MonthlyDigestItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadGroupsAndDigest = useCallback(
    async (refresh = false) => {
      try {
        if (groups.length === 0) {
          const gRes = await apiRequest<{ groups: GroupItem[] }>("/groups");
          setGroups(gRes.groups);
        }
        const endpoint = refresh
          ? "/digests/generate"
          : `/digests?month=${month}&groupId=${groupId}`;
        const dRes = await apiRequest<{ digest: MonthlyDigestItem }>(
          endpoint,
          refresh
            ? {
                method: "POST",
                body: JSON.stringify({ month, groupId }),
              }
            : {}
        );
        setDigest(dRes.digest);
        if (refresh) {
          showToast({
            type: "success",
            title: "AI Digest refreshed",
            description: `Generated fresh summary for ${month}.`,
          });
        }
      } catch (err) {
        showToast({
          type: "error",
          title: "Failed to load digest",
          description: err instanceof ApiClientError ? err.message : "Try again",
        });
      } finally {
        setLoading(false);
        setGenerating(false);
      }
    },
    [month, groupId, groups.length, showToast]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      void loadGroupsAndDigest(false);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, groupId]);

  const handleRegenerate = () => {
    setGenerating(true);
    void loadGroupsAndDigest(true);
  };

  if (loading) return <DashboardSkeleton />;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
                Monthly AI Financial Digest
              </h1>
              {digest && (
                <Badge tone="violet">
                  <Sparkles className="h-3 w-3" />
                  {digest.source === "ai" ? "LLM Powered" : "Smart Digest"}
                </Badge>
              )}
            </div>
            <p className="text-sm text-[#667085] mt-0.5">
              Executive summary of shared spending, category shifts, top contributors,
              and AI recommendations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-medium"
            >
              {monthOptions.map((m) => (
                <option key={m.val} value={m.val}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-medium"
            >
              <option value="all">All Groups</option>
              {groups.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={generating}
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${generating ? "animate-spin" : ""}`}
              />
              {generating ? "Generating..." : "Refresh AI Digest"}
            </button>
          </div>
        </div>

        {!digest ? (
          <EmptyState
            title="No digest available for this selection"
            description="Click Refresh AI Digest to compile spending insights for this period."
          />
        ) : (
          <>
            {/* Top Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  Total Monthly Spending
                </p>
                <p className="mt-2.5 text-2xl font-bold text-[#101828]">
                  <AnimatedNumber
                    value={digest.totalSpending}
                    suffix={` ${digest.currency}`}
                  />
                </p>
                <p className="mt-1 text-xs text-[#667085]">Period: {digest.month}</p>
              </div>

              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  vs. Previous Month
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <p
                    className={`text-2xl font-bold tabular-nums ${
                      digest.changePercentage > 0
                        ? "text-[#EF4444]"
                        : "text-[#10B981]"
                    }`}
                  >
                    {digest.changePercentage > 0 ? "+" : ""}
                    {digest.changePercentage.toFixed(1)}%
                  </p>
                  {digest.changePercentage >= 0 ? (
                    <TrendingUp className="h-5 w-5 text-[#EF4444]" />
                  ) : (
                    <TrendingDown className="h-5 w-5 text-[#10B981]" />
                  )}
                </div>
                <p className="mt-1 text-xs text-[#667085]">
                  Prior: {formatCurrency(digest.previousMonthSpending, digest.currency)}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  Open Transfers
                </p>
                <p className="mt-2.5 text-2xl font-bold text-[#2563EB] tabular-nums">
                  {digest.outstandingBalances.length}
                </p>
                <p className="mt-1 text-xs text-[#667085]">
                  Totaling{" "}
                  {formatCurrency(
                    digest.outstandingBalances.reduce((s, b) => s + b.amount, 0),
                    digest.currency
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  Unusual Charges
                </p>
                <p className="mt-2.5 text-2xl font-bold text-[#F59E0B] tabular-nums">
                  {digest.unusualExpenses.length}
                </p>
                <p className="mt-1 text-xs text-[#667085]">
                  Flagged during {digest.month}
                </p>
              </div>
            </div>

            {/* AI Insights & Recommendations */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/70 via-white to-white p-6 space-y-4">
                <h2 className="text-base font-bold text-[#101828] flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[#7C3AED]" />
                  AI-Generated Financial Insights
                </h2>
                <ul className="space-y-3">
                  {digest.insights.map((ins, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-violet-100 bg-white p-3.5 text-sm text-[#101828] leading-relaxed"
                    >
                      {ins}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50/70 via-white to-white p-6 space-y-4">
                <h2 className="text-base font-bold text-[#101828] flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-[#06B6D4]" />
                  Actionable Recommendations
                </h2>
                <ul className="space-y-3">
                  {digest.recommendations.map((rec, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-cyan-100 bg-white p-3.5 text-sm text-[#101828] leading-relaxed"
                    >
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Category Breakdown + Top Contributors */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-[#E4E7EC] bg-white p-6">
                <h2 className="text-base font-semibold text-[#101828] mb-4">
                  Spending by Category ({digest.month})
                </h2>
                {digest.categoryBreakdown.length === 0 ? (
                  <p className="text-sm text-[#667085] py-16 text-center">
                    No expenses recorded for this month.
                  </p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={digest.categoryBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                        <XAxis
                          dataKey="category"
                          tick={{ fill: "#667085", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: "#667085", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val: unknown) =>
                            formatCurrency(Number(val), digest.currency)
                          }
                        />
                        <Bar dataKey="amount" fill="#2563EB" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                  <Award className="h-4.5 w-4.5 text-[#F59E0B]" />
                  Top Contributors
                </h2>
                {digest.topContributors.length === 0 ? (
                  <p className="text-sm text-[#667085] py-8 text-center">
                    No contributors this month.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {digest.topContributors.map((c, idx) => (
                      <div
                        key={c.user || idx}
                        className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3.5"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#101828]">
                            #{idx + 1} {c.name}
                          </p>
                          <p className="text-xs text-[#667085]">
                            {c.expenseCount} expense{c.expenseCount !== 1 ? "s" : ""} paid
                          </p>
                        </div>
                        <span className="text-sm font-bold text-[#2563EB] tabular-nums">
                          {formatCurrency(c.totalPaid, digest.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Outstanding Balances & Unusual Expenses */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-3">
                <h2 className="text-base font-semibold text-[#101828]">
                  Outstanding Balances Snapshot
                </h2>
                {digest.outstandingBalances.length === 0 ? (
                  <p className="text-xs text-[#667085] py-4">
                    All group balances are currently settled.
                  </p>
                ) : (
                  digest.outstandingBalances.map((b, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-4 py-3 text-xs"
                    >
                      <span className="font-semibold text-[#101828]">
                        {b.fromName}{" "}
                        <ArrowRight className="inline h-3 w-3 mx-1 text-[#667085]" />{" "}
                        {b.toName}
                      </span>
                      <span className="font-bold text-[#EF4444] tabular-nums">
                        {formatCurrency(b.amount, digest.currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-3">
                <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                  <ShieldAlert className="h-4.5 w-4.5 text-[#F59E0B]" />
                  Flagged Unusual Expenses
                </h2>
                {digest.unusualExpenses.length === 0 ? (
                  <p className="text-xs text-[#667085] py-4">
                    No unusual expenses flagged during this period.
                  </p>
                ) : (
                  digest.unusualExpenses.map((u, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#101828]">
                          {u.title}
                        </span>
                        <Badge tone={severityTone(u.severity)}>
                          {u.severity.replace("_", " ")}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#667085]">{u.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </PageTransition>
  );
}
