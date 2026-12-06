"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles } from "lucide-react";
import { BudgetLensLogo } from "@/components/ui/Logo";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { ApiClientError } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, login } = useAuth();
  const { showToast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [user, loading, router]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const signedIn = await login(values.email, values.password);
      showToast({
        type: "success",
        title: `Welcome back, ${signedIn.name.split(" ")[0]}!`,
        description: "Redirecting to your BudgetLens workspace.",
      });
      router.push("/dashboard");
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : "Unable to sign in right now";
      setServerError(msg);
      showToast({ type: "error", title: "Sign-in failed", description: msg });
    }
  };

  const fillDemo = (email: string) => {
    setValue("email", email, { shouldValidate: true });
    setValue("password", "BudgetLens2026!", { shouldValidate: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-8">
        <Link href="/" className="inline-flex justify-center">
          <BudgetLensLogo />
        </Link>
        <h1 className="mt-6 text-2xl font-bold tracking-tight text-[#101828]">
          Sign in to your account
        </h1>
        <p className="mt-1.5 text-sm text-[#667085]">
          Track shared expenses, balances, and AI financial insights
        </p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="sm:mx-auto sm:w-full sm:max-w-md"
      >
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-7 sm:p-8 shadow-xl shadow-slate-900/5">
          {serverError && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#EF4444]">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1.5">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="nadia@budgetlens.app"
                  {...register("email")}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#101828] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
              {errors.email && (
                <p className="mt-1.5 text-xs text-[#EF4444]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[#101828] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register("password")}
                  className="w-full rounded-xl border border-[#D0D5DD] bg-white pl-10 pr-10 py-2.5 text-sm text-[#101828] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#101828]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1.5 text-xs text-[#EF4444]">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="mt-6 pt-5 border-t border-[#EAECF0]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#667085] mb-3">
              <Sparkles className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Quick Demo Credentials</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo("nadia@budgetlens.app")}
                className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 text-left hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors"
              >
                <p className="text-xs font-semibold text-[#101828]">
                  Nadia (Group &amp; Admin)
                </p>
                <p className="text-[11px] text-[#667085] truncate">
                  nadia@budgetlens.app
                </p>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("karim@budgetlens.app")}
                className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 text-left hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors"
              >
                <p className="text-xs font-semibold text-[#101828]">
                  Karim (Member)
                </p>
                <p className="text-[11px] text-[#667085] truncate">
                  karim@budgetlens.app
                </p>
              </button>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-[#667085]">
          New to BudgetLens?{" "}
          <Link
            href="/register"
            className="font-semibold text-[#2563EB] hover:text-blue-700"
          >
            Create an account
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
