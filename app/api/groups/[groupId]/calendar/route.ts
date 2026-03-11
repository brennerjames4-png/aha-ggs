import { NextRequest, NextResponse } from 'next/server';
import { getRequiredUser } from '@/lib/auth-helpers';
import { getGroup, getMemberInfos, getAllScoreDatesBatch } from '@/lib/redis';
import { buildDailyResult, getWeeklyStandings } from '@/lib/scoring';
import { getScoresForDates, checkGroupRevealBatch } from '@/lib/redis';
import { getWeekRange, parseDate, formatDateKey, getTodayKey } from '@/lib/dates';
import { GroupId } from '@/lib/types';

// GET - calendar data for a group
// ?month=YYYY-MM (optional, defaults to current month)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
  try {
    const { userId } = await getRequiredUser();
    const { groupId } = await params;
    const { searchParams } = new URL(request.url);

    const group = await getGroup(groupId as GroupId);
    if (!group || !group.members.includes(userId)) {
      return NextResponse.json({ error: 'Not found or not a member' }, { status: 404 });
    }

    // Get all score dates for all members to determine available months
    const allDatesByUser = await getAllScoreDatesBatch(group.members);
    const allDatesSet = new Set<string>();
    for (const id of group.members) {
      for (const d of allDatesByUser[id] || []) {
        allDatesSet.add(d);
      }
    }
    const allDates = Array.from(allDatesSet).sort();

    // Compute available months (YYYY-MM format)
    const availableMonthsSet = new Set<string>();
    for (const d of allDates) {
      availableMonthsSet.add(d.substring(0, 7)); // YYYY-MM
    }
    const availableMonths = Array.from(availableMonthsSet).sort();

    // Determine which month to show
    const now = new Date();
    const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const requestedMonth = searchParams.get('month') || currentMonth;

    const groupCreatedMonth = group.createdAt
      ? group.createdAt.substring(0, 7)
      : availableMonths[0] || currentMonth;

    // Compute the visible date range (including overflow into prev/next months)
    const [yearNum0, monthNum0] = requestedMonth.split('-').map(Number);
    const firstOfMonthDate = new Date(Date.UTC(yearNum0, monthNum0 - 1, 1));
    const firstDow = firstOfMonthDate.getUTCDay(); // 0=Sun..6=Sat
    const satOffset = (firstDow + 1) % 7; // days to go back to reach Saturday
    const visibleStart = new Date(firstOfMonthDate);
    visibleStart.setUTCDate(visibleStart.getUTCDate() - satOffset);

    const lastOfMonthDate = new Date(Date.UTC(yearNum0, monthNum0, 0));
    const lastDow = lastOfMonthDate.getUTCDay();
    const daysToFriday = (5 - lastDow + 7) % 7; // days forward to reach Friday
    const visibleEnd = new Date(lastOfMonthDate);
    visibleEnd.setUTCDate(visibleEnd.getUTCDate() + daysToFriday);

    // Filter all dates that fall within the visible range
    const visibleStartKey = formatDateKey(visibleStart);
    const visibleEndKey = formatDateKey(visibleEnd);
    const visibleDates = allDates.filter(d => d >= visibleStartKey && d <= visibleEndKey);

    // Build daily summaries for visible dates
    const dateSummaries: Record<string, {
      revealed: boolean;
      winner: string | null;
      gdWinners: string[];
      submittedCount: number;
      totalMembers: number;
      scores?: Record<string, { rounds: [number, number, number]; total: number } | null>;
    }> = {};

    if (visibleDates.length > 0) {
      const [allScores, revealMap] = await Promise.all([
        getScoresForDates(visibleDates, group.members),
        checkGroupRevealBatch(group.members, visibleDates),
      ]);

      for (const dateKey of visibleDates) {
        const scores = allScores[dateKey];
        const revealed = revealMap[dateKey] || false;
        const result = buildDailyResult(dateKey, group.members, scores, revealed);

        dateSummaries[dateKey] = {
          revealed: result.revealed,
          winner: result.winner,
          gdWinners: result.gdWinners,
          submittedCount: result.submittedCount,
          totalMembers: result.totalMembers,
          scores: result.revealed ? result.scores : undefined,
        };
      }
    }

    const memberInfos = await getMemberInfos(group.members);

    // Compute weekly winners for all weeks that overlap with this month
    // Reuse the visible range to find weeks
    const weeksInMonth: { start: string; end: string; dates: string[] }[] = [];
    const seenWeekStarts = new Set<string>();
    const cursor = new Date(visibleStart);
    while (cursor <= visibleEnd) {
      const week = getWeekRange(cursor);
      if (!seenWeekStarts.has(week.start)) {
        seenWeekStarts.add(week.start);
        weeksInMonth.push(week);
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    // Current week start
    const todayKey = getTodayKey();
    const currentWeek = getWeekRange(new Date());
    const currentWeekStart = currentWeek.start;

    // Compute standings for each week (except current week)
    const weeklyWinners: Record<string, {
      winner: string | null;
      winnerName: string | null;
      winnerAvatar: string | null;
      isCurrentWeek: boolean;
    }> = {};

    for (const week of weeksInMonth) {
      const isCurrentWeek = week.start === currentWeekStart;
      if (isCurrentWeek) {
        weeklyWinners[week.start] = {
          winner: null,
          winnerName: null,
          winnerAvatar: null,
          isCurrentWeek: true,
        };
      } else {
        const standings = await getWeeklyStandings(
          group.members, week.dates, groupId as GroupId, memberInfos
        );
        const weekWinner = standings.find(s => s.isWeekWinner);
        weeklyWinners[week.start] = {
          winner: weekWinner?.userId || null,
          winnerName: weekWinner?.displayName || null,
          winnerAvatar: weekWinner?.avatarUrl || null,
          isCurrentWeek: false,
        };
      }
    }

    return NextResponse.json({
      month: requestedMonth,
      availableMonths,
      groupCreatedAt: group.createdAt,
      groupCreatedMonth,
      dates: dateSummaries,
      memberInfos,
      members: group.members,
      weeklyWinners,
    }, {
      headers: { 'Cache-Control': 'private, max-age=30, stale-while-revalidate=60' },
    });
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
