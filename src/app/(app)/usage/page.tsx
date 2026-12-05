import { requireUser } from "@/lib/auth";
import { MyAiUsage } from "./MyAiUsage";

export const metadata = { title: "AI usage" };

export default async function UsagePage() {
  const { profile } = await requireUser();
  return (
    <div className="space-y-5">
      <header className="pt-2 fade-up">
        <h1 className="text-[2.6rem] font-bold leading-none">AI usage<span className="text-clay">.</span></h1>
        <p className="mt-2 text-[1rem] text-muted">What your AI features cost this month, and what you can use.</p>
      </header>
      <MyAiUsage profile={profile} />
    </div>
  );
}
