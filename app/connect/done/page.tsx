import { Suspense } from "react";
import { ApproveHandoff } from "@/components/screens/ApproveHandoff";
import { BottomBar } from "@/components/ui/BottomBar";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { parseHandoffHashParam } from "@/lib/auth-handoff";

type Props = { searchParams: Promise<{ h?: string }> };

export default function ConnectDonePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<LargeTitlePage title="Almost there" />}>
      <DoneScreen searchParams={searchParams} />
    </Suspense>
  );
}

/** With ?h= this is the Safari step of the Home Screen login; without it, a plain browser login. */
async function DoneScreen({ searchParams }: Props) {
  const hash = parseHandoffHashParam((await searchParams).h ?? null);
  if (hash !== null) {
    return (
      <LargeTitlePage title="Almost there">
        <ApproveHandoff hash={hash} />
      </LargeTitlePage>
    );
  }
  return (
    <LargeTitlePage title="You're connected">
      <p className="pb-6 text-[17px] leading-[22px] text-secondary">You can use HIT in this browser now.</p>
      <BottomBar>
        <PrimaryButton href="/">Continue</PrimaryButton>
      </BottomBar>
    </LargeTitlePage>
  );
}
