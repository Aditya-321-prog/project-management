import { useCallback, useEffect, useState } from "react";
import { getDashboardStats, getDashboardToday } from "../../services/dashboardService";
import { useAuthStore } from "../../store/authStore";
import { getErrorMessage } from "../../lib/config";
import useTaskEvents from "../../hooks/useTaskEvents";
import { PageSkeleton } from "../../components/common/Skeleton";
import AttentionList from "../../components/dashboard/AttentionList";
import PriorityList from "../../components/dashboard/PriorityList";
import StatsOverview from "../../components/dashboard/StatsOverview";
import TodaySummary from "../../components/dashboard/TodaySummary";

// Upar: aaj kya karna hai. Neeche: purane stats.
export default function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const [today, setToday] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    // Ek fail ho to bhi doosra dikhna chahiye
    const [todayResult, statsResult] = await Promise.allSettled([
      getDashboardToday(),
      getDashboardStats(),
    ]);
    if (todayResult.status === "fulfilled") {
      setToday(todayResult.value.data.data);
      setError("");
    } else {
      setError(getErrorMessage(todayResult.reason, "Aaj ka kaam load nahi hua"));
    }
    if (statsResult.status === "fulfilled") setStats(statsResult.value.data.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useTaskEvents(load);

  if (!today && !stats && !error) return <PageSkeleton />;

  return (
    <div className="space-y-8">
      <TodaySummary user={user} counts={today?.counts || {}} />

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Dobara try karo
          </button>
        </p>
      )}

      {today && (
        <div className="grid items-start gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <PriorityList tasks={today.priorities} />
          </div>
          <AttentionList items={today.attention} />
        </div>
      )}

      {stats && <StatsOverview stats={stats} />}
    </div>
  );
}
