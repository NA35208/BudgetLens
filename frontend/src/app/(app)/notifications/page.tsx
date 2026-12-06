"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageTransition } from "@/components/ui/MotionPrimitives";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/context/ToastContext";
import { ApiClientError, apiRequest, NotificationItem } from "@/lib/api";
import { formatRelativeTime } from "@/lib/format";

export default function NotificationsPage() {
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>(`/notifications?filter=${filter}`);
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      showToast({
        type: "error",
        title: "Failed to load notifications",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setLoading(false);
    }
  }, [filter, showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => clearTimeout(t);
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: "PATCH" });
      await loadNotifications();
    } catch {
      showToast({ type: "error", title: "Could not mark notification read" });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest("/notifications/read-all", { method: "PATCH" });
      showToast({ type: "success", title: "All notifications marked as read" });
      await loadNotifications();
    } catch {
      showToast({ type: "error", title: "Failed to update notifications" });
    }
  };

  if (loading) return <DashboardSkeleton />;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
              Notification Center
            </h1>
            <p className="text-sm text-[#667085] mt-0.5">
              Stay updated on new expenses, settlement proposals, AI alerts, and
              monthly digests.
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D0D5DD] bg-white px-4 py-2 text-sm font-semibold text-[#101828] hover:bg-slate-50"
            >
              <CheckCheck className="h-4 w-4 text-[#10B981]" />
              Mark All Read ({unreadCount})
            </button>
          )}
        </div>

        <div className="inline-flex rounded-xl border border-[#E4E7EC] bg-white p-1">
          {(["all", "unread"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
                filter === tab
                  ? "bg-[#101828] text-white"
                  : "text-[#667085] hover:text-[#101828]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {notifications.length === 0 ? (
          <EmptyState
            title="You're all caught up"
            description="New expense events, settlement confirmations, and AI alerts will appear here."
          />
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n._id}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  n.isRead
                    ? "border-[#E4E7EC] bg-white"
                    : "border-blue-200 bg-blue-50/40"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      n.isRead
                        ? "bg-slate-100 text-[#667085]"
                        : "bg-[#2563EB] text-white"
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#101828]">{n.title}</h3>
                      {!n.isRead && <Badge tone="blue">Unread</Badge>}
                      {n.group?.name && <Badge tone="neutral">{n.group.name}</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-[#667085]">{n.message}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.link && (
                    <Link
                      href={n.link}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#101828] hover:bg-slate-50"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(n._id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#101828] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageTransition>
  );
}
