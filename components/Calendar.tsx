'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getMemberColor } from '@/lib/colors';
import ScoreCard from '@/components/ScoreCard';

interface DateSummary {
  revealed: boolean;
  winner: string | null;
  gdWinners: string[];
  submittedCount: number;
  totalMembers: number;
  scores?: Record<string, { rounds: [number, number, number]; total: number } | null>;
}

interface MemberInfo {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
}

interface CalendarProps {
  month: string; // YYYY-MM
  availableMonths: string[];
  groupCreatedMonth: string;
  dates: Record<string, DateSummary>;
  memberInfos: Record<string, MemberInfo>;
  members: string[];
  onMonthChange: (month: string) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 1)).getUTCDay();
}

export default function Calendar({
  month,
  availableMonths,
  groupCreatedMonth,
  dates,
  memberInfos,
  members,
  onMonthChange,
}: CalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [yearStr, monthStr] = month.split('-');
  const year = parseInt(yearStr);
  const monthIdx = parseInt(monthStr) - 1;
  const daysInMonth = getDaysInMonth(year, monthIdx);
  const firstDay = getFirstDayOfWeek(year, monthIdx);

  const currentMonthIdx = availableMonths.indexOf(month);
  const canGoPrev = currentMonthIdx > 0;
  const canGoNext = currentMonthIdx < availableMonths.length - 1;

  function goPrev() {
    if (canGoPrev) {
      setSelectedDate(null);
      onMonthChange(availableMonths[currentMonthIdx - 1]);
    }
  }

  function goNext() {
    if (canGoNext) {
      setSelectedDate(null);
      onMonthChange(availableMonths[currentMonthIdx + 1]);
    }
  }

  // Build calendar grid
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  // Pad to complete the last row
  while (cells.length % 7 !== 0) cells.push(null);

  function getDateKey(day: number): string {
    return `${yearStr}-${monthStr}-${String(day).padStart(2, '0')}`;
  }

  const selectedData = selectedDate ? dates[selectedDate] : null;

  return (
    <div className="space-y-4">
      {/* Month navigation */}
      <div className="glass-card p-4">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={goPrev}
            disabled={!canGoPrev}
            className={`p-2 rounded-lg transition-all ${
              canGoPrev
                ? 'text-text-primary hover:bg-bg-secondary'
                : 'text-text-secondary/30 cursor-not-allowed'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h2 className="text-lg font-bold text-text-primary">
            {MONTH_NAMES[monthIdx]} {year}
          </h2>
          <button
            onClick={goNext}
            disabled={!canGoNext}
            className={`p-2 rounded-lg transition-all ${
              canGoNext
                ? 'text-text-primary hover:bg-bg-secondary'
                : 'text-text-secondary/30 cursor-not-allowed'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 gap-1 mb-1">
          {DAY_LABELS.map(label => (
            <div key={label} className="text-center text-xs font-medium text-text-secondary py-1">
              {label}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, i) => {
            if (day === null) {
              return <div key={`empty-${i}`} className="aspect-square" />;
            }

            const dateKey = getDateKey(day);
            const data = dates[dateKey];
            const hasData = !!data;
            const isRevealed = data?.revealed || false;
            const isSelected = selectedDate === dateKey;
            const isToday = dateKey === new Date().toISOString().substring(0, 10);

            return (
              <button
                key={dateKey}
                onClick={() => hasData ? setSelectedDate(isSelected ? null : dateKey) : undefined}
                className={`aspect-square rounded-lg flex flex-col items-center justify-center text-sm transition-all relative ${
                  isSelected
                    ? 'bg-accent-green/20 ring-1 ring-accent-green/50'
                    : hasData
                      ? 'hover:bg-bg-secondary cursor-pointer'
                      : 'cursor-default'
                } ${isToday ? 'ring-1 ring-accent-blue/40' : ''}`}
              >
                <span className={`${
                  hasData ? 'text-text-primary font-medium' : 'text-text-secondary/40'
                }`}>
                  {day}
                </span>
                {/* Indicators */}
                {hasData && (
                  <div className="flex gap-0.5 mt-0.5">
                    {isRevealed && data.winner && (
                      <div className="w-1.5 h-1.5 rounded-full bg-accent-green" title="Winner decided" />
                    )}
                    {isRevealed && data.gdWinners.length > 0 && (
                      <div className="w-1.5 h-1.5 rounded-full bg-accent-amber" title="GD awarded" />
                    )}
                    {!isRevealed && (
                      <div className="w-1.5 h-1.5 rounded-full bg-text-secondary/40" title="Pending reveal" />
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 mt-3 pt-3 border-t border-border-main">
          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
            <div className="w-2 h-2 rounded-full bg-accent-green" />
            <span>Winner</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
            <div className="w-2 h-2 rounded-full bg-accent-amber" />
            <span>GD</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
            <div className="w-2 h-2 rounded-full bg-text-secondary/40" />
            <span>Pending</span>
          </div>
        </div>
      </div>

      {/* Selected date detail */}
      <AnimatePresence>
        {selectedDate && selectedData && selectedData.revealed && selectedData.scores && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-3"
          >
            <h3 className="text-lg font-semibold text-text-primary">
              {formatDisplayDate(selectedDate)}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {members
                .filter(id => selectedData.scores![id])
                .sort((a, b) => {
                  const aTotal = selectedData.scores![a]?.total || 0;
                  const bTotal = selectedData.scores![b]?.total || 0;
                  return bTotal - aTotal;
                })
                .map((id, index) => {
                  const info = memberInfos[id] || { displayName: id, username: id, avatarUrl: null };
                  const scoreData = selectedData.scores![id]!;
                  return (
                    <ScoreCard
                      key={id}
                      userId={id}
                      displayName={info.displayName}
                      avatarUrl={info.avatarUrl}
                      color={getMemberColor(members.indexOf(id))}
                      rounds={scoreData.rounds}
                      total={scoreData.total}
                      rank={index + 1}
                      isWinner={selectedData.winner === id}
                      isGdWinner={selectedData.gdWinners.includes(id)}
                    />
                  );
                })}
            </div>
          </motion.div>
        )}
        {selectedDate && selectedData && !selectedData.revealed && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="glass-card p-4 text-center"
          >
            <p className="text-text-secondary">
              {formatDisplayDate(selectedDate)} — Scores not yet revealed
            </p>
            <p className="text-sm text-text-secondary mt-1">
              {selectedData.submittedCount} of {selectedData.totalMembers} submitted
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[date.getUTCDay()]}, ${months[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}
