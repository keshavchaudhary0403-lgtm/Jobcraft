import { requireUser } from "@/lib/auth";
import type { CareerMap } from "@/lib/tasks";
import { CareerClient } from "./CareerClient";

export const metadata = { title: "Career map" };

export default async function CareerPage() {
  const { profile } = await requireUser();
  return (
    <CareerClient
      initial={(profile.career_map as (CareerMap & { made_at?: string; goal?: string }) | null) ?? null}
      target={profile.target_role}
      hasResume={!!profile.master_resume?.trim()}
      userId={profile.id}
    />
  );
}
