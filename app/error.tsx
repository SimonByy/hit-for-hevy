"use client";

import { useEffect } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

/** Shown when a screen fails to load. No technical details; the error goes to the console only. */
export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-app px-4 text-label">
      <h1 className="text-[28px] leading-[34px] font-bold">Something went wrong</h1>
      <p className="pt-2 pb-8 text-[17px] leading-[22px] text-secondary">
        This screen didn&apos;t load. Your data in Hevy is safe. Check your connection and try again.
      </p>
      <PrimaryButton onClick={retry}>Try again</PrimaryButton>
    </main>
  );
}
