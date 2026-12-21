import { useState, useEffect } from 'react';
import type { ExpenseEntry, SplitEntryRequest } from '../types/api';
import { api } from '../api/client';
import { EntryForm } from './EntryForm';

interface Props { cycleId: string; onClose: () => void; onSaved: () => void; }

export function AddEntryModal({ cycleId, onClose, onSaved }: Props) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const saveEntries = (entries: Partial<ExpenseEntry>[]) => save(() => api.addEntries(cycleId, entries));
  const saveSplit = (req: SplitEntryRequest) => save(() => api.addSplitEntry(cycleId, req));

  async function save(send: () => Promise<unknown>) {
    setSaving(true);
    setSaveError(null);
    try {
      await send();
      onSaved();
      onClose();
    } catch (err: unknown) {
      setSaveError(String(err));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 flex-shrink-0">
          <h2 className="font-bold text-slate-800 text-sm">Novo Lançamento</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-lg leading-none px-1">✕</button>
        </div>
        <div className="overflow-y-auto flex-1 px-5 py-4">
          {saveError && (
            <div className="mb-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-red-700 text-sm">{saveError}</div>
          )}
          <EntryForm cycleId={cycleId} saving={saving} onSave={saveEntries} onSaveSplit={saveSplit} />
        </div>
      </div>
    </div>
  );
}
