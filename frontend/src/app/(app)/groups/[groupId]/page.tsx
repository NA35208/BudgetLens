"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
  Activity,
  ArrowLeft,
  ArrowRight,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { PageTransition } from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  ApiClientError,
  apiRequest,
  ExpenseItem,
  GroupBalanceReport,
  GroupItem,
  SettlementItem,
} from "@/lib/api";
import {
  formatCurrency,
  formatRelativeTime,
  formatShortDate,
  getAvatarColor,
  getInitials,
} from "@/lib/format";

interface GroupDetailsPayload {
  group: GroupItem;
  myGroupRole: "admin" | "member" | "viewer";
  balances: GroupBalanceReport;
  expenses: ExpenseItem[];
  settlements: SettlementItem[];
  activities: {
    _id: string;
    actorName: string;
    action: string;
    createdAt: string;
  }[];
  analytics: {
    categoryBreakdown: { category: string; amount: number }[];
    monthlySeries: { month: string; amount: number }[];
  };
}

export default function GroupDetailsPage() {
  const params = useParams<{ groupId: string }>();
  const groupId = params?.groupId;
  const { user } = useAuth();
  const { showToast } = useToast();

  const [details, setDetails] = useState<GroupDetailsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState<"member" | "admin" | "viewer">("member");
  const [submittingMember, setSubmittingMember] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);

  const loadDetails = useCallback(async () => {
    if (!groupId) return;
    try {
      const data = await apiRequest<GroupDetailsPayload>(`/groups/${groupId}`);
      setDetails(data);
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load group",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setLoading(false);
    }
  }, [groupId, showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDetails();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDetails]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupId || !memberEmail.trim()) return;
    setSubmittingMember(true);
    try {
      await apiRequest(`/groups/${groupId}/members`, {
        method: "POST",
        body: JSON.stringify({
          email: memberEmail.trim(),
          name: memberName.trim() || undefined,
          role: memberRole,
        }),
      });
      showToast({ type: "success", title: "Member added to group" });
      setAddMemberOpen(false);
      setMemberEmail("");
      setMemberName("");
      setMemberRole("member");
      await loadDetails();
    } catch (err) {
      showToast({
        type: "error",
        title: "Could not add member",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSubmittingMember(false);
    }
  };

  const handleToggleRole = async (userId: string, nextRole: "admin" | "member" | "viewer") => {
    if (!groupId) return;
    try {
      await apiRequest(`/groups/${groupId}/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      showToast({ type: "success", title: `Role updated to ${nextRole}` });
      await loadDetails();
    } catch (err) {
      showToast({
        type: "error",
        title: "Could not update role",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    }
  };

  const handleRemoveMember = async () => {
    if (!groupId || !removeTarget) return;
    try {
      await apiRequest(`/groups/${groupId}/members/${removeTarget.userId}`, {
        method: "DELETE",
      });
      showToast({ type: "success", title: `${removeTarget.name} removed` });
      setRemoveTarget(null);
      await loadDetails();
    } catch (err) {
      showToast({
        type: "error",
        title: "Could not remove member",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    }
  };

  if (loading) return <DashboardSkeleton />;
  if (!details) {
    return (
      <EmptyState
        title="Group not found"
        description="You may not have access to this group or it has been deleted."
        action={
          <Link
            href="/groups"
            className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
          >
            Back to Groups
          </Link>
        }
      />
    );
  }

  const { group, myGroupRole, balances, expenses, settlements, activities, analytics } =
    details;
  const isAdmin = myGroupRole === "admin" || user?.role === "admin";
  const isViewer = myGroupRole === "viewer" && user?.role !== "admin";
  const myBal =
    balances.memberBalances.find((m) => m.userId === user?.id)?.netBalance ?? 0;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <Link
              href="/groups"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#101828]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Groups
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[#101828]">{group.name}</h1>
              <Badge tone="blue" className="capitalize">
                {group.type}
              </Badge>
              <Badge tone="neutral">{group.currency}</Badge>
              <Badge tone="cyan" className="capitalize">
                Default: {group.defaultSplitRule}
              </Badge>
            </div>
            {group.description && (
              <p className="text-sm text-[#667085]">{group.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setAddMemberOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-semibold text-[#101828] hover:bg-slate-50"
              >
                <UserPlus className="h-4 w-4 text-[#2563EB]" />
                Add Member
              </button>
            )}
            {!isViewer && (
              <Link
                href={`/expenses?new=1&groupId=${group._id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-sm shadow-blue-600/20"
              >
                <Plus className="h-4 w-4" />
                Add Expense
              </Link>
            )}
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Total Group Spending
            </p>
            <p className="mt-2 text-2xl font-bold text-[#101828] tabular-nums">
              {formatCurrency(balances.totalExpenses, group.currency)}
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Across {expenses.length} recorded expense(s)
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Your Net Balance
            </p>
            <p
              className={`mt-2 text-2xl font-bold tabular-nums ${
                Math.abs(myBal) < 0.01
                  ? "text-[#667085]"
                  : myBal > 0
                  ? "text-[#10B981]"
                  : "text-[#EF4444]"
              }`}
            >
              {myBal > 0 ? "+" : ""}
              {formatCurrency(myBal, group.currency)}
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              {Math.abs(myBal) < 0.01
                ? "All settled in this group"
                : myBal > 0
                ? "Others owe you"
                : "You owe group members"}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Completed Settlements
            </p>
            <p className="mt-2 text-2xl font-bold text-[#101828] tabular-nums">
              {formatCurrency(balances.totalCompletedSettlements, group.currency)}
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              {balances.transfers.length} suggested transfer(s) remaining
            </p>
          </div>
        </div>

        {/* Members & Individual Balances + Analytics */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-[#2563EB]" />
                Members &amp; Individual Balances
              </h2>
              <span className="text-xs text-[#667085]">
                {group.members.length} members
              </span>
            </div>

            <div className="space-y-2.5">
              {balances.memberBalances.map((mb) => (
                <div
                  key={mb.userId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAECF0] p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${getAvatarColor(
                        mb.email || mb.name
                      )}`}
                    >
                      {getInitials(mb.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-[#101828] truncate">
                          {mb.name}
                        </p>
                        <Badge tone={mb.role === "admin" ? "violet" : "neutral"}>
                          {mb.role}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[#667085]">
                        Paid {formatCurrency(mb.totalPaid, group.currency)} &bull; Share{" "}
                        {formatCurrency(mb.totalOwedShare, group.currency)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        Math.abs(mb.netBalance) < 0.01
                          ? "text-[#667085]"
                          : mb.netBalance > 0
                          ? "text-[#10B981]"
                          : "text-[#EF4444]"
                      }`}
                    >
                      {mb.netBalance > 0 ? "+" : ""}
                      {formatCurrency(mb.netBalance, group.currency)}
                    </span>
                    {isAdmin && mb.userId !== user?.id && (
                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`Change role for ${mb.name}`}
                          value={mb.role}
                          onChange={(e) =>
                            void handleToggleRole(
                              mb.userId,
                              e.target.value as "admin" | "member" | "viewer"
                            )
                          }
                          className="rounded-lg border border-[#D0D5DD] bg-white px-2 py-1 text-[11px] font-medium text-[#101828]"
                        >
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setRemoveTarget({ userId: mb.userId, name: mb.name })
                          }
                          title="Remove member"
                          className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Who owes whom */}
            {balances.transfers.length > 0 && (
              <div className="pt-3 border-t border-[#EAECF0] space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  Recommended Settlements
                </p>
                {balances.transfers.map((tr, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-[#101828]">
                      {tr.fromName}{" "}
                      <ArrowRight className="inline h-3 w-3 text-[#667085] mx-1" />{" "}
                      {tr.toName}
                    </span>
                    <span className="font-bold text-[#2563EB] tabular-nums">
                      {formatCurrency(tr.amount, group.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Analytics Chart */}
          <div className="lg:col-span-6 rounded-2xl border border-[#E4E7EC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#101828]">
              Category Spending Analytics
            </h2>
            <p className="text-xs text-[#667085] mb-4">
              Breakdown of total expenses by category in {group.name}
            </p>
            {analytics.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-[#667085] py-20 text-center">
                Add expenses to visualize category spending.
              </p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.categoryBreakdown}
                    margin={{ top: 10, right: 10, left: 0, bottom: 20 }}
                  >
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
                        formatCurrency(Number(val), group.currency)
                      }
                    />
                    <Bar dataKey="amount" fill="#2563EB" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Recent Expenses, Settlement History & Group Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-[#E4E7EC] bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
                <Receipt className="h-4.5 w-4.5 text-[#06B6D4]" />
                Recent Expenses
              </h2>
              <Link
                href="/expenses"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Manage
              </Link>
            </div>
            {expenses.length === 0 ? (
              <p className="text-sm text-[#667085] py-8 text-center">
                No expenses recorded in this group yet.
              </p>
            ) : (
              <div className="divide-y divide-[#EAECF0]">
                {expenses.slice(0, 6).map((exp) => (
                  <div
                    key={exp._id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#101828] truncate">
                        {exp.title}
                      </p>
                      <p className="text-xs text-[#667085]">
                        Paid by {exp.paidBy?.name} &bull; {exp.category} &bull;{" "}
                        {formatShortDate(exp.expenseDate)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[#101828] tabular-nums">
                        {formatCurrency(exp.amount, exp.currency)}
                      </p>
                      <Badge tone={exp.aiSuggested ? "violet" : "neutral"}>
                        {exp.splitMethod}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Settlement History */}
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold text-[#101828]">
                  Settlement History
                </h2>
                <Link
                  href="/settlements"
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Record
                </Link>
              </div>
              {settlements.length === 0 ? (
                <p className="text-xs text-[#667085] py-4 text-center">
                  No settlements yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {settlements.slice(0, 4).map((stl) => (
                    <div
                      key={stl._id}
                      className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#101828]">
                          {stl.paidBy.name} &rarr; {stl.receivedBy.name}
                        </p>
                        <p className="text-[#667085]">
                          {formatShortDate(stl.paymentDate)} &bull;{" "}
                          {stl.paymentMethod.replace("_", " ")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-[#101828] tabular-nums">
                          {formatCurrency(stl.amount, stl.currency)}
                        </p>
                        <Badge tone={statusTone(stl.status)}>{stl.status}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Activity History */}
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
              <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2 mb-3">
                <Activity className="h-4 w-4 text-[#7C3AED]" />
                Group Activity
              </h2>
              {activities.length === 0 ? (
                <p className="text-xs text-[#667085] py-4 text-center">
                  No activity logged yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {activities.slice(0, 8).map((act) => (
                    <div key={act._id} className="text-xs flex items-start justify-between gap-2">
                      <p className="text-[#101828]">
                        <span className="font-semibold">{act.actorName}</span>{" "}
                        <span className="text-[#667085]">
                          {act.action.toLowerCase().replace(/_/g, " ")}
                        </span>
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Add Member Modal */}
        <Modal
          open={addMemberOpen}
          onClose={() => setAddMemberOpen(false)}
          title="Add Group Member"
          subtitle="Invite an existing user by email, or enter a name to provision a new member."
        >
          <form onSubmit={handleAddMember} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="member@example.com"
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1">
                Full Name (required if user is new)
              </label>
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Amine Benali"
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1">
                Group Role
              </label>
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as "member" | "admin" | "viewer")}
                className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="member">Member</option>
                <option value="viewer">Viewer (Limited / Read-Only)</option>
                <option value="admin">Group Admin</option>
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAddMemberOpen(false)}
                className="rounded-xl border border-[#D0D5DD] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingMember}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submittingMember ? "Adding..." : "Add Member"}
              </button>
            </div>
          </form>
        </Modal>

        {/* Confirm Remove Member */}
        <ConfirmDialog
          open={Boolean(removeTarget)}
          onClose={() => setRemoveTarget(null)}
          onConfirm={() => void handleRemoveMember()}
          title={`Remove ${removeTarget?.name}?`}
          description="They will lose access to future expenses in this group, while past financial records remain intact."
          confirmLabel="Remove Member"
        />
      </div>
    </PageTransition>
  );
}
