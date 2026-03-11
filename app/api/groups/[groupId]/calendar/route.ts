import { NextRequest, NextResponse } from 'next/server';
import { getRequiredUser } from '@/lib/auth-helpers';
import { getGroup, getMemberInfos, getAllScoreDatesBatch } from '@/lib/redis';
import { buildDailyResult, getDailyTotal } from '@/lib/scoring';
import { getScoresForDates, checkGroupRevealBatch } from '@/lib/redis';
import { GroupId, UserId } from '@/lib/types';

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

    // Validate the requested month is available
    // (allow current month even if no data yet)
    const groupCreatedMonth = group.createdAt
      ? group.createdAt.substring(0, 7)
      : availableMonths[0] || currentMonth;

    // Get dates in the requested month that have any data
    const monthDates = allDates.filter(d => d.startsWith(requestedMonth));

    // Build daily summaries for those dates
    let dateSummaries: Record<string, {
      revealed: boolean;
      winner: string | null;
      gdWinners: string[];
      submittedCount: number;
      totalMembers: number;
      scores?: Record<string, { rounds: [number, number, number]; total: number } | null>;
    }> = {};

    if (monthDates.length > 0) {
      const [allScores, revealMap] = await Promise.all([
        getScoresForDates(monthDates, group.members),
        checkGroupRevealBatch(group.members, monthDates),
      ]);

      for (const dateKey of monthDates) {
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

    return NextResponse.json({
      month: requestedMonth,
      availableMonths,
      groupCreatedAt: group.createdAt,
      groupCreatedMonth,
      dates: dateSummaries,
      memberInfos,
      members: group.members,
    }, {
      headers: { 'Cache-Control': 'private, max-age=30, stale-while-revalidate=60' },
    });
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
