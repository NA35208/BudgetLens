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
  Activity,
  Lock,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Badge, severityTone, statusTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { PageTransition } from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/context/ToastContext";
import {
  AlertItem,
  ApiClientError,
  apiRequest,
  ExpenseItem,
  GroupItem,
  SettlementItem,
  UserProfile,
} from "@/lib/api";
import { formatCurrency, formatRelativeTime, formatShortDate } from "@/lib/format";
interface AdminOverviewData {
  isPlatformAdmin: boolean;
  stats: {
    totalGroups: number;
    totalMembers: number;
    totalExpenseVolume: number;
    openAlertsCount: number;
    pendingSettlementsCount: number;
  };
  groups: GroupItem[];
  members: UserProfile[];
  expenses: ExpenseItem[];
  settlements: SettlementItem[];
  alerts: AlertItem[];
  auditLogs: {
    _id: string;
    actorName: string;
    action: string;
    entityType: string;
    group?: { name: string };
    createdAt: string;
  }[];
  groupAnalytics: {
    groupId: string;
    name: string;
    type: string;
    currency: string;
    memberCount: number;
    expenseCount: number;
    totalSpending: number;
    status: string;
  }[];
}

type AdminTab =
  | "overview"
  | "groups"
  | "members"
  | "transactions"
  | "alerts"
  | "audit";

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  // Group config modal
  const [configGroup, setConfigGroup] = useState<GroupItem | null>(null);
  const [splitRule, setSplitRule] = useState<"equal" | "percentage" | "exact" | "custom">("equal");
  const [categoriesInput, setCategoriesInput] = useState("");
  const [groupStatus, setGroupStatus] = useState<"active" | "paused" | "archived">("active");
  const [savingConfig, setSavingConfig] = useState(false);

  const loadAdminOverview = useCallback(async () => {
    try {
      const res = await apiRequest<AdminOverviewData>("/admin/overview");
      setData(res);
      setForbidden(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        setForbidden(true);
      } else {
        showToast({
          type: "error",
          title: "Failed to load Admin Console",
          description: err instanceof ApiClientError ? err.message : "Try again",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAdminOverview();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAdminOverview]);

  const openGroupConfig = (group: GroupItem) => {
    setConfigGroup(group);
    setSplitRule(group.defaultSplitRule);
    setCategoriesInput(group.categories.join(", "));
    setGroupStatus(group.status);
  };

  const handleSaveGroupConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configGroup) return;
    setSavingConfig(true);
    try {
      const categories = categoriesInput
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      await apiRequest(`/admin/groups/${configGroup._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          defaultSplitRule: splitRule,
          categories,
          status: groupStatus,
        }),
      });
      showToast({ type: "success", title: "Group configuration saved" });
      setConfigGroup(null);
      await loadAdminOverview();
    } catch (err) {
      showToast({
        type: "error",
        title: "Configuration failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleUserStatus = async (member: UserProfile) => {
    const uid = member.id || member._id;
    if (!uid) return;
    const nextStatus = member.status === "active" ? "suspended" : "active";
    try {
      await apiRequest(`/admin/users/${uid}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast({ type: "success", title: `User status set to ${nextStatus}` });
      await loadAdminOverview();
    } catch (err) {
      showToast({
        type: "error",
        title: "Could not update user",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    }
  };

  if (loading) return <DashboardSkeleton />;

  if (forbidden) {
    return (
      <PageTransition>
        <div className="max-w-lg mx-auto py-16 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-[#7C3AED]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#101828]">
            Administrator Access Required
          </h1>
          <p className="text-sm text-[#667085]">
            Only Platform Administrators or Group Administrators can access the Admin
            Console. Create a group to become a Group Admin, or sign in with an Admin
            account.
          </p>
        </div>
      </PageTransition>
    );
  }

  if (!data) return null;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
                Admin Governance Console
              </h1>
              <Badge tone="violet">
                <ShieldCheck className="h-3 w-3" />
                {data.isPlatformAdmin ? "Platform Admin" : "Group Admin"}
              </Badge>
            </div>
            <p className="text-sm text-[#667085] mt-0.5">
              Configure group split rules &amp; categories, review expenses &amp;
              settlements, monitor alerts, and inspect audit logs.
            </p>
          </div>
        </div>

        {/* Admin KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#667085]">
              Managed Groups
            </p>
            <p className="mt-1.5 text-2xl font-bold text-[#101828] tabular-nums">
              {data.stats.totalGroups}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#667085]">
              Total Members
            </p>
            <p className="mt-1.5 text-2xl font-bold text-[#101828] tabular-nums">
              {data.stats.totalMembers}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#667085]">
              Expense Volume
            </p>
            <p className="mt-1.5 text-xl font-bold text-[#2563EB] tabular-nums">
              {formatCurrency(data.stats.totalExpenseVolume, "MAD")}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#667085]">
              Open AI Alerts
            </p>
            <p className="mt-1.5 text-2xl font-bold text-[#EF4444] tabular-nums">
              {data.stats.openAlertsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4 col-span-2 lg:col-span-1">
            <p className="text-[11px] font-semibold uppercase text-[#667085]">
              Pending Settlements
            </p>
            <p className="mt-1.5 text-2xl font-bold text-[#F59E0B] tabular-nums">
              {data.stats.pendingSettlementsCount}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#E4E7EC] pb-3">
          {(
            [
              { id: "overview", label: "Group Analytics" },
              { id: "groups", label: "Groups & Rules" },
              { id: "members", label: "Members" },
              { id: "transactions", label: "Expenses & Settlements" },
              { id: "alerts", label: "Alerts Monitor" },
              { id: "audit", label: "Audit Logs" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === t.id
                  ? "bg-[#101828] text-white"
                  : "bg-white border border-[#E4E7EC] text-[#667085] hover:text-[#101828]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === "overview" && (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#101828]">
                Spending Volume by Group
              </h2>
              <p className="text-xs text-[#667085]">
                Comparative analytics across administered expense groups
              </p>
            </div>
            {data.groupAnalytics.length === 0 ? (
              <EmptyState
                title="No group analytics yet"
                description="Groups and expenses will appear here once created."
              />
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.groupAnalytics}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#667085", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "#667085", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Bar dataKey="totalSpending" fill="#7C3AED" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {activeTab === "groups" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.groups.map((g) => (
              <div
                key={g._id}
                className="rounded-2xl border border-[#E4E7EC] bg-white p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#101828]">{g.name}</h3>
                    <p className="text-xs text-[#667085] capitalize">
                      {g.type} &bull; {g.currency} &bull; Default Split:{" "}
                      <span className="font-semibold text-[#101828]">
                        {g.defaultSplitRule}
                      </span>
                    </p>
                  </div>
                  <Badge tone={statusTone(g.status)}>{g.status}</Badge>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#667085] mb-1.5">
                    Configured Categories
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.categories.map((cat) => (
                      <Badge key={cat} tone="neutral">
                        {cat}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openGroupConfig(g)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#101828] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Configure Rules &amp; Categories
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === "members" && (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAECF0] bg-[#F7F9FC] text-[11px] font-semibold uppercase text-[#667085]">
                    <th className="py-3.5 px-5">Member</th>
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Status</th>
                    {data.isPlatformAdmin && (
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-sm">
                  {data.members.map((m) => (
                    <tr key={m.id || m._id}>
                      <td className="py-3.5 px-5 font-semibold text-[#101828]">
                        {m.name}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#667085]">{m.email}</td>
                      <td className="py-3.5 px-4">
                        <Badge tone={m.role === "admin" ? "violet" : "neutral"}>
                          {m.role}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                      </td>
                      {data.isPlatformAdmin && (
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleToggleUserStatus(m)}
                            className="rounded-lg border border-[#D0D5DD] px-2.5 py-1 text-xs font-semibold text-[#101828] hover:bg-slate-50"
                          >
                            {m.status === "active" ? "Suspend" : "Activate"}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "transactions" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#101828]">
                Recent Group Expenses ({data.expenses.length})
              </h2>
              <div className="divide-y divide-[#EAECF0] max-h-96 overflow-y-auto">
                {data.expenses.map((exp) => (
                  <div
                    key={exp._id}
                    className="py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#101828]">{exp.title}</p>
                      <p className="text-[#667085]">
                        {exp.group?.name} &bull; {exp.paidBy?.name} &bull;{" "}
                        {formatShortDate(exp.expenseDate)}
                      </p>
                    </div>
                    <span className="font-bold text-[#101828] tabular-nums">
                      {formatCurrency(exp.amount, exp.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#101828]">
                Group Settlements ({data.settlements.length})
              </h2>
              <div className="divide-y divide-[#EAECF0] max-h-96 overflow-y-auto">
                {data.settlements.map((stl) => (
                  <div
                    key={stl._id}
                    className="py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#101828]">
                        {stl.paidBy?.name} &rarr; {stl.receivedBy?.name}
                      </p>
                      <p className="text-[#667085]">
                        {stl.group?.name} &bull; {formatShortDate(stl.paymentDate)}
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
            </div>
          </div>
        )}

        {activeTab === "alerts" && (
          <div className="space-y-3">
            {data.alerts.length === 0 ? (
              <EmptyState
                title="No anomaly alerts"
                description="All administered groups are clean."
              />
            ) : (
              data.alerts.map((a) => (
                <div
                  key={a._id}
                  className="rounded-2xl border border-[#E4E7EC] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-[#F59E0B]" />
                      <Badge tone={severityTone(a.severity)}>
                        {a.severity.replace("_", " ")}
                      </Badge>
                      <Badge tone={statusTone(a.reviewStatus)}>
                        {a.reviewStatus.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-sm font-bold text-[#101828]">
                      {a.expense?.title} ({a.group?.name})
                    </p>
                    <p className="text-xs text-[#667085]">{a.reason}</p>
                  </div>
                  <span className="text-sm font-bold text-[#101828] tabular-nums shrink-0">
                    {formatCurrency(
                      a.expense?.amount ?? 0,
                      a.group?.currency || "MAD"
                    )}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "audit" && (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#101828] flex items-center gap-2">
              <Activity className="h-4.5 w-4.5 text-[#2563EB]" />
              Immutable Audit Trail
            </h2>
            <div className="divide-y divide-[#EAECF0]">
              {data.auditLogs.map((log) => (
                <div
                  key={log._id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#101828]">{log.actorName}</span>{" "}
                    <Badge tone="neutral" className="mx-1">
                      {log.action}
                    </Badge>
                    {log.group?.name && (
                      <span className="text-[#667085]">in {log.group.name}</span>
                    )}
                  </div>
                  <span className="text-slate-400">
                    {formatRelativeTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Group Configuration Modal */}
        <Modal
          open={Boolean(configGroup)}
          onClose={() => setConfigGroup(null)}
          title={`Configure ${configGroup?.name || "Group"}`}
          subtitle="Manage default split rules, categories, and lifecycle status."
        >
          <form onSubmit={handleSaveGroupConfig} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Default Split Rule
                </label>
                <select
                  value={splitRule}
                  onChange={(e) =>
                    setSplitRule(
                      e.target.value as "equal" | "percentage" | "exact" | "custom"
                    )
                  }
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="equal">Equal</option>
                  <option value="percentage">Percentage</option>
                  <option value="exact">Exact Shares</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Status
                </label>
                <select
                  value={groupStatus}
                  onChange={(e) =>
                    setGroupStatus(e.target.value as "active" | "paused" | "archived")
                  }
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1">
                Expense Categories (comma-separated)
              </label>
              <textarea
                rows={3}
                value={categoriesInput}
                onChange={(e) => setCategoriesInput(e.target.value)}
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfigGroup(null)}
                className="rounded-xl border border-[#D0D5DD] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingConfig}
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
              >
                {savingConfig ? "Saving..." : "Save Configuration"}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </PageTransition>
  );
}
