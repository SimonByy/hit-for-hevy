import { PrimaryButton } from "@/components/ui/PrimaryButton";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col justify-center bg-app px-4 text-label">
      <h1 className="text-[28px] leading-[34px] font-bold">Page not found</h1>
      <p className="pt-2 pb-8 text-[17px] leading-[22px] text-secondary">This page doesn&apos;t exist.</p>
      <PrimaryButton href="/">Open HIT</PrimaryButton>
    </main>
  );
}
