import { requireUser } from "@/lib/auth";
import { draftFrom } from "@/lib/profile-draft";
import { ProfileClient } from "./ProfileClient";
import { ApplyDetails } from "./ApplyDetails";

export const metadata = { title: "My profile" };

export default async function ProfilePage() {
  const { profile, user } = await requireUser();
  const loginId = profile.phone ? `+${profile.phone}` : (user.email ?? "");
  return (
    <div className="space-y-5">
      <ProfileClient userId={profile.id} initial={draftFrom(profile)} loginId={profile.is_demo ? "the demo account" : loginId} isDemo={profile.is_demo} scoreStart={(profile as { resume_score_start?: number | null }).resume_score_start ?? null} avatarUrl={user.avatarUrl} />
      <ApplyDetails userId={profile.id} info={profile.apply_info ?? {}} answers={profile.saved_answers ?? []} />
    </div>
  );
}
