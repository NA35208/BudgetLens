"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Calculator,
  CheckCircle2,
  FileBarChart2,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { BudgetLensLogo } from "@/components/ui/Logo";

const FEATURES = [
  {
    icon: Users,
    title: "Multi-Group Workspaces",
    description:
      "Organize household rent, family budgets, and travel retreats with role-based permissions and custom currencies.",
    color: "bg-blue-50 text-[#2563EB]",
  },
  {
    icon: Calculator,
    title: "Deterministic Split Ledger",
    description:
      "Equal, percentage, exact, custom, or excluded-member splits computed in minor units so every cent reconciles.",
    color: "bg-emerald-50 text-[#10B981]",
  },
  {
    icon: Sparkles,
    title: "AI Split Assistant",
    description:
      "Describe an expense in plain English and get suggested participants, exclusions, and shares — always requiring your approval.",
    color: "bg-violet-50 text-[#7C3AED]",
  },
  {
    icon: ShieldAlert,
    title: "AI Unusual Expense Guard",
    description:
      "Automatically detect duplicate transactions, category spikes, and abnormal amounts with Info, Watch, and Review Needed alerts.",
    color: "bg-amber-50 text-[#F59E0B]",
  },
  {
    icon: FileBarChart2,
    title: "Monthly AI Financial Digest",
    description:
      "Review month-over-month spending shifts, top contributors, open balances, and actionable recommendations.",
    color: "bg-cyan-50 text-[#06B6D4]",
  },
  {
    icon: Wallet,
    title: "Tracked Settlement Workflows",
    description:
      "Propose, confirm, or cancel repayments with payment method metadata and instant balance recalculation.",
    color: "bg-slate-100 text-[#101828]",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Create a Group & Invite Members",
    description:
      "Configure your household, family, or travel group currency, default split rule, and member roles in seconds.",
  },
  {
    step: "02",
    title: "Log Expenses Manually or with AI",
    description:
      "Type a quick note like '450 MAD groceries with Karim, Sara was absent' or specify exact percentages and shares.",
  },
  {
    step: "03",
    title: "Monitor Balances & Settle Cleanly",
    description:
      "View simplified who-owes-whom transfers, review AI anomaly flags, and confirm settlements with full auditability.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#101828] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E4E7EC]/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
          <Link href="/" className="focus:outline-none">
            <BudgetLensLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#667085]">
            <a href="#features" className="hover:text-[#101828] transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#101828] transition-colors">
              How It Works
            </a>
            <a href="#ai-advantage" className="hover:text-[#101828] transition-colors">
              AI Intelligence
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[#101828] hover:bg-slate-100 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 transition-colors"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-14 pb-20 lg:pt-20 lg:pb-28">
          <div className="pointer-events-none absolute inset-x-0 -top-40 -z-10 transform-gpu overflow-hidden blur-3xl">
            <div className="mx-auto h-96 w-[60rem] bg-gradient-to-tr from-[#2563EB]/20 via-[#06B6D4]/20 to-[#7C3AED]/20 opacity-60" />
          </div>

          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="lg:col-span-6 space-y-6"
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/80 px-3.5 py-1.5 text-xs font-semibold text-[#2563EB]">
                  <Sparkles className="h-3.5 w-3.5 text-[#7C3AED]" />
                  <span>Deterministic Ledger + AI Financial Intelligence</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-[3.25rem] font-extrabold tracking-tight text-[#101828] leading-[1.12]">
                  Shared expenses,{" "}
                  <span className="bg-gradient-to-r from-[#2563EB] via-[#06B6D4] to-[#7C3AED] bg-clip-text text-transparent">
                    crystal clear
                  </span>{" "}
                  for every group.
                </h1>

                <p className="text-lg text-[#667085] leading-relaxed max-w-xl">
                  BudgetLens helps roommates, families, and travel groups split costs
                  accurately, detect unusual charges early, simplify balances, and
                  review monthly AI financial digests — all inside one modern fintech
                  workspace.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
                  <Link
                    href="/register"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-700 transition-all"
                  >
                    Create Free Account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D0D5DD] bg-white px-6 py-3.5 text-sm font-semibold text-[#101828] hover:bg-slate-50 transition-all"
                  >
                    Explore Live Demo
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-3 text-xs font-medium text-[#667085]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                    Exact cent-level balancing
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                    Human-approved AI splits
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                    Member & Admin environments
                  </span>
                </div>
              </motion.div>

              {/* Hero Product Preview Card */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 }}
                className="lg:col-span-6"
              >
                <div className="rounded-3xl border border-[#E4E7EC] bg-white p-5 sm:p-6 shadow-2xl shadow-slate-900/10">
                  <div className="flex items-center justify-between pb-4 border-b border-[#EAECF0]">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-[#667085]">
                        Casa Oasis Apartment
                      </p>
                      <h3 className="text-lg font-bold text-[#101828]">
                        Group Financial Snapshot
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#10B981]">
                      <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                      Balanced Ledger
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 my-4">
                    <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-[#EAECF0]">
                      <p className="text-xs text-[#667085]">Owed to You</p>
                      <p className="mt-1 text-xl font-bold text-[#10B981] tabular-nums">
                        +3,240.00 MAD
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F7F9FC] p-4 border border-[#EAECF0]">
                      <p className="text-xs text-[#667085]">Monthly Group Spend</p>
                      <p className="mt-1 text-xl font-bold text-[#101828] tabular-nums">
                        11,470.00 MAD
                      </p>
                    </div>
                  </div>

                  {/* AI Split Preview */}
                  <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/90 via-white to-cyan-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C3AED]">
                        <Sparkles className="h-3.5 w-3.5" />
                        AI Split Assistant Suggestion
                      </span>
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-[#7C3AED]">
                        91% Confidence
                      </span>
                    </div>
                    <p className="text-xs italic text-[#667085] bg-white/90 rounded-lg px-3 py-2 border border-violet-100">
                      &ldquo;450 MAD groceries for dinner with Karim. Sara was absent.&rdquo;
                    </p>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-[#101828] font-medium">
                        Nadia &bull; Karim (Sara excluded)
                      </span>
                      <span className="font-bold text-[#2563EB] tabular-nums">
                        225.00 MAD each
                      </span>
                    </div>
                  </div>

                  {/* Anomaly Alert Mini Row */}
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <BellRing className="h-4 w-4 text-[#F59E0B] shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-[#101828]">
                          Anomaly Guard: HVAC Repair Spike
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          7.1x above typical Utilities average
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                      Review Needed
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-20 bg-white border-y border-[#EAECF0]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
                Platform Capabilities
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101828]">
                Everything shared households and groups need
              </h2>
              <p className="mt-3 text-[#667085]">
                Built with strict financial precision on the backend and an intuitive
                interface designed for everyday clarity.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <motion.div
                    key={feat.title}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.3, delay: idx * 0.05 }}
                    className="rounded-2xl border border-[#E4E7EC] bg-[#F7F9FC]/50 p-6 hover:bg-white hover:shadow-lg hover:shadow-slate-900/5 transition-all"
                  >
                    <div
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${feat.color}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-[#101828]">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#667085] leading-relaxed">
                      {feat.description}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#06B6D4]">
                Workflow
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#101828]">
                From messy receipts to settled balances in three steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {STEPS.map((s) => (
                <div
                  key={s.step}
                  className="rounded-2xl border border-[#E4E7EC] bg-white p-7 shadow-xs"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#101828] text-sm font-bold text-white font-mono">
                    {s.step}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-[#101828]">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#667085] leading-relaxed">
                    {s.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AI Benefits Section */}
        <section id="ai-advantage" className="py-20 bg-[#101828] text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#06B6D4]">
                  <ShieldCheck className="h-4 w-4" />
                  Responsible Fintech AI Architecture
                </div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                  AI assists decisions. Deterministic math owns your balances.
                </h2>
                <p className="text-slate-300 leading-relaxed">
                  BudgetLens separates natural-language intelligence from financial
                  accounting. Our Flask AI microservice suggests splits, flags unusual
                  charges, and writes monthly digests — while our Express ledger computes
                  every balance in exact minor units.
                </p>
                <ul className="space-y-3 pt-2 text-sm text-slate-200">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>
                      AI split suggestions always show confidence &amp; explanation and
                      never apply without confirmation.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>
                      Automatic duplicate &amp; outlier checks keep every shared group
                      transparent and error-free.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>
                      Dedicated Group Admin Console with configurable split rules,
                      categories, and full audit logs.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                  <Layers className="h-6 w-6 text-[#06B6D4]" />
                  <h3 className="mt-3 font-semibold">Strict Schema Validation</h3>
                  <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                    Every AI JSON response is validated with Zod and backed by
                    rule-based fallbacks so workflows never break.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                  <ShieldAlert className="h-6 w-6 text-[#F59E0B]" />
                  <h3 className="mt-3 font-semibold">3-Tier Alert Triage</h3>
                  <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                    Confirm legitimate charges, mark anomalies for follow-up, and log
                    reviewer notes cleanly.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:col-span-2">
                  <FileBarChart2 className="h-6 w-6 text-[#7C3AED]" />
                  <h3 className="mt-3 font-semibold">Executive Monthly Digest</h3>
                  <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                    Month-over-month spend deltas, top contributors, category breakdown,
                    and actionable settlement reminders generated on demand.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-16 bg-white border-t border-[#EAECF0]">
          <div className="mx-auto max-w-4xl px-4 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#101828]">
              Ready to bring clarity to your shared expenses?
            </h2>
            <p className="mt-3 text-[#667085]">
              Launch your workspace in seconds or sign in with the preloaded demo
              accounts to test every workflow right away.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link
                href="/register"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
              >
                Create Your Account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#D0D5DD] bg-white px-6 py-3 text-sm font-semibold text-[#101828] hover:bg-slate-50 transition-colors"
              >
                Sign In to Demo
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E4E7EC] bg-[#F7F9FC] py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BudgetLensLogo />
          <p className="text-xs text-[#667085]">
            &copy; 2026 BudgetLens Platform. Shared Household &amp;
            Group Expense Intelligence.
          </p>
          <div className="flex items-center gap-5 text-xs font-medium text-[#667085]">
            <Link href="/login" className="hover:text-[#101828]">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-[#101828]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
