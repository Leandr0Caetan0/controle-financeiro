import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis,
} from 'recharts';
import type { CycleDetailDto } from '../../types/api';
import { isMyInstallment, brl, CHART_COLORS, CATEGORY_COLORS, extractTagPrefix, TAG_PREFIXES } from '../../lib/fmt';
import { tooltipStyle, tooltipLabelStyle, tooltipItemStyle, fmtBrl } from './chartUtils';
import { EntryList } from './EntryList';

interface Props { detail: CycleDetailDto; onUpdated: () => void }

export function TabPiques({ detail, onUpdated }: Props) {
  const { cycle } = detail;
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  const entries = useMemo(() =>
    cycle.expenseEntries.filter(e => e.source === 'Piques' && !e.informationalOnly && !isMyInstallment(e)),
  [cycle.expenseEntries]);

  const total = entries.reduce((s, e) => s + e.amount, 0);

  const byTag = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      const prefix = extractTagPrefix(e.description);
      const tag = prefix ? TAG_PREFIXES[prefix]!.label : (e.tag ?? 'Outros');
      map[tag] = (map[tag] ?? 0) + e.amount;
    }
    return Object.entries(map).map(([tag, val]) => ({
      name: tag,
      value: val,
      color: (() => {
        for (const [, cfg] of Object.entries(TAG_PREFIXES)) {
          if (cfg.label === tag) return cfg.color;
        }
        return CATEGORY_COLORS[tag] ?? CHART_COLORS.piques;
      })(),
    })).sort((a, b) => b.value - a.value);
  }, [entries]);

  return (
    <div className="flex flex-col gap-5">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="card p-6 flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">Dinheiro / Piques</p>
          <p className="mono text-3xl font-bold text-amber-600 mt-1">{brl(total)}</p>
          <p className="text-xs text-slate-400 mt-1">{entries.length} lançamento(s)</p>
        </div>
        <div className="text-5xl opacity-20">💵</div>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Por Categoria</span>
            {tagFilter && <button onClick={() => setTagFilter(null)} className="text-xs text-violet-600 hover:text-violet-800">✕ limpar</button>}
          </div>
          <div className="flex items-center gap-4">
            <div style={{ width: 120, height: 120, flexShrink: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byTag} dataKey="value" innerRadius={35} outerRadius={55} paddingAngle={3} stroke="none"
                    onClick={(d) => setTagFilter(prev => prev === d.name ? null : d.name as string)} cursor="pointer">
                    {byTag.map((d, i) => <Cell key={i} fill={d.color} opacity={tagFilter && tagFilter !== d.name ? 0.3 : 1} style={{ transition: 'opacity 0.2s' }} />)}
                  </Pie>
                  <Tooltip formatter={fmtBrl} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-col gap-2 flex-1">
              {byTag.map((d, i) => (
                <button key={i} onClick={() => setTagFilter(prev => prev === d.name ? null : d.name)}
                  className={`flex items-center justify-between rounded px-1.5 py-0.5 transition-all text-left w-full ${tagFilter === d.name ? 'bg-amber-50 ring-1 ring-amber-300' : tagFilter && tagFilter !== d.name ? 'opacity-40' : 'hover:bg-slate-50'}`}>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                    <span className="text-xs text-slate-400">{d.name}</span>
                  </div>
                  <span className="mono text-xs text-slate-700">{brl(d.value)}</span>
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} className="card p-5">
          <span className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-4 block">Barras por Categoria</span>
          <ResponsiveContainer width="100%" height={Math.max(160, byTag.length * 28)}>
            <BarChart data={byTag} margin={{ left: 0, right: 60, top: 4, bottom: 0 }} layout="vertical">
              <XAxis type="number" tickFormatter={(v: number) => `R$${v}`} tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={96} interval={0} tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip formatter={fmtBrl} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} />
              <Bar dataKey="value" name="Valor" radius={[0, 4, 4, 0]} maxBarSize={18}>
                {byTag.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <EntryList
          cycleId={cycle.id}
          entries={entries}
          accentColor="#D97706"
          onUpdated={onUpdated}
          byTag={byTag}
          tagFilter={tagFilter}
          onTagFilter={setTagFilter}
          total={total}
        />
      </motion.div>
    </div>
  );
}
