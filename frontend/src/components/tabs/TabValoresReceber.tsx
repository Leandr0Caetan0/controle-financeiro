import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { ExpenseEntry } from '../../types/api';
import { brl, CHART_COLORS } from '../../lib/fmt';
import { api } from '../../api/client';
import { tooltipStyle, tooltipLabelStyle, tooltipItemStyle, fmtBrl } from './chartUtils';
import { CheckToggle } from './CheckToggle';

interface Props { cycleId: string; entries: ExpenseEntry[]; onUpdated: () => void }

const PERSON_CFG: Record<string, { label: string; color: string; emoji: string }> = {
  xus:     { label: 'Xus',          color: '#7C3AED', emoji: '👩' },
  jaum:    { label: 'Jaum',         color: '#0891B2', emoji: '👨' },
  sogra:   { label: 'Sogra/Claudia',color: '#D97706', emoji: '👩‍🦳' },
  tia:     { label: 'Tia/Gui',      color: '#059669', emoji: '👩‍🦱' },
  geovane: { label: 'Geovane',      color: '#DB2777', emoji: '👦' },
  elvis:   { label: 'Elvis',        color: '#8B5CF6', emoji: '🎸' },
  julio:   { label: 'Júlio',        color: '#10B981', emoji: '🧔' },
  julia:   { label: 'Julia (U)',    color: '#2563EB', emoji: '👧' },
};

/** Entra na fatura Nubank como gasto de terceiro (aparece destacado em roxo, como na planilha). */
const isNubankThirdParty = (e: ExpenseEntry) => e.source === 'NubankUltra' && e.subtractFromUltra && !e.informationalOnly;

interface PersonGroup { id: string; items: ExpenseEntry[]; total: number; recebido: number; quitado: boolean }

