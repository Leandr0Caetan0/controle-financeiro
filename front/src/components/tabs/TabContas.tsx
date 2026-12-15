import { useMemo, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { CycleDetailDto, ExpenseEntry, FixedObligation, ExpenseSource, NewObligation, PatchCycleRequest } from '../../types/api';
import { api } from '../../api/client';
import { brl, isMyInstallment, parseMoney } from '../../lib/fmt';
import { personLabel } from '../../lib/people';
import { CheckToggle } from './CheckToggle';

interface Props { detail: CycleDetailDto; onUpdated: () => void }

/** Dia de vencimento das faturas dos cartões. */
const NUBANK_DUE_DAY = 9;
const AMAZON_DUE_DAY = 10;

const PencilIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" />
  </svg>
);

/** O ciclo selecionado é o mês corrente? (só aí faz sentido falar em "atrasada") */
function isCurrentMonth(referencePeriod: string): boolean {
  const now = new Date();
  const [y, m] = referencePeriod.split('-').map(Number);
  return y === now.getFullYear() && m === now.getMonth() + 1;
}

// ── Valor editável inline ────────────────────────────────────────────────────
function EditableAmount({ value, onSave, className, pencil }: { value: number; onSave: (v: number) => Promise<void>; className?: string; pencil?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    const v = parseMoney(input);
    if (v === null || v === value) { setEditing(false); return; }
    setSaving(true);
    try { await onSave(v); } finally { setSaving(false); setEditing(false); }
  }

  if (editing) {
    return (
      <input
        autoFocus value={input} disabled={saving}
        onChange={e => setInput(e.target.value)}
        onBlur={() => { void save(); }}
        onKeyDown={e => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(false); }}
        className="mono w-24 text-right text-sm bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-slate-400"
      />
    );
  }
  const startEdit = () => { setInput(value.toFixed(2).replace('.', ',')); setEditing(true); };
  return (
    <span className="inline-flex items-center gap-1.5">
      {pencil && (
        <button onClick={startEdit} title="Editar valor" className="text-slate-400 hover:text-slate-700 transition-colors">
          <PencilIcon />
        </button>
      )}
      <button
        onClick={startEdit}
        title="Clique para editar o valor"
        className={`mono text-sm font-semibold hover:underline decoration-dotted ${className ?? ''}`}
      >
        {brl(value)}
      </button>
    </span>
  );
}

// ── Formulário de nova conta ────────────────────────────────────────────────
type Kind = 'fixa' | 'boleto' | 'assinatura' | 'amazon';
const KIND_CFG: Record<Kind, { label: string; source: ExpenseSource; category: string }> = {
  fixa:       { label: 'Conta fixa (Pix/dinheiro)', source: 'Piques',       category: 'Moradia'   },
  boleto:     { label: 'Boleto',                    source: 'BoletoOutros', category: 'Moradia'   },
  assinatura: { label: 'Assinatura no Nubank',      source: 'NubankUltra',  category: 'Streaming' },
  amazon:     { label: 'Parcela no cartão Amazon',  source: 'AmazonCard',   category: 'Compras'   },
};

