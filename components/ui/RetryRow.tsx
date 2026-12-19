"use client";

import { useRouter } from "next/navigation";
import { Row } from "@/components/ui/Row";

/** "Try again" on a page whose data comes from the server. */
export function RetryRow() {
  const router = useRouter();
  return <Row label={<span className="text-accent">Try again</span>} onClick={() => router.refresh()} />;
}
