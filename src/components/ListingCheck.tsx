"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Quietly checks (once per visit) whether saved jobs' listings were taken down; refreshes the list if any were. */
export function ListingCheck() {
  const router = useRouter();
  useEffect(() => {
    try { if (sessionStorage.getItem("jc-listings")) return; sessionStorage.setItem("jc-listings", "1"); } catch {}
    fetch("/api/jobs/listings", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then((r) => r.json())
      .then((r: { closed?: number }) => { if (r.closed) router.refresh(); })
      .catch(() => {});
  }, [router]);
  return null;
}