function NewObligationForm({ cycleId, onDone }: { cycleId: string; onDone: (saved: boolean) => void }) {
  const [kind, setKind] = useState<Kind>('boleto');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('10');
  const [category, setCategory] = useState('');
  const [split, setSplit] = useState('1');
  const [instCur, setInstCur] = useState('');
  const [instTotal, setInstTotal] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    const full = parseMoney(amount || '0');
    const day = parseInt(dueDay, 10);
    const splitN = Math.max(1, parseInt(split, 10) || 1);
    if (!title.trim()) { setErr('Informe o nome da conta.'); return; }
    if (full === null) { setErr('Valor inválido.'); return; }
    if (isNaN(day) || day < 1 || day > 31) { setErr('Dia de vencimento inválido.'); return; }

    const cfg = KIND_CFG[kind];
    const isSub = kind === 'assinatura';
    const cur = instCur ? parseInt(instCur, 10) : null;
    const tot = instTotal ? parseInt(instTotal, 10) : null;
    const obl: NewObligation = {
      title: title.trim(),
      amount: isSub ? Math.round((full / splitN) * 100) / 100 : full,
      fullInvoiceAmount: isSub ? full : null,
      splitPeople: isSub && splitN > 1 ? splitN : null,
      dueDay: day,
      source: cfg.source,
      category: category.trim() || cfg.category,
      installmentCurrent: cur,
      installmentTotal: tot,
      subtractFromUltraInvoice: isSub,
      criticalAlert: false,
      includeInMyAccounts: true,
      isContract: false,
    };
    setSaving(true);
    try { await api.addObligation(cycleId, obl); onDone(true); }
    catch (e: unknown) { setErr(String(e)); }
    finally { setSaving(false); }
  }

  const input = 'bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300';
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
      <div className="px-5 py-4 bg-rose-50/60 border-b border-rose-100 grid grid-cols-2 md:grid-cols-6 gap-2.5 items-end">
        <label className="col-span-2 flex flex-col gap-1 text-xs text-slate-500">Tipo
          <select value={kind} onChange={e => setKind(e.target.value as Kind)} className={input}>
            {Object.entries(KIND_CFG).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
          </select>
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-xs text-slate-500">Nome
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Seg. Obra — Venc. 14" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">{kind === 'assinatura' ? 'Valor cheio (R$)' : 'Valor (R$)'}
          <input value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" className={`${input} mono`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">Dia venc.
          <input value={dueDay} onChange={e => setDueDay(e.target.value)} className={`${input} mono`} />
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-xs text-slate-500">Categoria
          <input value={category} onChange={e => setCategory(e.target.value)} placeholder={KIND_CFG[kind].category} className={input} />
        </label>
        {kind === 'assinatura' ? (
          <label className="flex flex-col gap-1 text-xs text-slate-500">Dividir por
            <input value={split} onChange={e => setSplit(e.target.value)} className={`${input} mono`} />
          </label>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs text-slate-500">Parcela atual
              <input value={instCur} onChange={e => setInstCur(e.target.value)} placeholder="—" className={`${input} mono`} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-500">De (total)
              <input value={instTotal} onChange={e => setInstTotal(e.target.value)} placeholder="—" className={`${input} mono`} />
            </label>
          </>
        )}
        <div className="col-span-2 md:col-span-1 flex gap-2 justify-end">
          <button onClick={() => onDone(false)} className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700">Cancelar</button>
          <button onClick={() => { void submit(); }} disabled={saving} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-50">
            {saving ? 'Salvando…' : 'Adicionar'}
          </button>
        </div>
        {err && <p className="col-span-2 md:col-span-6 text-xs text-red-600">{err}</p>}
      </div>
    </motion.div>
  );
}

