"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Archive,
  ArrowRight,
  Edit3,
  Home,
  Plane,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { FadeInCard, PageTransition } from "@/components/ui/MotionPrimitives";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/context/ToastContext";
import { ApiClientError, apiRequest, GroupItem } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

const groupFormSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters"),
  description: z.string().trim().max(500).optional(),
  type: z.enum(["household", "family", "travel", "other"]),
  defaultSplitRule: z.enum(["equal", "percentage", "exact", "custom"]),
  currency: z.string().trim().min(3).max(5),
  memberEmailsRaw: z.string().optional(),
});

type GroupFormValues = z.infer<typeof groupFormSchema>;

const TYPE_ICONS = {
  household: Home,
  family: Users,
  travel: Plane,
  other: Sparkles,
};

export default function GroupsPage() {
  const { showToast } = useToast();
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused" | "archived">("active");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GroupItem | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    group: GroupItem;
    mode: "archive" | "hard";
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: {
      name: "",
      description: "",
      type: "household",
      defaultSplitRule: "equal",
      currency: "MAD",
      memberEmailsRaw: "",
    },
  });

  const loadGroups = useCallback(async () => {
    try {
      const res = await apiRequest<{ groups: GroupItem[] }>(
        `/groups?status=${statusFilter}`
      );
      setGroups(res.groups);
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load groups",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadGroups();
    }, 0);
    return () => clearTimeout(t);
  }, [loadGroups]);

  const openCreateModal = () => {
    setEditingGroup(null);
    reset({
      name: "",
      description: "",
      type: "household",
      defaultSplitRule: "equal",
      currency: "MAD",
      memberEmailsRaw: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (group: GroupItem) => {
    setEditingGroup(group);
    reset({
      name: group.name,
      description: group.description,
      type: group.type,
      defaultSplitRule: group.defaultSplitRule,
      currency: group.currency,
      memberEmailsRaw: "",
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: GroupFormValues) => {
    try {
      if (editingGroup) {
        await apiRequest(`/groups/${editingGroup._id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: values.name,
            description: values.description || "",
            type: values.type,
            defaultSplitRule: values.defaultSplitRule,
            currency: values.currency.toUpperCase(),
          }),
        });
        showToast({ type: "success", title: "Group updated" });
      } else {
        const memberEmails = (values.memberEmailsRaw || "")
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);

        await apiRequest("/groups", {
          method: "POST",
          body: JSON.stringify({
            name: values.name,
            description: values.description || "",
            type: values.type,
            defaultSplitRule: values.defaultSplitRule,
            currency: values.currency.toUpperCase(),
            memberEmails,
          }),
        });
        showToast({ type: "success", title: "Group created successfully" });
      }
      setModalOpen(false);
      await loadGroups();
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to save group",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    }
  };

  const handleConfirmDeleteOrArchive = async () => {
    if (!confirmTarget) return;
    setActionLoading(true);
    try {
      await apiRequest(
        `/groups/${confirmTarget.group._id}?mode=${confirmTarget.mode}`,
        { method: "DELETE" }
      );
      showToast({
        type: "success",
        title:
          confirmTarget.mode === "hard" ? "Group deleted" : "Group archived",
      });
      setConfirmTarget(null);
      await loadGroups();
    } catch (err) {
      showToast({
        type: "error",
        title: "Action failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const filtered = groups.filter((g) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      g.name.toLowerCase().includes(q) ||
      g.description.toLowerCase().includes(q) ||
      g.type.toLowerCase().includes(q)
    );
  });

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
              Shared Groups
            </h1>
            <p className="text-sm text-[#667085] mt-0.5">
              Create households, family budgets, or travel groups with custom currencies
              and default split rules.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Create Group
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search groups by name, type, or description..."
              className="w-full rounded-xl border border-[#D0D5DD] bg-white pl-10 pr-4 py-2.5 text-sm text-[#101828] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-xl border border-[#E4E7EC] bg-white p-1">
            {(["active", "paused", "archived", "all"] as const).map((st) => (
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
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-4"
              >
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching groups found"
            description="Create a shared expense group or adjust your status filter."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Create Group
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filtered.map((group, idx) => {
              const Icon = TYPE_ICONS[group.type] || Users;
              const myBal = group.myNetBalance ?? 0;
              return (
                <FadeInCard
                  key={group._id}
                  delay={idx * 0.04}
                  className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/groups/${group._id}`}
                            className="text-base font-bold text-[#101828] hover:text-[#2563EB] transition-colors truncate block"
                          >
                            {group.name}
                          </Link>
                          <p className="text-xs text-[#667085] capitalize">
                            {group.type} &bull; {group.currency} &bull;{" "}
                            {group.defaultSplitRule} split
                          </p>
                        </div>
                      </div>
                      <Badge tone={statusTone(group.status)}>{group.status}</Badge>
                    </div>

                    <p className="mt-3 text-xs text-[#667085] line-clamp-2 min-h-8">
                      {group.description || "No description provided."}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#F7F9FC] p-3.5 border border-[#EAECF0]">
                      <div>
                        <p className="text-[11px] text-[#667085]">Total Spending</p>
                        <p className="text-sm font-bold text-[#101828] tabular-nums mt-0.5">
                          {formatCurrency(group.totalSpending ?? 0, group.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#667085]">Your Balance</p>
                        <p
                          className={`text-sm font-bold tabular-nums mt-0.5 ${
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
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#EAECF0] flex items-center justify-between gap-2">
                    <span className="text-xs text-[#667085]">
                      {group.members.length} member{group.members.length !== 1 ? "s" : ""}{" "}
                      &bull; {group.expenseCount ?? 0} expenses
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(group)}
                        title="Edit group"
                        className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 hover:text-[#101828]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {group.status === "active" && (
                        <button
                          type="button"
                          onClick={() => setConfirmTarget({ group, mode: "archive" })}
                          title="Archive group"
                          className="rounded-lg p-1.5 text-[#667085] hover:bg-amber-50 hover:text-[#F59E0B]"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmTarget({ group, mode: "hard" })}
                        title="Delete group"
                        className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <Link
                        href={`/groups/${group._id}`}
                        className="ml-1 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-[#101828] hover:bg-[#2563EB] hover:text-white transition-colors"
                      >
                        Open
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </FadeInCard>
              );
            })}
          </div>
        )}

        {/* Create / Edit Group Modal */}
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingGroup ? "Edit Group Settings" : "Create Shared Group"}
          subtitle="Configure group currency, type, and default split behavior."
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1">
                Group Name
              </label>
              <input
                type="text"
                placeholder="e.g., Casa Oasis Apartment"
                {...register("name")}
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                placeholder="Shared rent, utilities, and groceries..."
                {...register("description")}
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-[#101828] mb-1">
                  Group Type
                </label>
                <select
                  {...register("type")}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="household">Household</option>
                  <option value="family">Family</option>
                  <option value="travel">Travel</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#101828] mb-1">
                  Default Split Rule
                </label>
                <select
                  {...register("defaultSplitRule")}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="equal">Equal</option>
                  <option value="percentage">Percentage</option>
                  <option value="exact">Exact Shares</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#101828] mb-1">
                  Currency
                </label>
                <select
                  {...register("currency")}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="MAD">MAD</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>
            </div>

            {!editingGroup && (
              <div>
                <label className="block text-sm font-medium text-[#101828] mb-1">
                  Invite Existing Members by Email (comma-separated, optional)
                </label>
                <input
                  type="text"
                  placeholder="karim@budgetlens.app, sara@budgetlens.app"
                  {...register("memberEmailsRaw")}
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#D0D5DD] px-4 py-2.5 text-sm font-medium text-[#101828]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {isSubmitting
                  ? "Saving..."
                  : editingGroup
                  ? "Save Changes"
                  : "Create Group"}
              </button>
            </div>
          </form>
        </Modal>

        {/* Confirm Archive / Delete */}
        <ConfirmDialog
          open={Boolean(confirmTarget)}
          onClose={() => setConfirmTarget(null)}
          onConfirm={() => void handleConfirmDeleteOrArchive()}
          loading={actionLoading}
          title={
            confirmTarget?.mode === "hard"
              ? `Delete "${confirmTarget.group.name}"?`
              : `Archive "${confirmTarget?.group.name}"?`
          }
          description={
            confirmTarget?.mode === "hard"
              ? "This will permanently delete the group along with all its expenses and settlements. This action cannot be undone."
              : "Archiving hides this group from active workflows while preserving all expense and balance history."
          }
          confirmLabel={confirmTarget?.mode === "hard" ? "Delete Permanently" : "Archive Group"}
          variant={confirmTarget?.mode === "hard" ? "danger" : "primary"}
        />
      </div>
    </PageTransition>
  );
}
