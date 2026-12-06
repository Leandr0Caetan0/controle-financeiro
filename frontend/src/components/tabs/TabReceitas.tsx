import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis } from 'recharts';
import type { IncomeItem, IncomeCategory, Recurrence } from '../../types/api';
import { brl, CHART_COLORS, parseMoney } from '../../lib/fmt';
import { api } from '../../api/client';
import { tooltipStyle, tooltipLabelStyle, tooltipItemStyle, fmtBrl } from './chartUtils';

interface Props { cycleId: string; incomes: IncomeItem[]; onUpdated: () => void }

const CAT_CFG: Record<string, { label: string; color: string }> = {
  Clt:    { label: 'CLT',       color: CHART_COLORS.receita },
  Cft:    { label: 'CFT',       color: CHART_COLORS.ciano   },
  Ferias: { label: 'Férias',    color: CHART_COLORS.roxo    },
  Ppr:    { label: 'PPR/PLR',   color: CHART_COLORS.rosa    },
  Outros: { label: 'Outros',    color: CHART_COLORS.slate   },
};

// ── Formulário "+ Receita" ───────────────────────────────────────────────────
function NewIncomeForm({ cycleId, onDone }: { cycleId: string; onDone: (saved: boolean) => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<IncomeCategory>('Outros');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(String(new Date().getDate()));
  const [recurrence, setRecurrence] = useState<Recurrence>('Pontual');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    const v = parseMoney(amount);
    const d = day ? parseInt(day, 10) : null;
    if (!title.trim()) { setErr('Informe a descrição.'); return; }
    if (v === null || v <= 0) { setErr('Valor inválido.'); return; }
    setSaving(true);
    try {
      await api.addIncome(cycleId, { title: title.trim(), category, amount: v, recurrence, receivedDay: d && !isNaN(d) ? d : null, defaultAmount: null });
      onDone(true);
    } catch (e: unknown) { setErr(String(e)); }
    finally { setSaving(false); }
  }

  const input = 'bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300';
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
      <div className="px-5 py-4 bg-emerald-50/60 border-b border-emerald-100 grid grid-cols-2 md:grid-cols-6 gap-2.5 items-end">
        <label className="col-span-2 flex flex-col gap-1 text-xs text-slate-500">Descrição
          <input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: 13º — 2ª parcela" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">Tipo
          <select value={category} onChange={e => setCategory(e.target.value as IncomeCategory)} className={input}>
            {Object.entries(CAT_CFG).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">Valor (R$)
          <input value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" className={`${input} mono`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">Dia
          <input value={day} onChange={e => setDay(e.target.value)} className={`${input} mono`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">Repete?
          <select value={recurrence} onChange={e => setRecurrence(e.target.value as Recurrence)} className={input}>
            <option value="Pontual">Só este mês</option>
            <option value="Mensal">Todo mês</option>
          </select>
        </label>
        <div className="col-span-2 md:col-span-6 flex items-center justify-between gap-2">
          <span className="text-xs text-red-600">{err}</span>
          <div className="flex gap-2">
            <button onClick={() => onDone(false)} className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700">Cancelar</button>
            <button onClick={() => { void submit(); }} disabled={saving} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50">
              {saving ? 'Salvando…' : 'Adicionar receita'}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ── Valor editável ───────────────────────────────────────────────────────────
function IncomeAmount({ item, cycleId, onUpdated }: { item: IncomeItem; cycleId: string; onUpdated: () => void }) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  async function save() {
    const v = parseMoney(input);
    setEditing(false);
    if (v === null || v === item.amount) return;
    await api.patchIncome(cycleId, item.id, { amount: v });
    onUpdated();
  }
  if (editing) return (
    <input autoFocus value={input} onChange={e => setInput(e.target.value)}
      onBlur={() => { void save(); }}
      onKeyDown={e => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(false); }}
      className="mono w-28 text-right text-sm bg-emerald-50 border border-emerald-300 rounded px-1.5 py-0.5 focus:outline-none" />
  );
  return (
    <button onClick={() => { setInput(item.amount.toFixed(2).replace('.', ',')); setEditing(true); }} title="Clique para editar"
      className="mono text-sm font-semibold text-emerald-600 hover:underline decoration-dotted">{brl(item.amount)}</button>
  );
}

export function TabReceitas({ cycleId, incomes, onUpdated }: Props) {
  const [showForm, setShowForm] = useState(false);

  async function remove(item: IncomeItem) {
    if (!confirm(`Remover a receita "${item.title}"?`)) return;
    try { await api.deleteIncome(cycleId, item.id); onUpdated(); }
    catch (e: unknown) { alert(String(e)); }
  }
  const total = incomes.reduce((s, i) => s + i.amount, 0);

  const byCategory = Object.entries(
    incomes.reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] ?? 0) + item.amount;
      return acc;
    }, {})
  ).map(([cat, val]) => ({
    name: CAT_CFG[cat]?.label ?? cat,
    value: val,
    color: CAT_CFG[cat]?.color ?? CHART_COLORS.slate,
  }));

  return (
    <div className="flex flex-col gap-5">
      {/* KPI */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="card p-6 flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">Total de Receitas</p>
          <p className="mono text-3xl font-bold text-emerald-600 mt-1">{brl(total)}</p>
          <p className="text-xs text-slate-400 mt-1">{incomes.length} fonte(s) cadastrada(s) · clique no valor para editar</p>
        </div>
        <div className="text-5xl opacity-20">💰</div>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Donut por categoria */}
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.1 }} className="card p-5 flex flex-col gap-4">
          <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Distribuição por Tipo</span>
          <div className="flex items-center gap-6">
            <div style={{ width: 130, height: 130, flexShrink: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byCategory} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={4} stroke="none">
                    {byCategory.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip formatter={fmtBrl} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-col gap-2 flex-1">
              {byCategory.map((d, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} />
                    <span className="text-sm text-slate-700">{d.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="mono text-sm text-slate-800">{brl(d.value)}</span>
                    <span className="text-xs text-slate-400">{total > 0 ? Math.round((d.value / total) * 100) : 0}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Barras por fonte */}
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.15 }} className="card p-5 flex flex-col gap-4">
          <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Valor por Fonte</span>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={incomes.map(i => ({ name: i.title.length > 18 ? i.title.slice(0, 16) + '…' : i.title, value: i.amount }))} margin={{ left: 0, right: 10, top: 4, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v: number) => `R$${(v / 1000).toFixed(0)}k`} tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} width={48} />
              <Tooltip formatter={fmtBrl} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} />
              <Bar dataKey="value" fill={CHART_COLORS.receita} radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Lista detalhada */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.2 }} className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Detalhamento</span>
          <button onClick={() => setShowForm(v => !v)} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-emerald-400 text-emerald-700 hover:bg-emerald-50">
            {showForm ? '✕ Fechar' : '+ Receita'}
          </button>
        </div>
        <AnimatePresence>
          {showForm && <NewIncomeForm cycleId={cycleId} onDone={saved => { setShowForm(false); if (saved) onUpdated(); }} />}
        </AnimatePresence>
        <div className="divide-y divide-slate-100">
          {incomes.map(item => {
            const cfg = CAT_CFG[item.category] ?? { label: item.category, color: CHART_COLORS.slate };
            return (
              <div key={item.id} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition-colors group">
                <div className="flex items-center gap-3">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: cfg.color }} />
                  <div>
                    <p className="text-sm text-slate-800">{item.title}</p>
                    <p className="text-xs text-slate-400">
                      {cfg.label} · {item.recurrence === 'Mensal' ? 'Mensal' : 'Pontual'}
                      {item.receivedDay ? ` · Dia ${item.receivedDay}` : ''}
                      {item.defaultAmount != null && item.defaultAmount !== item.amount && ` · próximo mês: ${brl(item.defaultAmount)}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={() => { void remove(item); }} title="Remover"
                    className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all text-sm">🗑</button>
                  <IncomeAmount item={item} cycleId={cycleId} onUpdated={onUpdated} />
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
