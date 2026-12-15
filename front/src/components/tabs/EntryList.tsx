import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ExpenseEntry } from '../../types/api';
import { brl, installmentLabel, parseMoney, CATEGORY_COLORS, CHART_COLORS, TAG_PREFIXES, extractTagPrefix } from '../../lib/fmt';
import { personLabel } from '../../lib/people';
import { api } from '../../api/client';

interface Props {
  cycleId: string;
  entries: ExpenseEntry[];
  accentColor: string;        // hex para a cor dos valores (ex: '#7C3AED' para Nubank)
  onUpdated: () => void;
  byTag: { name: string; value: number; color: string }[];
  tagFilter: string | null;
  onTagFilter: (tag: string | null) => void;
  total: number;
  listTitle?: string;
}

function getEffectiveTag(e: ExpenseEntry): string {
  const prefix = extractTagPrefix(e.description);
  if (prefix) return TAG_PREFIXES[prefix]!.label;
  return e.tag ?? 'Outros';
}

function getTagColor(tag: string): string {
  for (const [, cfg] of Object.entries(TAG_PREFIXES)) {
    if (cfg.label === tag) return cfg.color;
  }
  return CATEGORY_COLORS[tag] ?? CHART_COLORS.slate;
}

// Tags predefinidas para dropdown de edição
const ALL_TAGS = [
  'Mercado','Alimentação','Farmácia','Higiene','Bebê',
  'Transporte','Carro','Moto',
  'Casa','Entretenimento','Beleza','Vestuário',
  'Investimento','Parcela','Repasse','Estorno','Empréstimo',
  'Saúde','Compras','Streaming','Telefonia','Outros',
];

interface EditState {
  id: number;
  description: string;
  amount: string;
  tag: string;
  date: string;
  /** Compra dividida: amount é o valor cheio e a edição vale para as duas metades. */
  splitWithId?: string | null;
}

