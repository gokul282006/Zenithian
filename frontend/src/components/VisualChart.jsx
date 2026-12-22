import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { BarChart2, PieChart as PieIcon, TrendingUp, AlertCircle, ShieldCheck } from 'lucide-react';
import { Badge, SurfaceCard } from './ui/Primitives';

const COLORS = ['#06B6D4', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#F43F5E'];

export default function VisualChart({ chartData }) {
  if (
    !chartData ||
    chartData.chart_available === false ||
    !chartData.labels ||
    !chartData.values ||
    chartData.labels.length === 0
  ) {
    return (
      <SurfaceCard className="p-6 space-y-3 border-amber-500/25">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Statistical Data Status
            </span>
          </div>
          <Badge variant="warning">Data Unavailable</Badge>
        </div>
        <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-500/20 space-y-1">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Verified Statistical Series Unavailable
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {chartData?.reason ||
              'Explicit numerical statistics for crime and safety were not found in the retrieved public sources.'}
          </p>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
          <span>
            Zero-Hallucination Safeguard: TerraCiviq AI refuses to estimate or fabricate numerical metrics when primary open records are absent.
          </span>
        </p>
      </SurfaceCard>
    );
  }

  const [chartType, setChartType] = useState(chartData.chart_type || 'bar');

  const formattedData = chartData.labels.map((label, index) => ({
    name: String(label),
    value: Number(chartData.values[index]) || 0,
  }));

  const tooltipStyle = {
    backgroundColor: '#0c1220',
    borderColor: 'rgba(148, 163, 184, 0.24)',
    borderRadius: '12px',
    color: '#F8FAFC',
    fontSize: '12px',
  };

  return (
    <SurfaceCard className="p-6 space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <span className="text-[10px] font-mono font-bold tracking-widest text-cyan-600 dark:text-cyan-400 uppercase">
            Verified Data Visualization
          </span>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {chartData.title || chartData.chart_title || 'Key Metrics Overview'}
          </h3>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
          {[
            { id: 'bar', label: 'Bar', icon: BarChart2 },
            { id: 'line', label: 'Line', icon: TrendingUp },
            { id: 'pie', label: 'Pie', icon: PieIcon },
          ].map((mode) => {
            const Icon = mode.icon;
            const active = chartType === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setChartType(mode.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'line' ? (
            <LineChart data={formattedData}>
              <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
              <YAxis stroke="#64748B" fontSize={12} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#06B6D4"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#06B6D4' }}
              />
            </LineChart>
          ) : chartType === 'pie' ? (
            <PieChart>
              <Pie data={formattedData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                {formattedData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          ) : (
            <BarChart data={formattedData}>
              <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
              <YAxis stroke="#64748B" fontSize={12} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" fill="#06B6D4" radius={[6, 6, 0, 0]}>
                {formattedData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </SurfaceCard>
  );
}
