import type {
  CycleSummaryDto,
  CycleDetailDto,
  UpdateCycleRequest,
  ExpenseEntry,
  PatchEntryRequest,
  SplitEntryRequest,
  PatchCycleRequest,
  IncomeItem,
  NewIncome,
  PatchIncomeRequest,
  FixedObligation,
  NewObligation,
  PatchObligationRequest,
} from '../types/api';

// Em desenvolvimento com proxy Vite: usa '/api' (proxied para localhost:5148)
// Em produção (Vercel etc): define VITE_API_URL=https://sua-api.com (SEM /api no final;
// o sufixo /api é adicionado aqui, pois as rotas do backend são /api/...)
const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '');
export const BASE = RAW_API_URL ? `${RAW_API_URL}/api` : '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  if (res.status === 204) return undefined as T;
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return
  return (await res.json()) as T;
}

export const api = {
  getCycles: (): Promise<CycleSummaryDto[]> =>
    request<CycleSummaryDto[]>('/cycles'),

  getCycle: (id: string): Promise<CycleDetailDto> =>
    request<CycleDetailDto>(`/cycles/${id}`),

  updateCycle: (id: string, data: UpdateCycleRequest): Promise<unknown> =>
    request<unknown>(`/cycles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  createNext: (id: string): Promise<{ id: string; label: string }> =>
    request<{ id: string; label: string }>(`/cycles/${id}/next`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  addEntries: (cycleId: string, entries: Partial<ExpenseEntry>[]): Promise<ExpenseEntry[]> =>
    request<ExpenseEntry[]>(`/cycles/${cycleId}/entries`, {
      method: 'POST',
      body: JSON.stringify(entries),
    }),

  addSplitEntry: (cycleId: string, req: SplitEntryRequest): Promise<unknown> =>
    request<unknown>(`/cycles/${cycleId}/entries/split`, {
      method: 'POST',
      body: JSON.stringify(req),
    }),

  patchEntry: (cycleId: string, entryId: number, patch: PatchEntryRequest): Promise<ExpenseEntry> =>
    request<ExpenseEntry>(`/cycles/${cycleId}/entries/${entryId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteEntry: (cycleId: string, entryId: number): Promise<void> =>
    request<void>(`/cycles/${cycleId}/entries/${entryId}`, {
      method: 'DELETE',
    }),

  patchCycle: (id: string, patch: PatchCycleRequest): Promise<unknown> =>
    request<unknown>(`/cycles/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  addIncome: (cycleId: string, income: NewIncome): Promise<IncomeItem> =>
    request<IncomeItem>(`/cycles/${cycleId}/incomes`, { method: 'POST', body: JSON.stringify(income) }),

  patchIncome: (cycleId: string, incomeId: number, patch: PatchIncomeRequest): Promise<IncomeItem> =>
    request<IncomeItem>(`/cycles/${cycleId}/incomes/${incomeId}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deleteIncome: (cycleId: string, incomeId: number): Promise<void> =>
    request<void>(`/cycles/${cycleId}/incomes/${incomeId}`, { method: 'DELETE' }),

  addObligation: (cycleId: string, obl: NewObligation): Promise<FixedObligation> =>
    request<FixedObligation>(`/cycles/${cycleId}/obligations`, { method: 'POST', body: JSON.stringify(obl) }),

  patchObligation: (cycleId: string, oblId: number, patch: PatchObligationRequest): Promise<FixedObligation> =>
    request<FixedObligation>(`/cycles/${cycleId}/obligations/${oblId}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deleteObligation: (cycleId: string, oblId: number): Promise<void> =>
    request<void>(`/cycles/${cycleId}/obligations/${oblId}`, { method: 'DELETE' }),

  unregisterObligation: (cycleId: string, oblId: number): Promise<{ newUltraInvoiceTotal: number }> =>
    request(`/cycles/${cycleId}/obligations/${oblId}/unregister`, { method: 'POST', body: JSON.stringify({}) }),

  registerObligation: (cycleId: string, oblId: number): Promise<{ entryId: number; description: string; amount: number; newUltraInvoiceTotal: number }> =>
    request(`/cycles/${cycleId}/obligations/${oblId}/register`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
