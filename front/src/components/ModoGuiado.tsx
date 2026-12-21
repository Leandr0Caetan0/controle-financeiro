import { useState } from 'react';
import type { ExpenseEntry, ExpenseSource, SplitEntryRequest, SubTag } from '../types/api';
import { SOURCE_COLORS, CATEGORY_COLORS, brl, parseMoney, localISODate, daysAgoISO, fmtDateBR } from '../lib/fmt';
import { PERSON_CFG, personLabel, splitHalves } from '../lib/people';

const SOURCES: { key: ExpenseSource; short: string }[] = [
  { key: 'NubankUltra',  short: 'Ultra'  },
  { key: 'AmazonCard',   short: 'Amazon' },
  { key: 'Piques',       short: 'Piques' },
  { key: 'BoletoOutros', short: 'Boleto' },
];

const PEOPLE: { id: string; label: string; hasSubPeople?: boolean }[] = [
  { id: 'eu',    label: 'Eu',       },
  { id: 'xus',   label: 'Leticia',  hasSubPeople: true   },
  { id: 'jaum',  label: 'Jaum',     },
  { id: 'sogra', label: 'Sogra',    },
  { id: 'tia',   label: 'Tia/Gui',  },
];

// Sub-tag só existe na Xus: diz para quem ela estava pagando ([J] Julio, [C] Claudia).
const XUS_SUB_PEOPLE: { id: string; label: string; tag: SubTag | null }[] = [
  { id: 'proprio', label: 'Dela própria', tag: null },
  { id: 'julio',   label: 'Julio',        tag: 'J'  },
  { id: 'claudia', label: 'Claudia',      tag: 'C'  },
  { id: 'biel',    label: 'Biel',         tag: null },
];

// Tags predefinidas agrupadas por categoria
const TAG_GROUPS: { group: string; tags: string[] }[] = [
  { group: 'Alimentação',    tags: ['Mercado', 'Alimentação', 'Farmácia', 'Higiene', 'Bebê'] },
  { group: 'Transporte',     tags: ['Transporte', 'Carro', 'Moto'] },
  { group: 'Casa & Lazer',   tags: ['Casa', 'Entretenimento', 'Beleza', 'Vestuário'] },
  { group: 'Finanças',       tags: ['Investimento', 'Parcela', 'Repasse', 'Estorno', 'Empréstimo'] },
  { group: 'Saúde',          tags: ['Saúde'] },
  { group: 'Compras',        tags: ['Compras', 'Streaming', 'Telefonia', 'Outros'] },
];

const ALL_TAGS = TAG_GROUPS.flatMap(g => g.tags);

interface Props {
  cycleId: string;
  saving: boolean;
  onSave: (entries: Partial<ExpenseEntry>[]) => void;
  onSaveSplit: (req: SplitEntryRequest) => void;
}

