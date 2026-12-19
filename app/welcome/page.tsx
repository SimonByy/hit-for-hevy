import { HeartPulse, NotebookPen, Target, type LucideIcon } from "lucide-react";
import { AppMark } from "@/components/ui/AppMark";
import { BottomBar } from "@/components/ui/BottomBar";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { APP_NAME, APP_SLOGAN } from "@/lib/config";

const POINTS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Target, title: "Your next target for every set", text: "Based on your own Hevy history." },
  { icon: NotebookPen, title: "Into your Hevy notes", text: "One tap. Undo any time." },
  { icon: HeartPulse, title: "Adjusts to your sleep", text: "Optional, on iPhone and Android." },
];

/** First screen for signed-out users. */
export default function WelcomePage() {
  return (
    <main className="min-h-dvh bg-app px-4 pt-[calc(env(safe-area-inset-top)+56px)] text-label">
      <div className="flex flex-col items-center text-center">
        <AppMark size={96} />
        <h1 className="pt-5 text-[34px] leading-[41px] font-bold">{APP_NAME}</h1>
        <p className="pt-1 text-[17px] leading-[22px] text-secondary">{APP_SLOGAN}</p>
      </div>

      <ul className="mt-10 inset-group overflow-hidden rounded-[10px] bg-group">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3 px-4 py-[11px]">
            <Icon width={24} height={24} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            <span>
              <span className="block text-[17px] leading-[22px]">{title}</span>
              <span className="block text-[15px] leading-[20px] text-secondary">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className="pt-6 text-center text-[13px] leading-[18px] text-secondary">Not made by or affiliated with Hevy.</p>

      <BottomBar>
        <PrimaryButton href="/connect">Get started</PrimaryButton>
        <p className="pt-2 text-center text-[13px] leading-[18px] text-secondary">
          Your HIT account is your Hevy account. No new password.
        </p>
      </BottomBar>
    </main>
  );
}
