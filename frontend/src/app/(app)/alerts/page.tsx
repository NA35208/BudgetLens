"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Info,
  MessageSquarePlus,
  ShieldAlert,
} from "lucide-react";
import { Badge, severityTone, statusTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { PageTransition } from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { AlertItem, ApiClientError, apiRequest, GroupItem } from "@/lib/api";
import { formatCurrency, formatShortDate } from "@/lib/format";

const SEVERITY_LABEL: Record<string, string> = {
  info: "Info",
  watch: "Watch",
  review_needed: "Review Needed",
};

export default function AlertsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");

  const [reviewModal, setReviewModal] = useState<{
    alert: AlertItem;
    nextStatus: "confirmed_legit" | "follow_up";
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [alertRes, groupRes] = await Promise.all([
        apiRequest<{ alerts: AlertItem[] }>("/alerts"),
        apiRequest<{ groups: GroupItem[] }>("/groups"),
      ]);
      setAlerts(alertRes.alerts);
      setGroups(groupRes.groups);
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load alerts",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setSubmitting(true);
    try {
      await apiRequest(`/alerts/${reviewModal.alert._id}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          reviewStatus: reviewModal.nextStatus,
          reviewNotes: reviewNotes.trim(),
        }),
      });
      showToast({
        type: "success",
        title:
          reviewModal.nextStatus === "confirmed_legit"
            ? "Marked as legitimate"
            : "Flagged for follow-up",
      });
      setReviewModal(null);
      setReviewNotes("");
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Review update failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = alerts.filter((a) => {
    if (severityFilter !== "all" && a.severity !== severityFilter) return false;
    if (statusFilter !== "all" && a.reviewStatus !== statusFilter) return false;
    if (groupFilter !== "all" && a.group?._id !== groupFilter) return false;
    return true;
  });

  const reviewNeededCount = alerts.filter(
    (a) => a.severity === "review_needed" && a.reviewStatus === "open"
  ).length;
  const watchCount = alerts.filter(
    (a) => a.severity === "watch" && a.reviewStatus === "open"
  ).length;
  const infoCount = alerts.filter((a) => a.severity === "info").length;
  const canReviewAlert = (alert: AlertItem) => {
    if (user?.role === "admin") return true;
    const group = groups.find((g) => g._id === alert.group?._id);
    const role = group?.members.find((m) => m.user._id === user?.id)?.role;
    return role === "admin" || role === "member";
  };

  if (loading) return <DashboardSkeleton />;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
            AI Unusual Expense Detection
          </h1>
          <p className="text-sm text-[#667085] mt-0.5">
            Automated monitoring for unusually high charges, potential duplicates,
            category spikes, and split inconsistencies.
          </p>
        </div>

        {/* Severity Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-red-200/80 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Review Needed (Open)
              </p>
              <ShieldAlert className="h-5 w-5 text-[#EF4444]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#EF4444] tabular-nums">
              {reviewNeededCount}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200/80 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Watch List (Open)
              </p>
              <AlertTriangle className="h-5 w-5 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#F59E0B] tabular-nums">
              {watchCount}
            </p>
          </div>
          <div className="rounded-2xl border border-cyan-200/80 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Informational Notices
              </p>
              <Info className="h-5 w-5 text-[#06B6D4]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#06B6D4] tabular-nums">
              {infoCount}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
          >
            <option value="all">All Severities</option>
            <option value="review_needed">Review Needed</option>
            <option value="watch">Watch</option>
            <option value="info">Info</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
          >
            <option value="all">All Review Statuses</option>
            <option value="open">Open</option>
            <option value="confirmed_legit">Confirmed Legitimate</option>
            <option value="follow_up">Follow-up Needed</option>
          </select>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
          >
            <option value="all">All Groups</option>
            {groups.map((g) => (
              <option key={g._id} value={g._id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No alerts matching your filters"
            description="All shared expenses align with expected group patterns."
          />
        ) : (
          <div className="space-y-4">
            {filtered.map((alert) => (
              <div
                key={alert._id}
                className="rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={severityTone(alert.severity)}>
                        {SEVERITY_LABEL[alert.severity] || alert.severity}
                      </Badge>
                      <Badge tone={statusTone(alert.reviewStatus)} className="capitalize">
                        {alert.reviewStatus.replace("_", " ")}
                      </Badge>
                      <Badge tone="neutral" className="capitalize">
                        {alert.category.replace("_", " ")}
                      </Badge>
                      <span className="text-xs text-[#667085]">
                        {Math.round(alert.confidence * 100)}% confidence
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[#101828]">
                      {alert.expense?.title || "Flagged Expense"} &mdash;{" "}
                      <span className="text-[#2563EB] tabular-nums">
                        {formatCurrency(
                          alert.expense?.amount ?? 0,
                          alert.expense?.currency || alert.group?.currency || "MAD"
                        )}
                      </span>
                    </h3>
                    <p className="text-xs text-[#667085]">
                      Group: <span className="font-semibold text-[#101828]">{alert.group?.name}</span>{" "}
                      &bull; Paid by {alert.expense?.paidBy?.name || "Member"} &bull;{" "}
                      {formatShortDate(alert.expense?.expenseDate || alert.createdAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canReviewAlert(alert) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewNotes(alert.reviewNotes || "");
                            setReviewModal({ alert, nextStatus: "confirmed_legit" });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm Legitimate
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewNotes(alert.reviewNotes || "");
                            setReviewModal({ alert, nextStatus: "follow_up" });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Mark Follow-Up
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-[#F7F9FC] border border-[#EAECF0] p-3.5 text-sm text-[#101828]">
                  <span className="font-semibold text-[#7C3AED]">AI Reason: </span>
                  {alert.reason}
                </div>

                {alert.reviewNotes && (
                  <div className="flex items-start gap-2 text-xs text-[#667085] pt-1">
                    <MessageSquarePlus className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <p>
                      <span className="font-semibold text-[#101828]">
                        Reviewer note
                        {alert.reviewedBy ? ` (${alert.reviewedBy.name})` : ""}:
                      </span>{" "}
                      {alert.reviewNotes}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Review Modal */}
        <Modal
          open={Boolean(reviewModal)}
          onClose={() => setReviewModal(null)}
          title={
            reviewModal?.nextStatus === "confirmed_legit"
              ? "Confirm Legitimate Expense"
              : "Mark Alert for Follow-Up"
          }
          subtitle={reviewModal?.alert.expense?.title}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1">
                Review Notes (optional)
              </label>
              <textarea
                rows={3}
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Add context for group members (e.g., 'Receipt verified with landlord')..."
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="rounded-xl border border-[#D0D5DD] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? "Saving..." : "Save Review"}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </PageTransition>
  );
}