export function TabValoresReceber({ cycleId, entries, onUpdated }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  // Aberto/recolhido por pessoa. Enquanto o usuário não clicar: pendentes abertos, quitados recolhidos.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Tudo que tem dono é valor a receber (compras no cartão, assinaturas divididas, CFT, empréstimo...)
  const byPerson = useMemo<PersonGroup[]>(() => {
    const map: Record<string, ExpenseEntry[]> = {};
    for (const e of entries) {
      if (!e.ownerId) continue;
      (map[e.ownerId] ??= []).push(e);
    }
    return Object.entries(map)
      .map(([id, items]) => {
        const total = items.reduce((s, e) => s + e.amount, 0);
        const recebido = items.filter(e => e.received).reduce((s, e) => s + e.amount, 0);
        return { id, items, total, recebido, quitado: items.every(e => e.received) };
      })
      .sort((a, b) => b.total - a.total);
  }, [entries]);

  const pendentes = byPerson.filter(p => !p.quitado);
  const quitados = byPerson.filter(p => p.quitado);

  const grandTotal = byPerson.reduce((s, p) => s + p.total, 0);
  const grandRecebido = byPerson.reduce((s, p) => s + p.recebido, 0);
  const falta = grandTotal - grandRecebido;

  const chartData = byPerson
    .map(p => ({ name: PERSON_CFG[p.id]?.label ?? p.id, value: p.total - p.recebido, color: PERSON_CFG[p.id]?.color ?? CHART_COLORS.slate }))
    .filter(d => d.value > 0.005);

  async function setReceived(key: string, items: ExpenseEntry[], received: boolean) {
    setBusy(key);
    try {
      await Promise.all(items.map(e => api.patchEntry(cycleId, e.id, { received })));
      onUpdated();
    } catch (err: unknown) {
      alert(String(err));
    } finally {
      setBusy(null);
    }
  }

  function renderPerson(p: PersonGroup, idx: number) {
    const cfg = PERSON_CFG[p.id] ?? { label: p.id, color: CHART_COLORS.slate, emoji: '👤' };
    const allReceived = p.quitado;
    const isOpen = expanded[p.id] ?? !allReceived;
    const toggle = () => setExpanded(prev => ({ ...prev, [p.id]: !isOpen }));
    const nubank = p.items.filter(isNubankThirdParty).reduce((s, e) => s + e.amount, 0);
    // "Apenas Xus": sem os repasses de terceiros dela (sub-tag [J] Júlio, [C] Claudia...)
    const apenas = p.id === 'xus' ? p.items.filter(e => !e.subTag).reduce((s, e) => s + e.amount, 0) : null;
    const pct = p.total > 0 ? (p.recebido / p.total) * 100 : 0;
    const restante = p.total - p.recebido;

    return (
      <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + idx * 0.05 }}
        className={`card overflow-hidden break-inside-avoid mb-5 ${allReceived ? 'ring-1 ring-emerald-200' : ''}`}>
        {/* Cabeçalho: clique abre/recolhe a lista */}
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={toggle}
          onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); } }}
          className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3 cursor-pointer select-none hover:brightness-[0.97] transition"
          style={{ background: `${cfg.color}10` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg">{cfg.emoji}</span>
            <div className="min-w-0">
              <p className="font-semibold text-slate-800">{cfg.label}</p>
              <p className="text-xs text-slate-500">
                {p.items.filter(e => e.received).length}/{p.items.length} recebido(s)
                {allReceived && <span className="ml-1.5 text-emerald-600 font-semibold">✓ quitado</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            {!isOpen && (
              <span className={`mono text-sm font-bold ${allReceived ? 'text-slate-400' : 'text-emerald-700'}`}>
                {brl(allReceived ? p.total : restante)}
              </span>
            )}
            <button
              onClick={ev => { ev.stopPropagation(); void setReceived(`p${p.id}`, p.items.filter(e => !!e.received === allReceived), !allReceived); }}
              disabled={busy === `p${p.id}`}
              className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                allReceived ? 'border-slate-300 text-slate-500 hover:bg-slate-50' : 'border-emerald-400 text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              {busy === `p${p.id}` ? '…' : allReceived ? 'Desmarcar tudo' : 'Recebi tudo'}
            </button>
            <span className="text-slate-400 text-sm">{isOpen ? '▲' : '▼'}</span>
          </div>
        </div>

        <div className="h-1 bg-slate-100">
          <motion.div className="h-full bg-emerald-500" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
        </div>

        {/* Lista colapsável — mesma animação das assinaturas (aba Nubank) */}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              key="lista"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              style={{ overflow: 'hidden' }}
            >
              <div className="divide-y divide-slate-100">
                {p.items.map(e => (
                  <div key={e.id} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50 transition-colors">
                    <CheckToggle
                      checked={!!e.received}
                      onToggle={() => { void setReceived(`e${e.id}`, [e], !e.received); }}
                      busy={busy === `e${e.id}`}
                      title={e.received ? 'Recebido — desmarcar' : 'Marcar como recebido'}
                    />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm truncate ${e.received ? 'text-slate-400 line-through' : isNubankThirdParty(e) ? 'text-violet-700' : 'text-slate-700'}`}>
                        {/* Sub-tag só faz sentido na Xus: [J] = repasse do Júlio via Xus */}
                        {e.subTag && p.id === 'xus' && <span className="text-xs font-bold mr-1">[{e.subTag}]</span>}
                        {e.description}
                      </p>
                      <p className="text-xs text-slate-400">
                        {e.tag}
                        {isNubankThirdParty(e) && ' · na fatura Nubank'}
                        {e.isRecurring && ' · mensal'}
                        {e.dueDay ? ` · dia ${e.dueDay}` : ''}
                      </p>
                    </div>
                    <span className={`mono text-sm font-medium ${e.received ? 'text-slate-400' : isNubankThirdParty(e) ? 'text-violet-700' : 'text-slate-800'}`}>{brl(e.amount)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 text-sm">
                {nubank > 0.005 && Math.abs(nubank - p.total) > 0.005 && (
                  <div className="flex justify-between px-5 py-1.5 text-violet-700">
                    <span className="font-medium">Nubank</span><span className="mono font-semibold">{brl(nubank)}</span>
                  </div>
                )}
                {apenas !== null && Math.abs(apenas - p.total) > 0.005 && (
                  <div className="flex justify-between px-5 py-1.5 text-slate-600">
                    <span className="font-medium">Apenas {cfg.label}</span><span className="mono font-semibold">{brl(apenas)}</span>
                  </div>
                )}
                <div className="flex justify-between px-5 py-2 bg-slate-50">
                  <span className="font-bold text-slate-700">TOTAL</span>
                  <span className="mono font-bold text-emerald-700">{brl(p.total)}</span>
                </div>
                {p.recebido > 0.005 && !allReceived && (
                  <div className="flex justify-between px-5 py-1.5 text-xs text-amber-700">
                    <span>Falta receber</span><span className="mono font-semibold">{brl(restante)}</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  const kpis = [
    { label: 'Total a Receber', value: grandTotal,    cls: 'text-slate-800'   },
    { label: 'Já Recebido',     value: grandRecebido, cls: 'text-emerald-600' },
    { label: 'Falta Receber',   value: falta,         cls: falta > 0.005 ? 'text-amber-600' : 'text-emerald-600' },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* KPIs + donut do que falta */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {kpis.map((k, i) => (
          <motion.div key={k.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card p-4">
            <p className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-1">{k.label}</p>
            <p className={`mono text-2xl font-bold ${k.cls}`}>{brl(k.value)}</p>
            {i === 0 && <p className="text-xs text-slate-400 mt-1">{byPerson.length} pessoa(s)</p>}
          </motion.div>
        ))}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="card p-3 flex items-center gap-3">
          {chartData.length > 0 ? (
            <>
              <div style={{ width: 80, height: 80, flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} dataKey="value" innerRadius={24} outerRadius={38} paddingAngle={3} stroke="none">
                      {chartData.map((d, i) => <Cell key={i} fill={d.color} />)}
                    </Pie>
                    <Tooltip formatter={fmtBrl} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} itemStyle={tooltipItemStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">falta por pessoa</span>
                {chartData.slice(0, 4).map(d => (
                  <span key={d.name} className="text-xs text-slate-600 truncate"><span className="inline-block w-1.5 h-1.5 rounded-full mr-1" style={{ background: d.color }} />{d.name}</span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-emerald-600 font-medium px-2">🎉 Tudo recebido</p>
          )}
        </motion.div>
      </div>

      {/* Pendentes — colunas "masonry": cada card encaixa logo abaixo do anterior */}
      {pendentes.length > 0 && (
        <div className="columns-1 lg:columns-2 gap-5">
          {pendentes.map((p, idx) => renderPerson(p, idx))}
        </div>
      )}

      {/* Já recebido: quem está quitado vai para o fim da página */}
      {quitados.length > 0 && (
        <>
          <div className="flex items-center gap-3">
            <span className="text-xs text-emerald-700 uppercase tracking-wider font-semibold">✓ Já recebido</span>
            <span className="flex-1 h-px bg-emerald-200" />
            <span className="mono text-xs text-emerald-700 font-semibold">{brl(quitados.reduce((s, p) => s + p.total, 0))}</span>
          </div>
          <div className="columns-1 lg:columns-2 gap-5">
            {quitados.map((p, idx) => renderPerson(p, pendentes.length + idx))}
          </div>
        </>
      )}
    </div>
  );
}
