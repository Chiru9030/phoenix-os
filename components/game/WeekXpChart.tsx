'use client';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function WeekXpChart({ xpByDay, todayIndex, height = 200 }: { xpByDay: number[]; todayIndex?: number; height?: number }) {
  const data = xpByDay.map((xp, i) => ({ day: DAYS[i], xp }));
  return (
    <div style={{ height }} role="img" aria-label={'XP earned per day: ' + data.map((d) => `${d.day} ${d.xp}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#222228" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="day" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#71717A', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(249, 115, 22, 0.08)' }}
            contentStyle={{ background: '#18181C', border: '1px solid #222228', borderRadius: 8, color: '#FAFAFA', fontSize: 12 }}
            formatter={(v) => [`${v} XP`, 'Earned']}
            labelStyle={{ color: '#A1A1AA' }}
          />
          <Bar dataKey="xp" radius={[4, 4, 0, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill={i === todayIndex ? '#F97316' : '#52525B'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
