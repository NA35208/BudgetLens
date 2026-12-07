"use client";

import React, { useState } from "react";
import { Bell, CheckCircle2, Globe, Save, User } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { PageTransition } from "@/components/ui/MotionPrimitives";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { ApiClientError, apiRequest, UserProfile } from "@/lib/api";

function SettingsForm({
  user,
  refreshUser,
}: {
  user: UserProfile;
  refreshUser: () => Promise<void>;
}) {
  const { showToast } = useToast();

  const [name, setName] = useState(user.name || "");
  const [currency, setCurrency] = useState(user.preferences?.currency || "MAD");
  const [language, setLanguage] = useState(user.preferences?.language || "en");
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    user.preferences?.notificationsEnabled ?? true
  );
  const [monthlyDigestEnabled, setMonthlyDigestEnabled] = useState(
    user.preferences?.monthlyDigestEnabled ?? true
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length < 2) {
      showToast({
        type: "error",
        title: "Invalid name",
        description: "Full name must contain at least 2 characters.",
      });
      return;
    }
    setSaving(true);
    try {
      await apiRequest<{ user: UserProfile }>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          preferences: {
            currency,
            language,
            notificationsEnabled,
            monthlyDigestEnabled,
          },
        }),
      });
      await refreshUser();
      showToast({
        type: "success",
        title: "Profile & preferences updated",
        description: "Your workspace settings have been saved.",
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Update failed",
        description: err instanceof ApiClientError ? err.message : "Try again",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
            Profile &amp; Preferences
          </h1>
          <p className="text-sm text-[#667085] mt-0.5">
            Manage your display profile, default currency, language, and notification
            preferences.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                  <User className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#101828]">
                    Account Identity
                  </h2>
                  <p className="text-xs text-[#667085]">{user.email}</p>
                </div>
              </div>
              <Badge tone={user.role === "admin" ? "violet" : "neutral"} className="capitalize">
                {user.role}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full rounded-xl border border-[#EAECF0] bg-slate-50 px-3.5 py-2.5 text-sm text-[#667085]"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex items-center gap-2.5 border-b border-[#EAECF0] pb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-[#06B6D4]">
                <Globe className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#101828]">
                  Display &amp; Regional Settings
                </h2>
                <p className="text-xs text-[#667085]">
                  Customize default display currency and language preference
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Preferred Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="MAD">MAD (Moroccan Dirham)</option>
                  <option value="EUR">EUR (Euro)</option>
                  <option value="USD">USD (US Dollar)</option>
                  <option value="GBP">GBP (British Pound)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#101828] mb-1">
                  Preferred Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="en">English (en)</option>
                  <option value="fr">Français (fr)</option>
                  <option value="ar">العربية (ar)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2.5 border-b border-[#EAECF0] pb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-[#7C3AED]">
                <Bell className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#101828]">
                  Notification Preferences
                </h2>
                <p className="text-xs text-[#667085]">
                  Control in-app alerts and monthly digest delivery
                </p>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#EAECF0] p-4 cursor-pointer hover:bg-slate-50/70">
              <div>
                <p className="text-sm font-semibold text-[#101828]">
                  Group Activity &amp; Alert Notifications
                </p>
                <p className="text-xs text-[#667085]">
                  Receive notifications for new expenses, settlement updates, and
                  unusual-charge alerts.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="h-4.5 w-4.5 rounded border-[#D0D5DD] text-[#2563EB]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#EAECF0] p-4 cursor-pointer hover:bg-slate-50/70">
              <div>
                <p className="text-sm font-semibold text-[#101828]">
                  Monthly Spend Digest Alerts
                </p>
                <p className="text-xs text-[#667085]">
                  Notify when a monthly AI group spend digest is generated or refreshed.
                </p>
              </div>
              <input
                type="checkbox"
                checked={monthlyDigestEnabled}
                onChange={(e) => setMonthlyDigestEnabled(e.target.checked)}
                className="h-4.5 w-4.5 rounded border-[#D0D5DD] text-[#2563EB]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#667085]">
              <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
              Changes apply immediately to your workspace
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </form>
      </div>
    </PageTransition>
  );
}

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  if (!user) return null;
  return <SettingsForm key={user.id} user={user} refreshUser={refreshUser} />;
}
