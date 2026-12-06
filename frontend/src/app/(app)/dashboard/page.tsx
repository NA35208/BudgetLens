"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  CreditCard,
  HandCoins,
  Plus,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AnimatedNumber,
  FadeInCard,
  PageTransition,
} from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/context/ToastContext";
import { ApiClientError, apiRequest, MemberDashboardData } from "@/lib/api";
import {
  CATEGORY_COLORS,
  formatCurrency,
  formatRelativeTime,
  formatShortDate,
} from "@/lib/format";

export default function MemberDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest<MemberDashboardData>("/dashboard/member");
      setData(res);
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : "Failed to load dashboard";
      showToast({ type: "error", title: "Error loading dashboard", description: msg });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  const handleConfirmSettlement = async (settlementId: string) => {
    setConfirmingId(settlementId);
    try {
      await apiRequest(`/settlements/${settlementId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" }),
      });
      showToast({
        type: "success",
        title: "Settlement confirmed",
        description: "Group balances have been recalculated.",
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: "error",
        title: "Could not confirm settlement",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setConfirmingId(null);
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <EmptyState
        title="Unable to load dashboard"
        description="Please refresh the page or check your backend connection."
        action={
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
          >
            Retry
          </button>
        }
      />
    );
  }

  const { kpis } = data;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Welcome / Quick Actions Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
              Financial Overview
            </h1>
            <p className="text-sm text-[#667085] mt-0.5">
              Real-time balances, monthly spending trends, and pending settlements.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {kpis.openAlertsCount > 0 && (
              <Link
                href="/alerts"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors"
              >
                <ShieldAlert className="h-4 w-4 text-[#F59E0B]" />
                {kpis.openAlertsCount} Open AI Alert{kpis.openAlertsCount > 1 ? "s" : ""}
              </Link>
            )}
            <Link
              href="/groups"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#101828] hover:bg-slate-50 transition-colors"
            >
              <Users className="h-4 w-4 text-[#667085]" />
              Manage Groups
            </Link>
            <Link
              href="/expenses?new=1"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors shadow-sm shadow-blue-600/20"
            >
              <Plus className="h-4 w-4" />
              New Expense
            </Link>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <FadeInCard
            delay={0}
            className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Active Groups
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#101828]">
              <AnimatedNumber value={kpis.totalActiveGroups} decimals={0} />
            </p>
            <p className="mt-1.5 text-xs text-[#667085]">
              Shared households, family &amp; trips
            </p>
          </FadeInCard>

          <FadeInCard
            delay={0.05}
            className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Monthly Expenses
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-[#06B6D4]">
                <TrendingUp className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-bold text-[#101828]">
              <AnimatedNumber
                value={kpis.totalMonthlyExpenses}
                suffix={` ${kpis.currency}`}
              />
            </p>
            <p className="mt-1.5 text-xs text-[#667085]">
              Recorded across groups this month
            </p>
          </FadeInCard>

          <FadeInCard
            delay={0.1}
            className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Amount I Owe
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-[#EF4444]">
                <ArrowUpRight className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-bold text-[#EF4444]">
              <AnimatedNumber
                value={kpis.amountIOwe}
                suffix={` ${kpis.currency}`}
              />
            </p>
            <Link
              href="/balances"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#667085] hover:text-[#2563EB]"
            >
              View settlement paths <ArrowRight className="h-3 w-3" />
            </Link>
          </FadeInCard>

          <FadeInCard
            delay={0.15}
            className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Owed To Me
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#10B981]">
                <ArrowDownLeft className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-bold text-[#10B981]">
              <AnimatedNumber
                value={kpis.amountOwedToMe}
                suffix={` ${kpis.currency}`}
              />
            </p>
            <Link
              href="/settlements"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#667085] hover:text-[#10B981]"
            >
              Track repayments <ArrowRight className="h-3 w-3" />
            </Link>
          </FadeInCard>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <FadeInCard
            delay={0.18}
            className="lg:col-span-7 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#101828]">
                  Monthly Group Spending Trend
                </h3>
                <p className="text-xs text-[#667085]">
                  Combined expenses across your active groups (last 6 months)
                </p>
              </div>
              <Link
                href="/digest"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Open AI Digest
              </Link>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.monthlySpendingChart}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#667085", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#667085", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#E4E7EC",
                      fontSize: "12px",
                    }}
                    formatter={(val: unknown) => [
                      formatCurrency(Number(val), kpis.currency),
                      "Spending",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#spendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </FadeInCard>

          <FadeInCard
            delay={0.22}
            className="lg:col-span-5 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs"
          >
            <div className="mb-4">
              <h3 className="text-base font-semibold text-[#101828]">
                Spending by Category
              </h3>
              <p className="text-xs text-[#667085]">
                Distribution across top shared expense categories
              </p>
            </div>
            {data.spendingByCategory.length === 0 ? (
              <p className="text-sm text-[#667085] py-16 text-center">
                No category data yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.spendingByCategory}
                        dataKey="amount"
                        nameKey="category"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {data.spendingByCategory.map((entry, idx) => (
                          <Cell
                            key={entry.category}
                            fill={
                              CATEGORY_COLORS[entry.category] ||
                              ["#2563EB", "#06B6D4", "#7C3AED", "#10B981", "#F59E0B"][
                                idx % 5
                              ]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: unknown) =>
                          formatCurrency(Number(val), kpis.currency)
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2.5">
                  {data.spendingByCategory.slice(0, 5).map((cat, idx) => {
                    const dotColor =
                      CATEGORY_COLORS[cat.category] ||
                      ["#2563EB", "#06B6D4", "#7C3AED", "#10B981", "#F59E0B"][idx % 5];
                    return (
                      <div
                        key={cat.category}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="flex items-center gap-2 text-[#101828] font-medium truncate">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span className="truncate">{cat.category}</span>
                        </span>
                        <span className="font-semibold text-[#101828] tabular-nums ml-2">
                          {cat.amount.toLocaleString("en-US", {
                            maximumFractionDigits: 0,
                          })}{" "}
                          {kpis.currency}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </FadeInCard>
        </div>

        {/* Group Balances + Pending Settlements + Notifications */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Group Balances */}
          <FadeInCard
            delay={0.25}
            className="lg:col-span-5 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#101828]">
                Group Balances
              </h3>
              <Link
                href="/balances"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Full breakdown
              </Link>
            </div>
            {data.groupBalances.length === 0 ? (
              <p className="text-sm text-[#667085] py-6 text-center">
                Join or create a group to see balances.
              </p>
            ) : (
              <div className="space-y-3">
                {data.groupBalances.map((gb) => {
                  const positive = gb.myNetBalance >= 0;
                  return (
                    <Link
                      key={gb.groupId}
                      href={`/groups/${gb.groupId}`}
                      className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F7F9FC]/60 p-3.5 hover:border-[#2563EB]/40 hover:bg-white transition-all"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#101828] truncate">
                          {gb.groupName}
                        </p>
                        <p className="text-xs text-[#667085] mt-0.5">
                          {gb.memberCount} members &bull; Total{" "}
                          {formatCurrency(gb.totalExpenses, gb.currency)}
                        </p>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            Math.abs(gb.myNetBalance) < 0.01
                              ? "text-[#667085]"
                              : positive
                              ? "text-[#10B981]"
                              : "text-[#EF4444]"
                          }`}
                        >
                          {positive && gb.myNetBalance > 0 ? "+" : ""}
                          {formatCurrency(gb.myNetBalance, gb.currency)}
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          {Math.abs(gb.myNetBalance) < 0.01
                            ? "Settled"
                            : positive
                            ? "Owed to you"
                            : "You owe"}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </FadeInCard>

          {/* Pending Settlements */}
          <FadeInCard
            delay={0.28}
            className="lg:col-span-4 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#101828]">
                Pending Settlements
              </h3>
              <Link
                href="/settlements"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                All settlements
              </Link>
            </div>
            {data.pendingSettlements.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D0D5DD] p-6 text-center">
                <HandCoins className="h-7 w-7 text-[#10B981] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#101828]">
                  No pending settlements
                </p>
                <p className="text-xs text-[#667085] mt-1">
                  All proposed repayments have been reconciled.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.pendingSettlements.map((stl) => (
                  <div
                    key={stl._id}
                    className="rounded-xl border border-[#EAECF0] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#101828] truncate">
                          {stl.paidBy.name} &rarr; {stl.receivedBy.name}
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          {stl.group.name} &bull; {formatShortDate(stl.paymentDate)}
                        </p>
                      </div>
                      <Badge tone="warning">Pending</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#101828] tabular-nums">
                        {formatCurrency(stl.amount, stl.currency)}
                      </span>
                      <button
                        type="button"
                        disabled={confirmingId === stl._id}
                        onClick={() => void handleConfirmSettlement(stl._id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600 transition-colors disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {confirmingId === stl._id ? "Confirming..." : "Confirm"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </FadeInCard>

          {/* Recent Notifications */}
          <FadeInCard
            delay={0.3}
            className="lg:col-span-3 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#101828]">
                Notifications
              </h3>
              <Link
                href="/notifications"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Center
              </Link>
            </div>
            {data.recentNotifications.length === 0 ? (
              <p className="text-xs text-[#667085] py-8 text-center">
                No notifications yet.
              </p>
            ) : (
              <div className="space-y-3">
                {data.recentNotifications.slice(0, 5).map((n) => (
                  <Link
                    key={n._id}
                    href={n.link || "/notifications"}
                    className={`block rounded-xl border p-3 transition-colors ${
                      n.isRead
                        ? "border-[#EAECF0] bg-white hover:bg-slate-50"
                        : "border-blue-200 bg-blue-50/40 hover:bg-blue-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101828] truncate">
                        <Bell className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                        <span className="truncate">{n.title}</span>
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#667085] line-clamp-2">
                      {n.message}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </FadeInCard>
        </div>

        {/* Recent Transactions */}
        <FadeInCard
          delay={0.32}
          className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#101828]">
                Recent Transactions
              </h3>
              <p className="text-xs text-[#667085]">
                Latest expenses across all your shared groups
              </p>
            </div>
            <Link
              href="/expenses"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Manage all expenses
            </Link>
          </div>

          {data.recentTransactions.length === 0 ? (
            <EmptyState
              title="No expenses logged yet"
              description="Create your first shared expense to start calculating group balances."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    <th className="py-3 pr-4">Expense</th>
                    <th className="py-3 px-4 hidden sm:table-cell">Group</th>
                    <th className="py-3 px-4 hidden md:table-cell">Paid By</th>
                    <th className="py-3 px-4 hidden md:table-cell">Split</th>
                    <th className="py-3 px-4 hidden sm:table-cell">Date</th>
                    <th className="py-3 pl-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-sm">
                  {data.recentTransactions.map((tx) => (
                    <tr key={tx._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F9FC] border border-[#E4E7EC] text-[#2563EB]">
                            <CreditCard className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-[#101828]">{tx.title}</p>
                            <p className="text-xs text-[#667085]">{tx.category}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[#667085] hidden sm:table-cell">
                        {tx.group?.name}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#101828] hidden md:table-cell">
                        {tx.paidBy?.name}
                      </td>
                      <td className="py-3.5 px-4 hidden md:table-cell">
                        <Badge tone={tx.aiSuggested ? "violet" : "neutral"}>
                          {tx.splitMethod}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#667085] hidden sm:table-cell">
                        {formatShortDate(tx.expenseDate)}
                      </td>
                      <td className="py-3.5 pl-4 text-right font-bold text-[#101828] tabular-nums">
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </FadeInCard>
      </div>
    </PageTransition>
  );
}
