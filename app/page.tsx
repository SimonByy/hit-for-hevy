import { Suspense } from "react";
import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/viewer-server";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  );
}

async function RootRedirect() {
  const viewer = await loadViewer();
  if (!viewer) {
    return redirect("/welcome");
  }
  return redirect(viewer.onboarded ? "/today" : "/onboarding/folder");
}
