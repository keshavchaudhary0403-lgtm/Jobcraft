"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FOLLOW_CHOICES } from "@/lib/followups";

/** "Remind me after [7] days" - the user's follow-up reminder timing (saved in their profile). */
export function FollowDaysPicker({ value, className = "" }: { value: number; className?: string }) {
  const router = useRouter();
  const [days, setDays] = useState(value);
  const [saving, setSaving] = useState(false);
  async function change(n: number) {
    setDays(n);
    setSaving(true);
    const db = createClient();
    const { data: auth } = await db.auth.getUser();
    const id = auth.user?.id;
    if (id) {
      const { data: p } = await db.from("profiles").select("apply_info").eq("id", id).single();
      await db.from("profiles").update({ apply_info: { ...(p?.apply_info ?? {}), follow_up_days: n } }).eq("id", id);
    }
    setSaving(false);
    router.refresh();
  }
  const choices = FOLLOW_CHOICES.includes(days) ? FOLLOW_CHOICES : [...FOLLOW_CHOICES, days].sort((a, b) => a - b);
  return (
    <label className={`flex shrink-0 items-center gap-2 text-[0.82rem] text-muted ${className}`} data-tip="When to remind you to follow up after applying">
      Remind after
      <select value={days} disabled={saving} onChange={(e) => change(Number(e.target.value))} className="field h-9 w-auto py-0 pl-3 pr-8 text-[0.84rem] font-semibold text-ink">
        {choices.map((n) => <option key={n} value={n}>{n} days</option>)}
      </select>
    </label>
  );
}
