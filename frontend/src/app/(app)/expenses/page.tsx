"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Edit3,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { Badge, severityTone } from "@/components/ui/Badge";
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
  GroupItem,
  SplitSuggestion,
} from "@/lib/api";
import { formatCurrency, formatShortDate } from "@/lib/format";

type SplitMethod = "equal" | "percentage" | "exact" | "custom" | "excluded";

function ExpensesWorkspace() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterMethod, setFilterMethod] = useState("all");
  const [filterAlert, setFilterAlert] = useState<"all" | "flagged" | "normal">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Modal & Form state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [groupId, setGroupId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState<string>("");
  const [currency, setCurrency] = useState("MAD");
  const [category, setCategory] = useState("Groceries");
  const [paidBy, setPaidBy] = useState("");
  const [expenseDate, setExpenseDate] = useState("2026-12-06");
  const [notes, setNotes] = useState("");
  const [splitMethod, setSplitMethod] = useState<SplitMethod>("equal");
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [aiSuggestedFlag, setAiSuggestedFlag] = useState(false);

  // AI Split Assistant state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<SplitSuggestion | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [expRes, grpRes] = await Promise.all([
        apiRequest<{ expenses: ExpenseItem[] }>("/expenses"),
        apiRequest<{ groups: GroupItem[] }>("/groups?status=active"),
      ]);
      setExpenses(expRes.expenses);
      setGroups(grpRes.groups);
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load expenses",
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

  const selectedGroup = useMemo(
    () => groups.find((g) => g._id === groupId) || groups[0],
    [groups, groupId]
  );
  const isViewerInSelectedGroup =
    selectedGroup?.members.find((m) => m.user._id === user?.id)?.role === "viewer" &&
    user?.role !== "admin";

  const canCreateExpenseInGroup = useCallback(
    (targetGroupId: string) => {
      if (user?.role === "admin") return true;
      const targetGroup = groups.find((g) => g._id === targetGroupId);
      return targetGroup?.members.some((m) => m.user._id === user?.id) ?? false;
    },
    [groups, user?.id, user?.role]
  );

  const canManageExpenseInGroup = useCallback(
    (targetGroupId: string) => {
      if (user?.role === "admin") return true;
      const targetGroup = groups.find((g) => g._id === targetGroupId);
      const member = targetGroup?.members.find((m) => m.user._id === user?.id);
      return member?.role === "admin" || member?.role === "member";
    },
    [groups, user?.id, user?.role]
  );

  const initializeFormForGroup = useCallback(
    (grp: GroupItem | undefined) => {
      if (!grp) return;
      setGroupId(grp._id);
      setCurrency(grp.currency);
      setCategory(grp.categories[0] || "Groceries");
      setSplitMethod(grp.defaultSplitRule);
      const memberIds = grp.members.map((m) => m.user._id);
      setSelectedParticipants(memberIds);
      const defaultPayer =
        memberIds.find((id) => id === user?.id) || memberIds[0] || "";
      setPaidBy(defaultPayer);
      const eqPct = memberIds.length > 0 ? (100 / memberIds.length).toFixed(2) : "0";
      const map: Record<string, string> = {};
      memberIds.forEach((id) => {
        map[id] = grp.defaultSplitRule === "percentage" ? eqPct : "";
      });
      setCustomValues(map);
    },
    [user?.id]
  );

  const openNewModal = useCallback(
    (presetGroupId?: string) => {
      const targetGrp =
        groups.find((g) => g._id === presetGroupId) || groups[0];
      if (targetGrp && !canCreateExpenseInGroup(targetGrp._id)) {
        showToast({ type: "error", title: "No group access" });
        return;
      }
      setEditingExpense(null);
      setTitle("");
      setDescription("");
      setAmount("");
      setNotes("");
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setAiSuggestion(null);
      setAiSuggestedFlag(false);
      initializeFormForGroup(targetGrp);
      setModalOpen(true);
    },
    [groups, initializeFormForGroup, canCreateExpenseInGroup, showToast]
  );

  useEffect(() => {
    if (!loading && groups.length > 0 && searchParams.get("new") === "1") {
      const t = setTimeout(() => {
        openNewModal(searchParams.get("groupId") || undefined);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [loading, groups.length, searchParams, openNewModal]);

  const openEditModal = (exp: ExpenseItem) => {
    if (!canManageExpenseInGroup(exp.group._id)) {
      showToast({
        type: "error",
        title: "Limited group role",
        description: "Viewers can log expenses they paid, but cannot edit existing expenses.",
      });
      return;
    }
    setEditingExpense(exp);
    const grp = groups.find((g) => g._id === exp.group._id) || groups[0];
    setGroupId(exp.group._id);
    setTitle(exp.title);
    setDescription(exp.description || "");
    setAmount(String(exp.amount));
    setCurrency(exp.currency);
    setCategory(exp.category);
    setPaidBy(exp.paidBy._id);
    setExpenseDate(new Date(exp.expenseDate).toISOString().slice(0, 10));
    setNotes(exp.notes || "");
    setSplitMethod(exp.splitMethod);
    setAiSuggestion(null);
    setAiSuggestedFlag(exp.aiSuggested);

    const activeIds = exp.shares.map((s) => s.user._id);
    setSelectedParticipants(activeIds);

    const map: Record<string, string> = {};
    if (grp) {
      grp.members.forEach((m) => {
        const found = exp.shares.find((s) => s.user._id === m.user._id);
        if (exp.splitMethod === "percentage") {
          map[m.user._id] = found?.percentage ? String(found.percentage) : "0";
        } else {
          map[m.user._id] = found ? String(found.amount) : "0";
        }
      });
    }
    setCustomValues(map);
    setModalOpen(true);
  };

  const handleGroupSwitch = (nextId: string) => {
    const grp = groups.find((g) => g._id === nextId);
    setAiSuggestion(null);
    initializeFormForGroup(grp);
  };

  const toggleParticipant = (uid: string) => {
    setSelectedParticipants((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  // Live deterministic share breakdown preview
  const livePreview = useMemo(() => {
    const numAmount = parseFloat(amount) || 0;
    const members = selectedGroup?.members || [];
    const active = members.filter((m) =>
      selectedParticipants.includes(m.user._id)
    );

    if (numAmount <= 0 || active.length === 0) {
      return { valid: false, message: "Enter amount and select at least 1 participant.", rows: [] };
    }

    const totalCents = Math.round(numAmount * 100);

    if (splitMethod === "equal" || splitMethod === "excluded") {
      const base = Math.floor(totalCents / active.length);
      const rem = totalCents - base * active.length;
      const rows = active.map((m, idx) => {
        const cents = base + (idx < rem ? 1 : 0);
        return {
          userId: m.user._id,
          name: m.user.name,
          amount: cents / 100,
          percentage: Number(((cents / totalCents) * 100).toFixed(1)),
        };
      });
      return { valid: true, message: "Shares sum to 100% of expense.", rows };
    }

    if (splitMethod === "percentage") {
      const sumPct = active.reduce(
        (s, m) => s + (parseFloat(customValues[m.user._id] || "0") || 0),
        0
      );
      const rows = active.map((m) => {
        const pct = parseFloat(customValues[m.user._id] || "0") || 0;
        return {
          userId: m.user._id,
          name: m.user.name,
          amount: Number(((numAmount * pct) / 100).toFixed(2)),
          percentage: pct,
        };
      });
      const valid = Math.abs(sumPct - 100) <= 0.05;
      return {
        valid,
        message: valid
          ? "Percentages sum to 100%."
          : `Percentages sum to ${sumPct.toFixed(2)}% (must equal 100%).`,
        rows,
      };
    }

    // exact or custom
    const sumExact = active.reduce(
      (s, m) => s + (parseFloat(customValues[m.user._id] || "0") || 0),
      0
    );
    const rows = active.map((m) => {
      const amt = parseFloat(customValues[m.user._id] || "0") || 0;
      return {
        userId: m.user._id,
        name: m.user.name,
        amount: amt,
        percentage: numAmount > 0 ? Number(((amt / numAmount) * 100).toFixed(1)) : 0,
      };
    });
    const diff = numAmount - sumExact;
    const valid = Math.abs(diff) <= 0.02;
    return {
      valid,
      message: valid
        ? "Exact shares match total amount."
        : `Remaining unallocated: ${diff.toFixed(2)} ${currency}`,
      rows,
    };
  }, [amount, splitMethod, selectedParticipants, customValues, selectedGroup, currency]);

  const handleAnalyzeWithAI = async () => {
    if (!selectedGroup) return;
    if (!notes.trim()) {
      showToast({
        type: "warning",
        title: "Enter an expense note first",
        description: "Try: '450 MAD groceries for dinner with Karim. Sara was absent.'",
      });
      return;
    }

    setAiLoading(true);
    try {
      const res = await apiRequest<{ suggestion: SplitSuggestion }>(
        "/ai/suggest-split",
        {
          method: "POST",
          body: JSON.stringify({
            groupId: selectedGroup._id,
            note: notes.trim(),
            amount: parseFloat(amount) > 0 ? parseFloat(amount) : undefined,
            title: title.trim() || undefined,
          }),
        }
      );
      setAiSuggestion(res.suggestion);
      showToast({
        type: "info",
        title: "AI Split Suggestion ready",
        description: "Review the suggestion below and accept or edit manually.",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "AI assistant error",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleAcceptAiSuggestion = () => {
    if (!aiSuggestion) return;
    if (aiSuggestion.suggestedTitle && !title.trim()) {
      setTitle(aiSuggestion.suggestedTitle);
    }
    if (aiSuggestion.suggestedCategory) {
      setCategory(aiSuggestion.suggestedCategory);
    }
    if (aiSuggestion.suggestedAmount && (!amount || parseFloat(amount) <= 0)) {
      setAmount(String(aiSuggestion.suggestedAmount));
    }
    setSplitMethod(aiSuggestion.splitMethod);
    setSelectedParticipants(aiSuggestion.participantIds);

    if (aiSuggestion.suggestedShares && aiSuggestion.suggestedShares.length > 0) {
      const map: Record<string, string> = {};
      aiSuggestion.suggestedShares.forEach((s) => {
        map[s.userId] =
          aiSuggestion.splitMethod === "percentage"
            ? String(s.percentage)
            : String(s.amount);
      });
      setCustomValues(map);
    }
    setAiSuggestedFlag(true);
    showToast({
      type: "success",
      title: "AI suggestion applied",
      description: "Verify the breakdown below and click Save Expense.",
    });
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup) return;

    const numAmount = parseFloat(amount);
    if (!title.trim() || Number.isNaN(numAmount) || numAmount <= 0) {
      showToast({
        type: "error",
        title: "Invalid input",
        description: "Provide a valid title and positive amount.",
      });
      return;
    }

    if (!livePreview.valid) {
      showToast({
        type: "error",
        title: "Split shares mismatch",
        description: livePreview.message,
      });
      return;
    }

    const excludedMembers = selectedGroup.members
      .map((m) => m.user._id)
      .filter((id) => !selectedParticipants.includes(id));

    const sharesPayload = selectedParticipants.map((uid) => ({
      userId: uid,
      amount:
        splitMethod === "exact" || splitMethod === "custom"
          ? parseFloat(customValues[uid] || "0")
          : undefined,
      percentage:
        splitMethod === "percentage"
          ? parseFloat(customValues[uid] || "0")
          : undefined,
    }));

    setSaving(true);
    try {
      if (editingExpense) {
        const res = await apiRequest<{ expense: ExpenseItem; alert?: unknown }>(
          `/expenses/${editingExpense._id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              title: title.trim(),
              description: description.trim(),
              amount: numAmount,
              currency,
              category,
              paidBy,
              splitMethod,
              splitBetween: selectedParticipants,
              excludedMembers,
              shares: sharesPayload,
              expenseDate,
              notes: notes.trim(),
            }),
          }
        );
        showToast({
          type: res.alert ? "warning" : "success",
          title: res.alert ? "Expense updated (AI Alert raised)" : "Expense updated",
          description: res.alert
            ? "Unusual expense pattern detected — check AI Alerts."
            : undefined,
        });
      } else {
        const res = await apiRequest<{ expense: ExpenseItem; alert: unknown }>(
          "/expenses",
          {
            method: "POST",
            body: JSON.stringify({
              groupId: selectedGroup._id,
              title: title.trim(),
              description: description.trim(),
              amount: numAmount,
              currency,
              category,
              paidBy,
              splitMethod,
              splitBetween: selectedParticipants,
              excludedMembers,
              shares: sharesPayload,
              expenseDate,
              notes: notes.trim(),
              aiSuggested: aiSuggestedFlag,
            }),
          }
        );
        showToast({
          type: res.alert ? "warning" : "success",
          title: res.alert
            ? "Expense saved (AI Alert raised)"
            : "Expense recorded successfully",
          description: res.alert
            ? "Unusual expense pattern detected — check AI Alerts."
            : "Group balances updated deterministically.",
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to save expense",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/expenses/${deleteTarget._id}`, { method: "DELETE" });
      showToast({ type: "success", title: "Expense deleted" });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Delete failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    }
  };

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((e) => set.add(e.category));
    return Array.from(set).sort();
  }, [expenses]);

  const filtered = expenses.filter((e) => {
    if (filterGroup !== "all" && e.group?._id !== filterGroup) return false;
    if (filterCategory !== "all" && e.category !== filterCategory) return false;
    if (filterMethod !== "all" && e.splitMethod !== filterMethod) return false;
    if (filterAlert === "flagged" && !e.alert) return false;
    if (filterAlert === "normal" && e.alert) return false;
    if (dateFrom) {
      const expTs = new Date(e.expenseDate).getTime();
      const fromTs = new Date(dateFrom).getTime();
      if (!Number.isNaN(fromTs) && expTs < fromTs) return false;
    }
    if (dateTo) {
      const expTs = new Date(e.expenseDate).getTime();
      const toDate = new Date(dateTo);
      toDate.setUTCHours(23, 59, 59, 999);
      if (!Number.isNaN(toDate.getTime()) && expTs > toDate.getTime()) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        e.title.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q) ||
        e.paidBy?.name.toLowerCase().includes(q)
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
              Expenses &amp; AI Split Assistant
            </h1>
            <p className="text-sm text-[#667085] mt-0.5">
              Log shared expenses with deterministic splits or parse natural-language
              notes with AI.
            </p>
          </div>
          {groups.some((group) => canCreateExpenseInGroup(group._id)) && (
            <button
              type="button"
              disabled={groups.length === 0}
              onClick={() => openNewModal()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          )}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, notes, payer..."
              className="w-full rounded-xl border border-[#D0D5DD] bg-white pl-10 pr-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <select
            value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Groups</option>
            {groups.map((g) => (
              <option key={g._id} value={g._id}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterMethod}
            onChange={(e) => setFilterMethod(e.target.value)}
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Split Methods</option>
            <option value="equal">Equal</option>
            <option value="percentage">Percentage</option>
            <option value="exact">Exact</option>
            <option value="custom">Custom</option>
            <option value="excluded">Excluded Members</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={filterAlert}
            onChange={(e) =>
              setFilterAlert(e.target.value as "all" | "flagged" | "normal")
            }
            className="rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Alert Statuses</option>
            <option value="flagged">Flagged by AI Alert</option>
            <option value="normal">No Alert Flag</option>
          </select>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#667085] shrink-0">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter from date"
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#667085] shrink-0">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter to date"
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {/* Expenses List */}
        {filtered.length === 0 ? (
          <EmptyState
            title="No expenses match your filters"
            description="Add a shared expense or clear your current search filters."
            action={
              groups.some((group) => canCreateExpenseInGroup(group._id)) && (
                <button
                  type="button"
                  onClick={() => openNewModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Add First Expense
                </button>
              )
            }
          />
        ) : (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white shadow-xs overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAECF0] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    <th className="py-3.5 px-5">Expense</th>
                    <th className="py-3.5 px-4">Group</th>
                    <th className="py-3.5 px-4">Payer</th>
                    <th className="py-3.5 px-4">Split &amp; Shares</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-sm">
                  {filtered.map((exp) => (
                    <tr key={exp._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-start gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB] mt-0.5">
                            <Receipt className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-[#101828]">{exp.title}</p>
                              {exp.aiSuggested && (
                                <Badge tone="violet">
                                  <Sparkles className="h-3 w-3" />
                                  AI
                                </Badge>
                              )}
                              {exp.alert && (
                                <Badge tone={severityTone(exp.alert.severity)}>
                                  <ShieldAlert className="h-3 w-3" />
                                  {exp.alert.severity.replace("_", " ")}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-[#667085]">{exp.category}</p>
                            {exp.notes && (
                              <p className="mt-0.5 text-[11px] italic text-slate-500 max-w-xs truncate">
                                &ldquo;{exp.notes}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs font-medium text-[#101828]">
                        {exp.group?.name}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#667085]">
                        {exp.paidBy?.name}
                      </td>
                      <td className="py-4 px-4">
                        <Badge tone="neutral" className="capitalize">
                          {exp.splitMethod} &bull; {exp.shares.length}p
                        </Badge>
                        {exp.excludedMembers?.length > 0 && (
                          <p className="mt-1 text-[11px] text-amber-700">
                            Excluded: {exp.excludedMembers.map((m) => m.name.split(" ")[0]).join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#667085]">
                        {formatShortDate(exp.expenseDate)}
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-[#101828] tabular-nums">
                        {formatCurrency(exp.amount, exp.currency)}
                      </td>
                      <td className="py-4 px-5 text-right">
                        {canManageExpenseInGroup(exp.group._id) && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(exp)}
                              title="Edit expense"
                              className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 hover:text-[#101828]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(exp)}
                              title="Delete expense"
                              className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#EF4444]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#EAECF0]">
              {filtered.map((exp) => (
                <div key={exp._id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#101828]">{exp.title}</p>
                      <p className="text-xs text-[#667085]">
                        {exp.group?.name} &bull; {exp.category}
                      </p>
                    </div>
                    <p className="text-sm font-bold text-[#101828] tabular-nums">
                      {formatCurrency(exp.amount, exp.currency)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#667085]">
                    <span>
                      Paid by {exp.paidBy?.name} &bull; {formatShortDate(exp.expenseDate)}
                    </span>
                    {canManageExpenseInGroup(exp.group._id) && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          className="font-semibold text-[#2563EB]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exp)}
                          className="font-semibold text-[#EF4444]"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Add / Edit Expense Modal with Integrated AI Split Assistant */}
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingExpense ? "Edit Shared Expense" : "Record Shared Expense"}
          subtitle="Use the AI Split Assistant for natural-language notes or configure shares manually."
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleSaveExpense} className="space-y-5">
            {/* Group + Amount + Currency */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Group
                </label>
                <select
                  value={groupId}
                  disabled={Boolean(editingExpense)}
                  onChange={(e) => handleGroupSwitch(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
                >
                  {groups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Amount
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="450.00"
                  className="w-full rounded-xl border border-[#D0D5DD] px-3 py-2.5 text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-[#D0D5DD] px-3 py-2.5 text-sm uppercase focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            {/* Natural Language Note + AI Split Assistant */}
            <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/80 via-white to-cyan-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7C3AED]">
                  <Sparkles className="h-4 w-4" />
                  AI Split Assistant (Natural-Language Note)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setNotes("450 MAD groceries for dinner with Karim. Sara was absent.")
                  }
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  Try example note
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder='e.g. "450 MAD groceries for dinner with Karim. Sara was absent."'
                  className="flex-1 rounded-xl border border-violet-200 bg-white px-3.5 py-2 text-sm focus:border-[#7C3AED] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleAnalyzeWithAI()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 transition-colors disabled:opacity-60 shrink-0"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {aiLoading ? "Analyzing..." : "Suggest Split"}
                </button>
              </div>

              {aiSuggestion && (
                <div className="rounded-xl border border-violet-200 bg-white p-3.5 space-y-2.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="violet">AI Suggestion</Badge>
                      <Badge tone="cyan">
                        {Math.round(aiSuggestion.confidence * 100)}% confidence
                      </Badge>
                    </div>
                    <span className="text-[11px] text-[#667085] capitalize">
                      Method: {aiSuggestion.splitMethod} &bull; {aiSuggestion.suggestedCategory}
                    </span>
                  </div>
                  <p className="text-xs text-[#101828] leading-relaxed">
                    {aiSuggestion.explanation}
                  </p>
                  {aiSuggestion.suggestedShares && (
                    <div className="flex flex-wrap gap-2">
                      {aiSuggestion.suggestedShares.map((s) => (
                        <span
                          key={s.userId}
                          className="rounded-lg bg-[#F7F9FC] border border-[#EAECF0] px-2.5 py-1 text-xs font-medium text-[#101828] tabular-nums"
                        >
                          {s.name.split(" ")[0]}: {formatCurrency(s.amount, currency)}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleAcceptAiSuggestion}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept Suggestion
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiSuggestion(null)}
                      className="rounded-lg border border-[#D0D5DD] px-3 py-1.5 text-xs font-semibold text-[#667085] hover:text-[#101828]"
                    >
                      Edit Manually
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Title, Category, Payer, Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Marjane Dinner Groceries"
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  {(selectedGroup?.categories || ["Groceries", "Utilities", "Dining", "Other"]).map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Paid By
                </label>
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  disabled={isViewerInSelectedGroup}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  {(selectedGroup?.members || [])
                    .filter((m) => !isViewerInSelectedGroup || m.user._id === user?.id)
                    .map((m) => (
                    <option key={m.user._id} value={m.user._id}>
                      {m.user.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Expense Date
                </label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101828] mb-1">
                Description (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Additional context or receipt reference"
                className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2 text-sm"
              />
            </div>

            {/* Split Method & Participants */}
            <div className="space-y-3 rounded-2xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                  Split Configuration
                </label>
                <select
                  value={splitMethod}
                  onChange={(e) => setSplitMethod(e.target.value as SplitMethod)}
                  className="rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="equal">Equal Split</option>
                  <option value="percentage">Percentage Split</option>
                  <option value="exact">Exact Shares</option>
                  <option value="custom">Custom Split</option>
                  <option value="excluded">Excluded Members</option>
                </select>
              </div>

              <div className="space-y-2">
                {(selectedGroup?.members || []).map((m) => {
                  const uid = m.user._id;
                  const checked = selectedParticipants.includes(uid);
                  const previewRow = livePreview.rows.find((r) => r.userId === uid);
                  return (
                    <div
                      key={uid}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 bg-white ${
                        checked ? "border-[#E4E7EC]" : "border-dashed border-slate-200 opacity-60"
                      }`}
                    >
                      <label className="flex items-center gap-2.5 text-sm font-medium text-[#101828] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(uid)}
                          className="h-4 w-4 rounded border-[#D0D5DD] text-[#2563EB]"
                        />
                        <span>{m.user.name}</span>
                      </label>

                      {checked &&
                        (splitMethod === "percentage" ||
                          splitMethod === "exact" ||
                          splitMethod === "custom") && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={customValues[uid] ?? ""}
                              onChange={(e) =>
                                setCustomValues((prev) => ({
                                  ...prev,
                                  [uid]: e.target.value,
                                }))
                              }
                              placeholder="0.00"
                              className="w-24 rounded-lg border border-[#D0D5DD] px-2.5 py-1 text-right text-xs tabular-nums"
                            />
                            <span className="text-xs text-[#667085] w-8">
                              {splitMethod === "percentage" ? "%" : currency}
                            </span>
                          </div>
                        )}

                      <span className="text-xs font-bold text-[#101828] tabular-nums min-w-24 text-right">
                        {checked && previewRow
                          ? formatCurrency(previewRow.amount, currency)
                          : "Excluded"}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                className={`text-xs font-medium px-3 py-2 rounded-lg ${
                  livePreview.valid
                    ? "bg-emerald-50 text-[#10B981]"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {livePreview.message}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#D0D5DD] px-4 py-2.5 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !livePreview.valid}
                className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingExpense
                  ? "Update Expense"
                  : "Save Expense"}
              </button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDeleteExpense()}
          title={`Delete "${deleteTarget?.title}"?`}
          description="Group balances will be recalculated deterministically after deleting this expense."
          confirmLabel="Delete Expense"
        />
      </div>
    </PageTransition>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ExpensesWorkspace />
    </Suspense>
  );
}
