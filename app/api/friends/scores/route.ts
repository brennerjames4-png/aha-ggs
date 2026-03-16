import { NextResponse } from 'next/server';
import { getRequiredUser } from '@/lib/auth-helpers';
import { getFriends, getUser, getDailyScore } from '@/lib/redis';
import { getDailyTotal } from '@/lib/scoring';
import { getTodayKey } from '@/lib/dates';
import type { UserId } from '@/lib/types';

// GET - today's scores for friends who have submitted
export async function GET() {
  try {
    const { userId } = await getRequiredUser();

    // Check if the current user has submitted today
    const todayKey = getTodayKey();
    const myScore = await getDailyScore(userId, todayKey);
    if (!myScore?.submitted) {
      return NextResponse.json({ submitted: false, friendScores: [] });
    }

    const friendIds = await getFriends(userId);
    if (friendIds.length === 0) {
      return NextResponse.json({ submitted: true, friendScores: [] });
    }

    // Fetch each friend's score for today + their profile in parallel
    const friendScores: {
      id: string;
      displayName: string;
      username: string;
      avatarUrl: string | null;
      rounds: [number, number, number];
      total: number;
    }[] = [];

    await Promise.all(
      friendIds.map(async (fid: UserId) => {
        const [score, user] = await Promise.all([
          getDailyScore(fid, todayKey),
          getUser(fid),
        ]);
        if (score?.submitted && user) {
          friendScores.push({
            id: user.id,
            displayName: user.displayName,
            username: user.username,
            avatarUrl: user.avatarUrl,
            rounds: score.rounds,
            total: getDailyTotal(score.rounds),
          });
        }
      })
    );

    // Sort by total descending
    friendScores.sort((a, b) => b.total - a.total);

    return NextResponse.json({
      submitted: true,
      friendScores,
      myScore: {
        rounds: myScore.rounds,
        total: getDailyTotal(myScore.rounds),
      },
    }, {
      headers: { 'Cache-Control': 'private, max-age=15, stale-while-revalidate=30' },
    });
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
