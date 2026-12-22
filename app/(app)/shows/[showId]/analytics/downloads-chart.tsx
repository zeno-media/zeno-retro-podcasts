'use client'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type Point = { date: string; downloads: number; listeners: number }

const shortDate = (iso: string) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

export function DownloadsChart({ data }: { data: Point[] }) {
  const [showTable, setShowTable] = useState(false)

  return (
    <div>
      <div className="mt-4 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--chart-grid)' }}
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as Point
                return (
                  <div className="rounded-md border-2 border-border bg-surface px-3 py-2 text-xs retro-shadow-sm">
                    <p className="eyebrow">{shortDate(p.date)}</p>
                    <p className="mt-1 text-fg">
                      <span className="tabular-nums">{p.downloads.toLocaleString()}</span> downloads
                    </p>
                    <p className="text-muted">
                      <span className="tabular-nums">{p.listeners.toLocaleString()}</span> unique listeners
                    </p>
                  </div>
                )
              }}
            />
            <Bar dataKey="downloads" fill="var(--chart-series)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <button type="button" className="mt-3 text-xs text-muted underline hover:text-fg" onClick={() => setShowTable((v) => !v)}>
        {showTable ? 'Hide table' : 'Show as table'}
      </button>
      {showTable && (
        <table className="mt-2 w-full text-xs">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 text-right font-medium">Downloads</th>
              <th className="py-1 text-right font-medium">Unique listeners</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((d) => (
              <tr key={d.date}>
                <td className="py-1">{shortDate(d.date)}</td>
                <td className="py-1 text-right tabular-nums">{d.downloads.toLocaleString()}</td>
                <td className="py-1 text-right tabular-nums">{d.listeners.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
