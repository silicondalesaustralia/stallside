import { calendarQuery, type CalendarWeekResponse } from "@/contracts/mobile/calendar";
import { requireMobileOwner, requireMobileStand } from "@/lib/mobile/require-owner";
import { loadOwnerCalendarWeek } from "@/lib/calendar/week";
import { toCalendarWeek } from "@/lib/mobile/calendar-dto";
import { mobileJson, mobileServerError, readMobileQuery } from "@/lib/mobile/http";

/** One week of the selected business calendar. */
export async function GET(request: Request) {
  const guard = await requireMobileOwner(request);
  if (!guard.ok) return guard.response;
  const query = readMobileQuery(request, calendarQuery);
  if (!query.ok) return query.response;
  const { owner } = guard.value;
  const stand = await requireMobileStand(owner.id, query.data.standId);
  if (!stand.ok) return stand.response;
  try {
    const week = await loadOwnerCalendarWeek(
      owner.id,
      stand.value.timezone,
      query.data.date,
      stand.value.id,
    );
    return mobileJson<CalendarWeekResponse>(toCalendarWeek(week));
  } catch (error) {
    return mobileServerError("Mobile calendar failed", error);
  }
}
