"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet } from "@/components/ui/BottomSheet";

export function SheetDemo() {
  const router = useRouter();
  const [sheet, setSheet] = useState<"first" | "second" | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => setSheet(null);
  return (
    <main className="min-h-[2500px]">
      <h1>Sheet test</h1>
      <Link href="/connect">To sign-in</Link>
      <button type="button" className="mt-[500px] block" onClick={() => setSheet("first")}>
        Open
      </button>
      <BottomSheet open={sheet === "first"} onClose={() => !busy && close()} title="First">
        <button type="button" className="block" onClick={close}>Close</button>
        <button type="button" className="block" onClick={() => setBusy(!busy)}>{busy ? "Busy" : "Not busy"}</button>
        <button type="button" className="block" onClick={() => router.refresh()}>Refresh</button>
        <button type="button" className="block" onClick={() => setSheet("second")}>Next sheet</button>
        <button type="button" className="block" onClick={() => { close(); window.scrollTo({ top: 0 }); }}>Close and go up</button>
        <button type="button" className="block" onClick={() => { close(); router.push("/connect"); router.refresh(); }}>Close and leave</button>
        <button type="button" className="block" onClick={() => { close(); router.push("/dev-sheet"); router.refresh(); }}>Close and stay</button>
        <Link href="/connect" className="block">Link</Link>
      </BottomSheet>
      <BottomSheet open={sheet === "second"} onClose={close} title="Second">
        <button type="button" onClick={close}>Close</button>
      </BottomSheet>
    </main>
  );
}
