import React, { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#2563EB] border-t-transparent" />
        </div>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