export function ModoGuiado({ cycleId, saving, onSave, onSaveSplit }: Props) {
  const [description, setDescription] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [source, setSource] = useState<ExpenseSource>('NubankUltra');
  const [ownerId, setOwnerId] = useState('eu');
  const [xusSubPerson, setXusSubPerson] = useState('proprio');
  const [tag, setTag] = useState('Alimentação');
  const [customTag, setCustomTag] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [subtractFromUltra, setSubtractFromUltra] = useState(false);
  const [informationalOnly, setInformationalOnly] = useState(false);
  const [installmentsStr, setInstallmentsStr] = useState(''); // nº de parcelas (vazio ou 1 = à vista)
  const [currentStr, setCurrentStr] = useState('1');         // parcela que cai neste mês
  const [date, setDate] = useState(localISODate()); // data da compra (padrão: hoje)
  const [splitting, setSplitting] = useState(false); // compra minha, dividida ao meio com alguém
  const [splitWithId, setSplitWithId] = useState<string | null>(null);

  function selectPerson(id: string) {
    setOwnerId(id);
    setSubtractFromUltra(id !== 'eu' && source === 'NubankUltra');
    if (id !== 'xus') setXusSubPerson('proprio');
    if (id !== 'eu') { setSplitting(false); setSplitWithId(null); }
  }

  function handleSelectTag(t: string) {
    setTag(t);
    setShowCustom(false);
    setCustomTag('');
  }

  function handleCustomTag(v: string) {
    setCustomTag(v);
    setTag(v);
  }

  const effectiveTag = showCustom ? (customTag.trim() || 'Geral') : (tag || 'Geral');

  // Parcelado: digita-se o total da compra; o que entra no mês é só o valor da parcela.
  const total = parseMoney(amountStr);
  const installments = installmentsStr.trim() === '' ? 1 : parseInt(installmentsStr);
  const parcelado = installments > 1;
  const current = parcelado ? parseInt(currentStr) : 1;
  const installmentsOk = installments >= 1 && current >= 1 && current <= installments;
  const amount = total === null || !installmentsOk ? null : Math.round((total / installments) * 100) / 100;

  function handleSave() {
    if (amount === null || !description.trim() || !date || !installmentsOk) return;
    if (splitting) {
      if (!splitWithId) return;
      onSaveSplit({
        description: description.trim(),
        amount, // valor cheio (da parcela, se parcelado): o backend divide e atualiza a fatura
        date,
        source,
        splitWithId,
        tag: effectiveTag,
        installmentCurrent: parcelado ? current : undefined,
        installmentTotal: parcelado ? installments : undefined,
      });
      return;
    }
    onSave([{
      description: description.trim(),
      amount,
      date,
      source,
      ownerId: ownerId === 'eu' ? undefined : ownerId,
      subTag: subTag ?? undefined,
      tag: effectiveTag,
      installmentCurrent: parcelado ? current : undefined,
      installmentTotal: parcelado ? installments : undefined,
      subtractFromUltra,
      informationalOnly,
      criticalAlert: false,
      monthCycleId: cycleId,
    }]);
  }

  const isThirdParty = ownerId !== 'eu';
  const subTag = ownerId === 'xus' ? XUS_SUB_PEOPLE.find(sp => sp.id === xusSubPerson)?.tag ?? null : null;
  const selectedPerson = PEOPLE.find(p => p.id === ownerId);
  const halves = splitting && amount !== null ? splitHalves(amount) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Fonte */}
      <div>
        <label className="block text-xs text-slate-500 mb-1.5 uppercase tracking-wider font-medium">Fonte</label>
        <div className="grid grid-cols-4 gap-2">
          {SOURCES.map(s => {
            const sc = SOURCE_COLORS[s.key];
            const active = source === s.key;
            return (
              <button key={s.key} onClick={() => { setSource(s.key); setSubtractFromUltra(ownerId !== 'eu' && s.key === 'NubankUltra'); }}
                className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                  active
                    ? `${sc.bg} ${sc.text} ${sc.border}`
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-400 hover:text-slate-700'
                }`}
              >{s.short}</button>
            );
          })}
        </div>
      </div>

      {/* Pessoa */}
      <div>
        <label className="block text-xs text-slate-500 mb-1.5 uppercase tracking-wider font-medium">Pessoa</label>
        <div className="flex flex-wrap gap-2">
          {PEOPLE.map(p => {
            const active = ownerId === p.id;
            return (
              <button key={p.id} onClick={() => selectPerson(p.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                  active
                    ? 'bg-violet-50 border-violet-400 text-violet-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-400'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {ownerId === 'xus' && (
          <div className="mt-2">
            <label className="block text-xs text-slate-400 mb-1">Pagando por quem?</label>
            <div className="flex flex-wrap gap-1.5">
              {XUS_SUB_PEOPLE.map(sp => (
                <button key={sp.id} onClick={() => setXusSubPerson(sp.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    xusSubPerson === sp.id
                      ? 'bg-violet-100 border-violet-400 text-violet-700'
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400'
                  }`}
                >{sp.label}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Dividir ao meio (só em compra minha) */}
      {!isThirdParty && (
        <div>
          <Toggle
            value={splitting}
            onChange={v => { setSplitting(v); setSplitWithId(null); setInformationalOnly(false); }}
            label="Dividir ao meio com alguém"
            activeClass="bg-sky-50 border-sky-400 text-sky-700"
          />
          {splitting && (
            <div className="mt-2">
              <label className="block text-xs text-slate-400 mb-1">Quem paga a outra metade?</label>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(PERSON_CFG).map(([id, p]) => (
                  <button key={id} onClick={() => setSplitWithId(id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      splitWithId === id
                        ? 'bg-sky-100 border-sky-400 text-sky-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400'
                    }`}
                  >{p.emoji} {p.label}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Descrição + Valor */}
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <label className="block text-xs text-slate-500 mb-1 uppercase tracking-wider font-medium">Descrição</label>
          <input value={description} onChange={e => setDescription(e.target.value)}
            placeholder="Ex: Ifood, Netflix, Uber..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-violet-400 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1 uppercase tracking-wider font-medium">{parcelado ? 'Valor total (R$)' : splitting ? 'Valor cheio (R$)' : 'Valor (R$)'}</label>
          <input value={amountStr} onChange={e => setAmountStr(e.target.value)}
            placeholder="-50 ou 34,90"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-violet-400 mono text-sm"
          />
        </div>
      </div>

      {/* Tag (dropdown) + Parcela */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-slate-500 mb-1 uppercase tracking-wider font-medium">Tag</label>

          {/* Grid de tags rápidas */}
          {!showCustom ? (
            <div className="flex flex-wrap gap-1.5">
              {ALL_TAGS.map(t => {
                const color = CATEGORY_COLORS[t] ?? '#94A3B8';
                const active = tag === t;
                return (
                  <button
                    key={t}
                    onClick={() => handleSelectTag(t)}
                    className={`px-2 py-1 rounded-md text-xs font-medium border transition-all ${
                      active
                        ? 'text-white border-transparent shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-400'
                    }`}
                    style={active ? { background: color, borderColor: color } : {}}
                  >
                    {t}
                  </button>
                );
              })}
              <button
                onClick={() => { setShowCustom(true); setCustomTag(''); }}
                className="px-2 py-1 rounded-md text-xs font-medium border border-dashed border-slate-300 text-slate-400 hover:border-violet-400 hover:text-violet-600 transition-colors"
              >
                + outra
              </button>
            </div>
          ) : (
            <div className="flex gap-2 items-center">
              <input
                autoFocus
                value={customTag}
                onChange={e => handleCustomTag(e.target.value)}
                placeholder="Digite a tag..."
                className="flex-1 bg-slate-50 border border-violet-400 rounded-lg px-3 py-2 text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-400 text-sm"
              />
              <button
                onClick={() => { setShowCustom(false); if (!customTag.trim()) setTag(ALL_TAGS[0]); }}
                className="text-xs text-slate-400 hover:text-slate-600 px-1"
              >✕</button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1 uppercase tracking-wider font-medium">Data da compra</label>
            <input type="date" value={date} max={localISODate()} onChange={e => setDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-violet-400 mono text-sm"
            />
            <div className="flex gap-1.5 mt-1.5">
              {[{ l: 'Hoje', n: 0 }, { l: 'Ontem', n: 1 }, { l: 'Anteontem', n: 2 }].map(({ l, n }) => {
                const active = date === daysAgoISO(n);
                return (
                  <button key={l} onClick={() => setDate(daysAgoISO(n))}
                    className={`px-2 py-0.5 rounded-md text-xs font-medium border transition-colors ${
                      active ? 'bg-violet-50 border-violet-400 text-violet-700' : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400'
                    }`}
                  >{l}</button>
                );
              })}
            </div>
          </div>
          <div>
          <label className="block text-xs text-slate-500 mb-1 uppercase tracking-wider font-medium">Número de parcelas</label>
          <input value={installmentsStr} onChange={e => setInstallmentsStr(e.target.value.replace(/\D/g, ''))}
            placeholder="à vista" inputMode="numeric"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-violet-400 mono text-sm"
          />
          {parcelado && (
            <label className="flex items-center gap-2 mt-1.5 text-xs text-slate-500">
              Neste mês cai a parcela
              <input value={currentStr} onChange={e => setCurrentStr(e.target.value.replace(/\D/g, ''))} inputMode="numeric"
                className="w-12 text-center bg-slate-50 border border-slate-200 rounded-md px-1.5 py-0.5 text-slate-800 mono focus:outline-none focus:ring-1 focus:ring-violet-400"
              />
              de {installments}
            </label>
          )}
          </div>
        </div>
      </div>

      {/* Toggles */}
      <div className="flex flex-wrap gap-3">
        {isThirdParty && source === 'NubankUltra' && (
          <Toggle
            value={subtractFromUltra}
            onChange={setSubtractFromUltra}
            label="Abater da Fatura Ultra"
            activeClass="bg-violet-50 border-violet-400 text-violet-700"
          />
        )}
        {!splitting && (
          <Toggle
            value={informationalOnly}
            onChange={setInformationalOnly}
            label="Apenas Informativo"
            activeClass="bg-slate-100 border-slate-400 text-slate-700"
          />
        )}
      </div>

      {/* Preview rápido */}
      {description.trim() && amountStr && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-500 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-slate-700 font-medium truncate">{description}</span>
            <span
              className="px-1.5 py-0.5 rounded text-white text-xs flex-shrink-0"
              style={{ background: CATEGORY_COLORS[effectiveTag] ?? '#94A3B8' }}
            >
              {effectiveTag}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 ml-2">
            <span className="text-slate-400 mono">{fmtDateBR(date)}</span>
            {selectedPerson && selectedPerson.id !== 'eu' && (
              <span className="bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded">@{selectedPerson.label}</span>
            )}
            <span className="mono font-semibold text-slate-800">
              {total === null ? '?' : brl(total)}
            </span>
          </div>
        </div>
      )}

      {/* Como a compra parcelada vai ser lançada */}
      {parcelado && amount !== null && (
        <div className="bg-violet-50 border border-violet-200 rounded-lg px-3 py-2 text-xs text-violet-800">
          <b className="mono">{installments}x de {brl(amount)}</b> · neste mês entra a parcela {current}/{installments}
          {!isThirdParty && !informationalOnly && ', na aba Contas'}
          {current < installments && '; as próximas entram sozinhas a cada mês novo'}
        </div>
      )}

      {/* Como a compra dividida vai ser lançada */}
      {halves && splitWithId && (
        <div className="bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 text-xs text-sky-800 flex flex-col gap-0.5">
          <span>Você paga <b className="mono">{brl(halves.mine)}</b> · {personLabel(splitWithId)} te deve <b className="mono">{brl(halves.theirs)}</b>{parcelado && ' por parcela'}</span>
          {source === 'NubankUltra' && <span className="text-sky-600">A fatura do Ultra sobe pelo valor cheio: <span className="mono">{brl(amount!)}</span></span>}
        </div>
      )}

      <button onClick={handleSave} disabled={saving || !description.trim() || amount === null || !date || (splitting && !splitWithId)}
        className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-medium rounded-lg py-2.5 transition-colors text-sm"
      >{saving ? 'Salvando…' : '📋 Salvar Lançamento'}</button>
    </div>
  );
}

function Toggle({ value, onChange, label, activeClass }: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
  activeClass: string;
}) {
  return (
    <button onClick={() => onChange(!value)}
      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${value ? activeClass : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-400'}`}
    >
      {value ? '✓' : '○'} {label}
    </button>
  );
}