export function EntryList({ cycleId, entries, accentColor, onUpdated, byTag, tagFilter, onTagFilter, total, listTitle }: Props) {
  const [deleting, setDeleting] = useState<number | null>(null);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleDelete({ id, splitWithId }: ExpenseEntry) {
    const msg = splitWithId
      ? `Remover esta compra dividida? A metade de ${personLabel(splitWithId)} também sai de Valores a Receber.`
      : 'Remover este lançamento?';
    if (!confirm(msg)) return;
    setDeleting(id);
    try { await api.deleteEntry(cycleId, id); onUpdated(); }
    finally { setDeleting(null); }
  }

  function startEdit(e: ExpenseEntry) {
    setEditing({
      id: e.id,
      description: e.description,
      amount: (e.splitWithId ? e.splitTotal ?? e.amount : e.amount).toFixed(2).replace('.', ','),
      tag: e.tag ?? 'Outros',
      date: e.date,
      splitWithId: e.splitWithId,
    });
  }

  async function saveEdit() {
    if (!editing) return;
    const amount = parseMoney(editing.amount);
    if (amount === null) return;
    setSaving(true);
    try {
      await api.patchEntry(cycleId, editing.id, {
        description: editing.description,
        ...(editing.splitWithId ? { splitTotal: amount } : { amount }),
        tag: editing.tag,
        date: editing.date,
      });
      onUpdated();
      setEditing(null);
    } finally {
      setSaving(false);
    }
  }

  const filtered = entries
    .filter(e => tagFilter ? getEffectiveTag(e) === tagFilter : true)
    .sort((a, b) => {
      const diff = b.date.localeCompare(a.date);
      return diff !== 0 ? diff : b.id - a.id;
    });

  return (
    <div className="card overflow-hidden">
      {/* Cabeçalho com AnimatePresence */}
      <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
        <AnimatePresence mode="wait">
          {tagFilter ? (
            <motion.div
              key={tagFilter}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2"
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: byTag.find(d => d.name === tagFilter)?.color ?? '#94A3B8' }} />
              <span className="text-sm font-semibold text-slate-700">{tagFilter}</span>
              <span className="text-xs text-slate-400 ml-1">
                · {filtered.length} lançamentos · {brl(filtered.reduce((s, e) => s + e.amount, 0))}
              </span>
            </motion.div>
          ) : (
            <motion.span
              key="all"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
              className="text-xs text-slate-500 uppercase tracking-wider font-medium"
            >
              {listTitle ?? 'Lançamentos'} ({entries.length}) · {brl(total)}
            </motion.span>
          )}
        </AnimatePresence>
        {tagFilter && (
          <button onClick={() => onTagFilter(null)} className="text-xs text-slate-400 hover:text-slate-600 ml-2">✕</button>
        )}
      </div>

      {/* Modal de edição */}
      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="border-b border-violet-100 bg-violet-50 overflow-hidden"
          >
            <div className="px-5 py-3 flex flex-col gap-2">
              <p className="text-xs text-violet-600 font-semibold uppercase tracking-wider">Editando lançamento</p>
              {editing.splitWithId && (
                <p className="text-xs text-slate-500">Dividido com {personLabel(editing.splitWithId)}: informe o valor cheio. A metade de cada um é recalculada.</p>
              )}
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={editing.description}
                  onChange={e => setEditing(prev => prev ? { ...prev, description: e.target.value } : null)}
                  placeholder="Descrição"
                  className="col-span-2 bg-white border border-violet-300 rounded-lg px-3 py-1.5 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
                <input
                  value={editing.amount}
                  onChange={e => setEditing(prev => prev ? { ...prev, amount: e.target.value } : null)}
                  placeholder="Valor"
                  className="bg-white border border-violet-300 rounded-lg px-3 py-1.5 text-slate-800 text-sm mono focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  value={editing.date}
                  onChange={e => setEditing(prev => prev ? { ...prev, date: e.target.value } : null)}
                  className="bg-white border border-violet-300 rounded-lg px-3 py-1.5 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
                <select
                  value={editing.tag}
                  onChange={e => setEditing(prev => prev ? { ...prev, tag: e.target.value } : null)}
                  className="col-span-2 bg-white border border-violet-300 rounded-lg px-3 py-1.5 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                >
                  {ALL_TAGS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex gap-2 justify-end">
                <button onClick={() => setEditing(null)} className="text-xs text-slate-500 hover:text-slate-700 px-3 py-1.5 border border-slate-200 rounded-lg bg-white">Cancelar</button>
                <button onClick={() => { void saveEdit(); }} disabled={saving}
                  className="text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50 px-4 py-1.5 rounded-lg transition-colors"
                >{saving ? 'Salvando…' : '✓ Salvar'}</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lista */}
      <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
        <AnimatePresence mode="popLayout">
          {filtered.map(e => {
            const prefix = extractTagPrefix(e.description);
            const tagColor = getTagColor(getEffectiveTag(e));
            const isEditing = editing?.id === e.id;
            return (
              <motion.div
                key={e.id}
                layout
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className={`flex items-center justify-between px-5 py-2.5 transition-colors group ${isEditing ? 'bg-violet-50' : 'hover:bg-slate-50'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: tagColor }} />
                  <div className="min-w-0">
                    <p className="text-sm text-slate-800 truncate">
                      {prefix && <span className="text-xs font-bold mr-1" style={{ color: tagColor }}>{prefix}</span>}
                      {prefix ? e.description.slice(prefix.length).trim() : e.description}
                    </p>
                    <p className="text-xs text-slate-400">
                      {e.date} · {e.tag}
                      {installmentLabel(e) && ` · parcela ${installmentLabel(e)}`}
                      {e.splitWithId && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-medium">
                          pagando metade · ÷2 com {personLabel(e.splitWithId)}{e.splitTotal != null && ` · ${e.installmentTotal ? 'parcela cheia' : 'total'} ${brl(e.splitTotal)}`}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0 ml-3">
                  <span className="mono text-sm font-medium mr-2" style={{ color: accentColor }}>{brl(e.amount)}</span>
                  {/* Editar */}
                  <button
                    onClick={() => isEditing ? setEditing(null) : startEdit(e)}
                    className={`opacity-0 group-hover:opacity-100 transition-all p-1 rounded ${isEditing ? 'opacity-100 text-violet-600' : 'text-slate-300 hover:text-violet-500'}`}
                    title="Editar"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                  {/* Excluir */}
                  <button
                    onClick={() => { void handleDelete(e); }}
                    disabled={deleting === e.id}
                    className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all p-1 rounded"
                    title="Remover"
                  >
                    {deleting === e.id ? '…' : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                      </svg>
                    )}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
