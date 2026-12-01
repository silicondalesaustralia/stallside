import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { calendarWeekResponse } from "@contracts/mobile/calendar";
import { apiFetch } from "@/lib/api";
import { useToken } from "@/auth/useAuth";

/** One week of the selected business calendar; `date` is any day in it, null for this week. */
export function useCalendarWeek(standId: string | null, date: string | null) {
  const token = useToken();
  return useQuery({
    queryKey: ["calendar", standId, date],
    enabled: Boolean(token && standId),
    placeholderData: keepPreviousData,
    queryFn: () => {
      const params = new URLSearchParams({ standId: standId ?? "" });
      if (date) params.set("date", date);
      return apiFetch(`/calendar?${params.toString()}`, {
        token,
        schema: calendarWeekResponse,
      });
    },
  });
}
