'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import BackButton from '@/components/BackButton';
import Calendar from '@/components/Calendar';

export default function GroupCalendar() {
  const { data: session } = useSession();
  const params = useParams();
  const groupId = params.groupId as string;

  const [group, setGroup] = useState<any>(null);
  const [calendarData, setCalendarData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadMonth = useCallback(async (month?: string) => {
    try {
      const url = month
        ? `/api/groups/${groupId}/calendar?month=${month}`
        : `/api/groups/${groupId}/calendar`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setCalendarData(data);
      }
    } catch {
      // ignore
    }
  }, [groupId]);

  useEffect(() => {
    async function load() {
      try {
        const [groupRes] = await Promise.all([
          fetch(`/api/groups/${groupId}`),
        ]);

        if (groupRes.ok) {
          const gData = await groupRes.json();
          setGroup(gData.group);
        }

        await loadMonth();
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [groupId, loadMonth]);

  function handleMonthChange(month: string) {
    loadMonth(month);
  }

  if (loading) {
    return (
      <div className="min-h-screen">
        <Navbar user={session?.user || null} />
        <div className="flex items-center justify-center h-64 pt-20">
          <div className="w-8 h-8 border-2 border-accent-green/30 border-t-accent-green rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Navbar user={session?.user || null} />
      <div className="max-w-4xl mx-auto px-4 pt-24 pb-8 space-y-6">
        <BackButton href={`/groups/${groupId}`} label={group?.name || 'Back to Group'} />
        <h1 className="text-2xl font-bold text-text-primary">
          {group?.name || 'Group'} — Calendar
        </h1>

        {calendarData ? (
          <Calendar
            month={calendarData.month}
            availableMonths={calendarData.availableMonths}
            groupCreatedMonth={calendarData.groupCreatedMonth}
            dates={calendarData.dates}
            memberInfos={calendarData.memberInfos}
            members={calendarData.members}
            weeklyWinners={calendarData.weeklyWinners || {}}
            onMonthChange={handleMonthChange}
          />
        ) : (
          <div className="glass-card p-8 text-center">
            <p className="text-text-secondary">No score data available yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
