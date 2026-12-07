"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  HandCoins,
  Plus,
  Search,
  XCircle,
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
  GroupItem,
  SettlementItem,
} from "@/lib/api";
import { formatCurrency, formatShortDate } from "@/lib/format";

export default function SettlementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [groupId, setGroupId] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("2026-12-06");
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [status, setStatus] = useState<"pending" | "completed">("pending");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    settlement: SettlementItem;
    nextStatus: "completed" | "cancelled";
  } | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const getGroupRole = useCallback(
    (group: GroupItem | undefined) =>
      user?.role === "admin"
        ? "admin"
        : group?.members.find((m) => m.user._id === user?.id)?.role,
    [user?.id, user?.role]
  );

  const loadData = useCallback(async () => {
    try {
      const [stlRes, grpRes] = await Promise.all([
        apiRequest<{ settlements: SettlementItem[] }>("/settlements"),
        apiRequest<{ groups: GroupItem[] }>("/groups?status=active"),
      ]);
      setSettlements(stlRes.settlements);
      setGroups(grpRes.groups);
      if (grpRes.groups.length > 0 && !groupId) {
        const g =
          grpRes.groups.find((group) => getGroupRole(group) !== "viewer") ||
          grpRes.groups[0];
        setGroupId(g._id);
        const role = getGroupRole(g);
        if (role === "viewer") {
          setPaidBy(user?.id || g.members[0]?.user._id || "");
          setReceivedBy(g.members.find((m) => m.user._id !== user?.id)?.user._id || user?.id || "");
        } else {
          setPaidBy(g.members[0]?.user._id || "");
          setReceivedBy(g.members[1]?.user._id || g.members[0]?.user._id || "");
        }
      }
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load settlements",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setLoading(false);
    }
  }, [getGroupRole, groupId, showToast, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const activeGroup = useMemo(
    () => groups.find((g) => g._id === groupId) || groups[0],
    [groups, groupId]
  );

  const activeGroupRole = getGroupRole(activeGroup);
  const canRecordSettlement = groups.some((group) => getGroupRole(group) !== "viewer");

  const canChangeSettlement = (settlement: SettlementItem) =>
    user?.role === "admin" ||
    settlement.paidBy?._id === user?.id ||
    settlement.receivedBy?._id === user?.id;

  const canCancelSettlement = (settlement: SettlementItem) =>
    getGroupRole(groups.find((group) => group._id === settlement.group?._id)) !== "viewer";

  const handleGroupChange = (nextId: string) => {
    setGroupId(nextId);
    const grp = groups.find((g) => g._id === nextId);
    if (grp) {
      const role = user?.role === "admin"
        ? "admin"
        : grp.members.find((m) => m.user._id === user?.id)?.role;
      if (role === "viewer") {
        setPaidBy(user?.id || "");
        setReceivedBy(grp.members.find((m) => m.user._id !== user?.id)?.user._id || user?.id || "");
      } else {
        setPaidBy(grp.members[0]?.user._id || "");
        setReceivedBy(grp.members[1]?.user._id || grp.members[0]?.user._id || "");
      }
    }
  };

  const handleCreateSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    if (paidBy === receivedBy) {
      showToast({
        type: "error",
        title: "Invalid participants",
        description: "Payer and receiver must be different members.",
      });
      return;
    }

    setSaving(true);
    try {
      await apiRequest("/settlements", {
        method: "POST",
        body: JSON.stringify({
          groupId: activeGroup._id,
          paidBy,
          receivedBy,
          amount: parseFloat(amount),
          currency: activeGroup.currency,
          paymentDate,
          paymentMethod,
          notes,
          status,
        }),
      });
      showToast({
        type: "success",
        title: "Settlement recorded",
        description:
          status === "completed"
            ? "Balances recalculated immediately."
            : "Waiting for confirmation.",
      });
      setModalOpen(false);
      setAmount("");
      setNotes("");
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to record settlement",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmWorkflow = async () => {
    if (!confirmAction) return;
    setUpdatingStatus(true);
    try {
      await apiRequest(`/settlements/${confirmAction.settlement._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: confirmAction.nextStatus }),
      });
      showToast({
        type: "success",
        title: `Settlement ${confirmAction.nextStatus}`,
      });
      setConfirmAction(null);
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Status update failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const filtered = settlements.filter((s) => {
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    if (groupFilter !== "all" && s.group?._id !== groupFilter) return false;
    if (dateFrom) {
      const ts = new Date(s.paymentDate).getTime();
      const fromTs = new Date(dateFrom).getTime();
      if (!Number.isNaN(fromTs) && ts < fromTs) return false;
    }
    if (dateTo) {
      const ts = new Date(s.paymentDate).getTime();
      const toDate = new Date(dateTo);
      toDate.setUTCHours(23, 59, 59, 999);
      if (!Number.isNaN(toDate.getTime()) && ts > toDate.getTime()) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.paidBy?.name.toLowerCase().includes(q) ||
        s.receivedBy?.name.toLowerCase().includes(q) ||
        (s.notes || "").toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) return <DashboardSkeleton />;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
              Settlements &amp; Repayments
            </h1>
            <p className="text-sm text-[#667085] mt-0.5">
              Propose, confirm, or cancel group repayments with full payment method
              tracking.
            </p>
          </div>
          {canRecordSettlement && (
            <button
              type="button"
              disabled={groups.length === 0}
              onClick={() => {
                setPaymentDate(new Date().toISOString().slice(0, 10));
                setModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Record Settlement
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#E4E7EC] bg-white p-1">
            {(["all", "pending", "completed", "cancelled"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  statusFilter === st
                    ? "bg-[#101828] text-white"
                    : "text-[#667085] hover:text-[#101828]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm"
          >
            <option value="all">All Groups</option>
            {groups.map((g) => (
              <option key={g._id} value={g._id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member, note, method..."
              className="w-full rounded-xl border border-[#D0D5DD] bg-white pl-10 pr-3.5 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#667085] shrink-0">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Settlement date from"
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#667085] shrink-0">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Settlement date to"
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No settlements found"
            description="Record a settlement payment between group members to clear balances."
            action={
              canRecordSettlement && (
                <button
                  type="button"
                  onClick={() => {
              setPaymentDate(new Date().toISOString().slice(0, 10));
              setModalOpen(true);
            }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
                >
                  <HandCoins className="h-4 w-4" />
                  Record Settlement
                </button>
              )
            }
          />
        ) : (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAECF0] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    <th className="py-3.5 px-5">Transfer</th>
                    <th className="py-3.5 px-4">Group</th>
                    <th className="py-3.5 px-4 hidden sm:table-cell">Method</th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Date</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-5 text-right">Workflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-sm">
                  {filtered.map((stl) => (
                    <tr key={stl._id} className="hover:bg-slate-50/70">
                      <td className="py-4 px-5">
                        <p className="font-semibold text-[#101828]">
                          {stl.paidBy?.name} &rarr; {stl.receivedBy?.name}
                        </p>
                        {stl.notes && (
                          <p className="text-xs text-[#667085] truncate max-w-xs">
                            {stl.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#101828]">
                        {stl.group?.name}
                      </td>
                      <td className="py-4 px-4 text-xs capitalize text-[#667085] hidden sm:table-cell">
                        {stl.paymentMethod.replace("_", " ")}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#667085] hidden md:table-cell">
                        {formatShortDate(stl.paymentDate)}
                      </td>
                      <td className="py-4 px-4">
                        <Badge tone={statusTone(stl.status)} className="capitalize">
                          {stl.status}
                        </Badge>
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-[#101828] tabular-nums">
                        {formatCurrency(stl.amount, stl.currency)}
                      </td>
                      <td className="py-4 px-5 text-right">
                        {stl.status === "pending" ? (
                          canChangeSettlement(stl) ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    settlement: stl,
                                    nextStatus: "completed",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Confirm
                              </button>
                              {canCancelSettlement(stl) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmAction({
                                      settlement: stl,
                                      nextStatus: "cancelled",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-[#EF4444] hover:bg-red-50"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Cancel
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-[#667085]">No action available</span>
                          )
                        ) : (
                          <span className="text-xs text-[#667085]">
                            {stl.confirmedBy
                              ? `By ${stl.confirmedBy.name.split(" ")[0]}`
                              : "Finalized"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Record Settlement Modal */}
        {canRecordSettlement && activeGroupRole !== "viewer" && (
          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Record Settlement"
            subtitle="Log a repayment between two members of a group."
          >
          <form onSubmit={handleCreateSettlement} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1">
                Group
              </label>
              <select
                value={groupId}
                onChange={(e) => handleGroupChange(e.target.value)}
                className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
              >
                {groups.filter((g) => getGroupRole(g) !== "viewer").map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.name} ({g.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Payer (Who Paid)
                </label>
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  {(activeGroup?.members || []).map((m) => (
                    <option key={m.user._id} value={m.user._id}>
                      {m.user.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Receiver (Who Received)
                </label>
                <select
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  {(activeGroup?.members || []).map((m) => (
                    <option key={m.user._id} value={m.user._id}>
                      {m.user.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Amount ({activeGroup?.currency || "MAD"})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="500.00"
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Method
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Initial Status
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "pending" | "completed")
                  }
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="pending">Pending Confirmation</option>
                  <option value="completed">Completed Immediately</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reference or memo..."
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#D0D5DD] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? "Recording..." : "Save Settlement"}
              </button>
            </div>
          </form>
          </Modal>
        )}

        {/* Confirm Status Dialog */}
        <ConfirmDialog
          open={Boolean(confirmAction)}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => void handleConfirmWorkflow()}
          loading={updatingStatus}
          variant={confirmAction?.nextStatus === "cancelled" ? "danger" : "primary"}
          title={
            confirmAction?.nextStatus === "completed"
              ? "Confirm Settlement Payment?"
              : "Cancel Settlement Proposal?"
          }
          description={
            confirmAction
              ? confirmAction.nextStatus === "completed"
                ? `Mark ${formatCurrency(
                    confirmAction.settlement.amount,
                    confirmAction.settlement.currency
                  )} from ${confirmAction.settlement.paidBy.name} to ${
                    confirmAction.settlement.receivedBy.name
                  } as completed and update group balances.`
                : "Cancelling removes this pending proposal without modifying group balances."
              : ""
          }
          confirmLabel={
            confirmAction?.nextStatus === "completed"
              ? "Confirm Payment"
              : "Cancel Settlement"
          }
        />
      </div>
    </PageTransition>
  );
}
