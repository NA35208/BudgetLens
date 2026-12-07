"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  Bell,
  ChevronDown,
  FileBarChart2,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { BudgetLensLogo } from "@/components/ui/Logo";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, NotificationItem } from "@/lib/api";
import { formatRelativeTime, getAvatarColor, getInitials } from "@/lib/format";

const MEMBER_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/groups", label: "Groups", icon: Users },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/balances", label: "Balances", icon: ArrowLeftRight },
  { href: "/settlements", label: "Settlements", icon: HandCoins },
  { href: "/alerts", label: "AI Alerts", icon: ShieldAlert },
  { href: "/digest", label: "Monthly Digest", icon: FileBarChart2 },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchNotifs = async () => {
      try {
        const res = await apiRequest<{
          notifications: NotificationItem[];
          unreadCount: number;
        }>("/notifications");
        if (active) {
          setRecentNotifs(res.notifications.slice(0, 5));
          setUnreadCount(res.unreadCount);
        }
      } catch {
        // silent background badge fetch
      }
    };
    void fetchNotifs();
    return () => {
      active = false;
    };
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#2563EB] border-t-transparent" />
          <p className="text-sm font-medium text-[#667085]">
            Loading BudgetLens workspace...
          </p>
        </div>
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const currentNavLabel =
    MEMBER_NAV.find((n) => pathname.startsWith(n.href))?.label ||
    (pathname.startsWith("/admin") ? "Admin Console" : "BudgetLens");

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#101828] text-white">
      <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
          <BudgetLensLogo theme="light" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Member Workspace
          </p>
          <nav className="space-y-1">
            {MEMBER_NAV.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`relative flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "text-white"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[#2563EB] shadow-md shadow-blue-600/30"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3">
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.href === "/notifications" && unreadCount > 0 && (
                    <span className="relative z-10 rounded-full bg-[#06B6D4] px-2 py-0.5 text-[11px] font-bold text-[#101828]">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Administration
          </p>
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className={`relative flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              pathname.startsWith("/admin")
                ? "text-white"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            {pathname.startsWith("/admin") && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-[#7C3AED] shadow-md shadow-violet-600/30"
              />
            )}
            <span className="relative z-10 flex items-center gap-3">
              <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
              <span>Admin Console</span>
            </span>
            <span className="relative z-10 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
              {user.role === "admin" ? "Platform" : "Group"}
            </span>
          </Link>
        </div>
      </div>

      {/* Sidebar User Footer */}
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${getAvatarColor(
              user.email
            )}`}
          >
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F9FC] text-[#101828]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-68 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-[#101828]/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl"
            >
              {SidebarContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#E4E7EC] bg-white/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl border border-[#E4E7EC] bg-white p-2 text-[#101828] hover:bg-slate-50"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#101828] leading-tight">
                {currentNavLabel}
              </h2>
              <p className="hidden sm:block text-xs text-[#667085]">
                BudgetLens &bull; {user.preferences?.currency || "MAD"} Workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/expenses?new=1"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Expense</span>
              <span className="sm:hidden">Expense</span>
            </Link>

            {/* Notification Bell Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifPopoverOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative rounded-xl border border-[#E4E7EC] bg-white p-2 text-[#667085] hover:bg-slate-50 hover:text-[#101828] transition-colors"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifPopoverOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E4E7EC] bg-white shadow-xl z-50 overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[#EAECF0]">
                      <span className="text-sm font-semibold text-[#101828]">
                        Notifications
                      </span>
                      <Link
                        href="/notifications"
                        onClick={() => setNotifPopoverOpen(false)}
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        View all
                      </Link>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#EAECF0]">
                      {recentNotifs.length === 0 ? (
                        <p className="p-4 text-xs text-[#667085] text-center">
                          No notifications yet.
                        </p>
                      ) : (
                        recentNotifs.map((n) => (
                          <Link
                            key={n._id}
                            href={n.link || "/notifications"}
                            onClick={() => setNotifPopoverOpen(false)}
                            className={`block px-4 py-3 hover:bg-slate-50 transition-colors ${
                              !n.isRead ? "bg-blue-50/40" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-[#101828] truncate">
                                {n.title}
                              </p>
                              <span className="text-[10px] text-[#667085] shrink-0">
                                {formatRelativeTime(n.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#667085] line-clamp-2">
                              {n.message}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifPopoverOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-[#E4E7EC] bg-white px-2.5 py-1.5 hover:bg-slate-50 transition-colors"
              >
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${getAvatarColor(
                    user.email
                  )}`}
                >
                  {getInitials(user.name)}
                </div>
                <span className="hidden md:inline text-sm font-medium text-[#101828] max-w-28 truncate">
                  {user.name.split(" ")[0]}
                </span>
                <ChevronDown className="h-4 w-4 text-[#667085]" />
              </button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E4E7EC] bg-white shadow-xl z-50 p-2"
                  >
                    <div className="px-3 py-2 border-b border-[#EAECF0] mb-1">
                      <p className="text-sm font-semibold text-[#101828] truncate">
                        {user.name}
                      </p>
                      <p className="text-xs text-[#667085] truncate">{user.email}</p>
                    </div>
                    <Link
                      href="/dashboard"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#101828] hover:bg-slate-50"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#667085]" />
                      Member Dashboard
                    </Link>
                    <Link
                      href="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#101828] hover:bg-slate-50"
                    >
                      <Settings className="h-4 w-4 text-[#2563EB]" />
                      Profile &amp; Preferences
                    </Link>
                    <Link
                      href="/admin"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#101828] hover:bg-slate-50"
                    >
                      <ShieldCheck className="h-4 w-4 text-[#7C3AED]" />
                      Admin Console
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#EF4444] hover:bg-red-50 mt-1"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