// ── Aba ──────────────────────────────────────────────────────────────────────
export function TabContas({ detail, onUpdated }: Props) {
  const { cycle, summary } = detail;
  const [busy, setBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  // Faturas dos cartões abrem/recolhem pelo cabeçalho (começam recolhidas, como as assinaturas)
  const [openCards, setOpenCards] = useState<Record<'nubank' | 'amazon', boolean>>({ nubank: false, amazon: false });
  const toggleCard = (k: 'nubank' | 'amazon') => setOpenCards(prev => ({ ...prev, [k]: !prev[k] }));
  const currentMonth = isCurrentMonth(cycle.referencePeriod);
  const today = new Date().getDate();

  const minhas = useMemo(
    () => cycle.fixedObligations.filter(o => o.includeInMyAccounts).sort((a, b) => a.dueDay - b.dueDay),
    [cycle.fixedObligations],
  );
  const nubankObl = minhas.filter(o => o.source === 'NubankUltra');
  const amazonObl = minhas.filter(o => o.source === 'AmazonCard');
  const fixasObl  = minhas.filter(o => o.source !== 'NubankUltra' && o.source !== 'AmazonCard');

  // Compras parceladas: contas do mês, fora das listas de gastos
  const parcelas = useMemo(() => cycle.expenseEntries.filter(isMyInstallment), [cycle.expenseEntries]);
  const parcNubank = parcelas.filter(e => e.source === 'NubankUltra');
  const parcAmazon = parcelas.filter(e => e.source === 'AmazonCard');
  const parcAvulsas = parcelas.filter(e => e.source !== 'NubankUltra' && e.source !== 'AmazonCard');

  const gastos = summary.gastosPorFonte; // já vem sem as parcelas
  const gastosNubank = gastos['NubankUltra'] ?? 0;
  const gastosAmazon = gastos['AmazonCard'] ?? 0;
  const gastosPiques = (gastos['Piques'] ?? 0) + (gastos['BoletoOutros'] ?? 0);

  const sum = (list: { amount: number }[]) => list.reduce((s, o) => s + o.amount, 0);
  const totalNubank = gastosNubank + sum(nubankObl) + sum(parcNubank);
  const totalAmazon = gastosAmazon + sum(amazonObl) + sum(parcAmazon);
  const reserva = cycle.emergencyReserveTarget;

  const total = summary.totalObrigacoesFixas + summary.totalGastosPorFonte + summary.reservaEmergencia;
  const pago =
    (cycle.reserveSaved ? reserva : 0) +
    (cycle.ultraInvoicePaid ? totalNubank : 0) +
    (cycle.amazonInvoicePaid ? totalAmazon : 0) +
    sum(fixasObl.filter(o => o.paid)) +
    sum(parcAvulsas.filter(e => e.paid)) +
    gastosPiques; // dinheiro/Pix já saiu do bolso
  const falta = total - pago;

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    try { await fn(); onUpdated(); }
    catch (e: unknown) { alert(String(e)); }
    finally { setBusy(null); }
  }
  const patchCycle = (key: string, patch: PatchCycleRequest) => run(key, () => api.patchCycle(cycle.id, patch));
  const togglePaid = (o: FixedObligation) => run(`o${o.id}`, () => api.patchObligation(cycle.id, o.id, { paid: !o.paid }));
  const saveAmount = (o: FixedObligation) => async (v: number) => {
    // Assinatura dividida: o valor editado é a minha parte; o cheio acompanha.
    const patch = o.fullInvoiceAmount != null && o.splitPeople
      ? { amount: v, fullInvoiceAmount: Math.round(v * o.splitPeople * 100) / 100 }
      : o.fullInvoiceAmount != null ? { amount: v, fullInvoiceAmount: v } : { amount: v };
    await api.patchObligation(cycle.id, o.id, patch);
    onUpdated();
  };
  const saveParcela = (e: ExpenseEntry) => async (v: number) => {
    // Dividida: o valor editado é a minha metade; o cheio acompanha.
    await api.patchEntry(cycle.id, e.id, e.splitWithId ? { splitTotal: Math.round(v * 200) / 100 } : { amount: v });
    onUpdated();
  };
  function removeParcela(e: ExpenseEntry) {
    const outra = e.splitWithId ? ` A metade de ${personLabel(e.splitWithId)} também sai de Valores a Receber.` : '';
    if (!confirm(`Remover a compra parcelada "${e.description}" deste mês?${outra}`)) return;
    void run(`pd${e.id}`, () => api.deleteEntry(cycle.id, e.id));
  }
  function remove(o: FixedObligation) {
    if (!confirm(`Remover "${o.title}" deste mês?`)) return;
    void run(`d${o.id}`, () => api.deleteObligation(cycle.id, o.id));
  }
  function toggleCharged(o: FixedObligation) {
    if (o.paid && !confirm(`Desfazer a cobrança de "${o.title}"? O valor sai da fatura.`)) return;
    void run(`o${o.id}`, () => o.paid ? api.unregisterObligation(cycle.id, o.id) : api.registerObligation(cycle.id, o.id));
  }

  const row = 'flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50 transition-colors group';
  const installment = (o: Pick<FixedObligation, 'installmentCurrent' | 'installmentTotal' | 'isContract'>) => {
    if (o.installmentCurrent == null || o.installmentTotal == null) return null;
    const vencido = o.isContract && o.installmentCurrent > o.installmentTotal;
    return (
      <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${vencido ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}>
        {vencido
          ? 'contrato vencido — renovar'
          : o.isContract
            ? `Contrato: ${String(o.installmentCurrent).padStart(2, '0')}/${String(o.installmentTotal).padStart(2, '0')}`
            : `${o.installmentCurrent}/${o.installmentTotal}`}
      </span>
    );
  };

  const groupHeader = (title: string, subtitle: string, value: number, checked: boolean, onToggle: () => void, key: 'nubank' | 'amazon', tone: 'violet' | 'blue') => (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={openCards[key]}
      onClick={() => toggleCard(key)}
      onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleCard(key); } }}
      className={`flex items-center gap-3 px-5 py-3 ${tone === 'violet' ? 'bg-violet-50/70 hover:bg-violet-100/70' : 'bg-blue-50/70 hover:bg-blue-100/70'} border-y border-slate-100 cursor-pointer select-none transition-colors`}
    >
      {/* o check marca a fatura como paga sem abrir/recolher a lista */}
      <span onClick={ev => ev.stopPropagation()} onKeyDown={ev => ev.stopPropagation()}>
        <CheckToggle checked={checked} onToggle={onToggle} busy={busy === key} tone={tone} title={checked ? 'Fatura paga — desmarcar' : 'Marcar fatura como paga'} />
      </span>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold ${tone === 'violet' ? 'text-violet-800' : 'text-blue-800'} ${checked ? 'line-through opacity-60' : ''}`}>{title}</p>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
      <span className={`mono text-sm font-bold ${tone === 'violet' ? 'text-violet-700' : 'text-blue-700'}`}>{brl(value)}</span>
      <span className="text-slate-400 text-sm">{openCards[key] ? '▲' : '▼'}</span>
    </div>
  );

  /** Lista colapsável — mesma animação das assinaturas (aba Nubank) e de Valores a Receber. */
  const collapsible = (open: boolean, children: ReactNode) => (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="lista"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.25, ease: 'easeInOut' }}
          style={{ overflow: 'hidden' }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );

  function renderFixa(o: FixedObligation) {
    const atrasada = currentMonth && !o.paid && o.dueDay < today;
    return (
      <div key={o.id} className={`${row} ${atrasada ? 'bg-amber-50' : ''}`}>
        <CheckToggle checked={o.paid} onToggle={() => { void togglePaid(o); }} busy={busy === `o${o.id}`} title={o.paid ? 'Paga — desmarcar' : 'Marcar como paga'} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className={`text-sm ${o.paid ? 'text-slate-400 line-through' : o.criticalAlert ? 'text-red-700 font-medium' : 'text-slate-700'}`}>{o.title}</p>
            {installment(o)}
            {atrasada && <span className="text-xs bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded font-semibold">ATRASADA</span>}
          </div>
          <p className="text-xs text-slate-400">Venc. dia {o.dueDay} · {o.category} · {o.source === 'Piques' ? 'Pix/dinheiro' : 'Boleto'}</p>
        </div>
        <button onClick={() => remove(o)} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all" title="Remover"><TrashIcon /></button>
        <EditableAmount value={o.amount} onSave={saveAmount(o)} pencil={o.source === 'BoletoOutros'} className={o.paid ? 'text-slate-400' : 'text-slate-800'} />
      </div>
    );
  }

  /** Compra parcelada. Nos cartões quem é paga é a fatura; em Piques/Boleto a própria parcela tem check. */
  function renderParcela(e: ExpenseEntry, tone: 'violet' | 'blue' | 'slate') {
    const avulsa = tone === 'slate';
    const dia = e.dueDay ?? Number(e.date.slice(8, 10));
    const atrasada = avulsa && currentMonth && !e.paid && dia < today;
    const color = avulsa ? (e.paid ? 'text-slate-400' : 'text-slate-700') : tone === 'violet' ? 'text-violet-700' : 'text-blue-700';
    return (
      <div key={`e${e.id}`} className={`${row} ${atrasada ? 'bg-amber-50' : ''}`}>
        {avulsa
          ? <CheckToggle checked={!!e.paid} onToggle={() => { void run(`e${e.id}`, () => api.patchEntry(cycle.id, e.id, { paid: !e.paid })); }} busy={busy === `e${e.id}`} title={e.paid ? 'Paga — desmarcar' : 'Marcar como paga'} />
          : <span className="w-6" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className={`text-sm ${color} ${avulsa && e.paid ? 'line-through' : ''}`}>{e.description}</p>
            {installment(e)}
            {atrasada && <span className="text-xs bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded font-semibold">ATRASADA</span>}
          </div>
          <p className="text-xs text-slate-400">
            {avulsa && `Venc. dia ${dia} · `}{e.tag}
            {avulsa && ` · ${e.source === 'Piques' ? 'Pix/dinheiro' : 'Boleto'}`}
            {e.splitWithId && ` · pagando metade, ÷2 com ${personLabel(e.splitWithId)}`}
            {e.splitTotal != null && ` · parcela cheia ${brl(e.splitTotal)}`}
          </p>
        </div>
        <button onClick={() => removeParcela(e)} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all" title="Remover"><TrashIcon /></button>
        <EditableAmount value={e.amount} onSave={saveParcela(e)} className={color} />
      </div>
    );
  }

  function renderNubank() {
    return (
      <div key="renderNubank">
      {groupHeader(
        'Fatura Nubank Ultra', `meus gastos + parcelas + minha parte das assinaturas · vence dia ${String(NUBANK_DUE_DAY).padStart(2, '0')}`,
        totalNubank, !!cycle.ultraInvoicePaid,
        () => { void patchCycle('nubank', { ultraInvoicePaid: !cycle.ultraInvoicePaid }); }, 'nubank', 'violet',
      )}
      {collapsible(openCards.nubank,
      <div className="divide-y divide-slate-100">
        <div className={row}>
          <span className="w-6" />
          <p className="flex-1 text-sm text-violet-700">Gastos ULTRA</p>
          <span className="mono text-sm font-semibold text-violet-700">{brl(gastosNubank)}</span>
        </div>
        {parcNubank.map(e => renderParcela(e, 'violet'))}
        {nubankObl.map(o => (
          <div key={o.id} className={row}>
            <span className="w-6" />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-violet-700">{o.title}</p>
              <p className="text-xs text-slate-400">
                Cobra dia {o.dueDay}
                {o.fullInvoiceAmount != null && o.fullInvoiceAmount !== o.amount && ` · cheio ${brl(o.fullInvoiceAmount)}`}
                {o.splitPeople && o.splitPeople > 1 && ` ÷${o.splitPeople}`}
              </p>
            </div>
            <button
              onClick={() => toggleCharged(o)}
              disabled={busy === `o${o.id}`}
              title={o.paid ? 'Cobrada na fatura — clique para desfazer' : 'Registrar cobrança na fatura'}
              className={`text-xs px-2 py-0.5 rounded font-semibold border transition-colors ${
                o.paid ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100' : 'bg-white border-violet-300 text-violet-700 hover:bg-violet-50'
              }`}
            >
              {busy === `o${o.id}` ? '…' : o.paid ? '✅ cobrada' : '⚡ registrar'}
            </button>
            <button onClick={() => remove(o)} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all" title="Remover"><TrashIcon /></button>
            <EditableAmount value={o.amount} onSave={saveAmount(o)} className="text-violet-700" />
          </div>
        ))}
      </div>,
      )}
      </div>
    );
  }

  function renderAmazon() {
    return (
      <div key="renderAmazon">
      {groupHeader(
        'Fatura Amazon', `gastos + parcelas · vence dia ${AMAZON_DUE_DAY}`,
        totalAmazon, !!cycle.amazonInvoicePaid,
        () => { void patchCycle('amazon', { amazonInvoicePaid: !cycle.amazonInvoicePaid }); }, 'amazon', 'blue',
      )}
      {collapsible(openCards.amazon,
      <div className="divide-y divide-slate-100">
        <div className={row}>
          <span className="w-6" />
          <p className="flex-1 text-sm text-blue-700">Gastos Amazon</p>
          <span className="mono text-sm font-semibold text-blue-700">{brl(gastosAmazon)}</span>
        </div>
        {parcAmazon.map(e => renderParcela(e, 'blue'))}
        {amazonObl.map(o => (
          <div key={o.id} className={row}>
            <span className="w-6" />
            <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
              <p className="text-sm text-blue-700 font-medium">{o.title}</p>
              {installment(o)}
            </div>
            <button onClick={() => remove(o)} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all" title="Remover"><TrashIcon /></button>
            <EditableAmount value={o.amount} onSave={saveAmount(o)} className="text-blue-700" />
          </div>
        ))}
      </div>,
      )}
      </div>
    );
  }

  // Ordem por dia de pagamento. Os cartões entram no dia em que a fatura vence;
  // no mesmo dia, a fatura do cartão vem antes das contas avulsas (ex: Amazon antes do Aluguel).
  const blocks = [
    ...fixasObl.map(o => ({ day: o.dueDay, rank: 1, title: o.title, render: () => renderFixa(o) })),
    ...parcAvulsas.map(e => ({ day: e.dueDay ?? Number(e.date.slice(8, 10)), rank: 1, title: e.description, render: () => renderParcela(e, 'slate') })),
    { day: NUBANK_DUE_DAY, rank: 0, title: 'Nubank', render: renderNubank },
    { day: AMAZON_DUE_DAY, rank: 0, title: 'Amazon', render: renderAmazon },
  ].sort((x, y) => x.day - y.day || x.rank - y.rank || x.title.localeCompare(y.title));

  const kpis = [
    { label: 'Total de Contas', value: total, cls: 'text-slate-800' },
    { label: 'Já Pago',         value: pago,  cls: 'text-emerald-600' },
    { label: 'Falta Pagar',     value: falta, cls: falta > 0.005 ? 'text-rose-600' : 'text-emerald-600' },
    { label: 'Resto (Saldo)',   value: summary.saldoLivreDoMes, cls: summary.saldoLivreDoMes < 0 ? 'text-red-600' : 'text-blue-600' },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((k, i) => (
          <motion.div key={k.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card p-4">
            <p className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-1">{k.label}</p>
            <p className={`mono text-2xl font-bold ${k.cls}`}>{brl(k.value)}</p>
          </motion.div>
        ))}
      </div>

      {/* Barra de progresso */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="card p-4">
        <div className="flex justify-between text-xs text-slate-500 mb-2">
          <span>Progresso de pagamento</span>
          <span className="mono">{total > 0 ? Math.round((pago / total) * 100) : 0}%</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
          <motion.div className="h-full bg-emerald-500 rounded-full" initial={{ width: 0 }} animate={{ width: `${total > 0 ? Math.min(100, (pago / total) * 100) : 0}%` }} transition={{ duration: 0.6 }} />
        </div>
      </motion.div>

      {/* Lista */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Contas do mês</span>
          <button onClick={() => setShowForm(v => !v)} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50">
            {showForm ? '✕ Fechar' : '+ Conta'}
          </button>
        </div>
        <AnimatePresence>
          {showForm && <NewObligationForm cycleId={cycle.id} onDone={saved => { setShowForm(false); if (saved) onUpdated(); }} />}
        </AnimatePresence>

        {/* Reserva */}
        <div className={`${row} bg-slate-800/95 hover:bg-slate-800`}>
          <CheckToggle checked={!!cycle.reserveSaved} onToggle={() => { void patchCycle('reserva', { reserveSaved: !cycle.reserveSaved }); }} busy={busy === 'reserva'} title="Reserva separada?" />
          <p className={`flex-1 text-sm font-semibold text-white ${cycle.reserveSaved ? 'line-through opacity-60' : ''}`}>Reserva de Emergência</p>
          <span className="mono text-sm font-bold text-white">{brl(reserva)}</span>
        </div>

        {/* Contas e faturas, por dia de pagamento */}
        <div className="divide-y divide-slate-100">
          {blocks.map(bl => bl.render())}
        </div>

        {/* Dinheiro / Piques */}
        <div className={`${row} border-t border-slate-100`}>
          <CheckToggle checked disabled onToggle={() => undefined} title="Dinheiro/Pix já saiu do bolso" />
          <div className="flex-1">
            <p className="text-sm text-amber-700">Gastos Dinheiro / Piques</p>
            <p className="text-xs text-slate-400">já pagos no ato</p>
          </div>
          <span className="mono text-sm font-semibold text-amber-700">{brl(gastosPiques)}</span>
        </div>

        {/* Totais */}
        <div className="border-t-2 border-slate-200">
          <div className="flex justify-between px-5 py-2.5 bg-slate-50">
            <span className="text-sm font-bold text-slate-700">TOTAL</span>
            <span className="mono text-sm font-bold text-slate-800">{brl(total)}</span>
          </div>
          <div className="flex justify-between px-5 py-2.5">
            <span className="text-sm font-bold text-slate-700">RESTO</span>
            <span className={`mono text-sm font-bold ${summary.saldoLivreDoMes < 0 ? 'text-red-600' : 'text-blue-600'}`}>{brl(summary.saldoLivreDoMes)}</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
