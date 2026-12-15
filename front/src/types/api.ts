// Tipos espelhando o JSON da API (.NET): camelCase, enums como string, DateOnly como "YYYY-MM-DD".

export type IncomeCategory = 'Clt' | 'Cft' | 'Ferias' | 'Ppr' | 'Outros';
export type Recurrence = 'Mensal' | 'Pontual';
export type ExpenseSource = 'NubankUltra' | 'AmazonCard' | 'Piques' | 'BoletoOutros';
export type SubTag = 'J' | 'U' | 'C';
export type ReconciliationStatus = 'Exata' | 'Arredondamento' | 'Divergente';

export interface ThirdPartyPerson {
  id: string;
  name: string;
  relationship?: string;
  defaultDueDay?: number | null;
  isRecurring?: boolean;
}

export interface IncomeItem {
  id: number;
  title: string;
  category: IncomeCategory;
  amount: number;
  recurrence: Recurrence;
  receivedDay?: number | null;
  /** Valor normal da receita recorrente, usado ao criar o próximo mês. */
  defaultAmount?: number | null;
  monthCycleId: string;
}

export interface FixedObligation {
  id: number;
  title: string;
  amount: number;
  fullInvoiceAmount?: number | null;
  splitPeople?: number | null;
  dueDay: number;
  source: ExpenseSource;
  category: string;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  subtractFromUltraInvoice: boolean;
  criticalAlert: boolean;
  includeInMyAccounts: boolean;
  /** Assinatura no cartão: cobrada. Demais contas: paga. */
  paid: boolean;
  /** Contador de contrato (ex: Aluguel 09/12): não some depois da última parcela. */
  isContract?: boolean;
  monthCycleId: string;
}

export interface ExpenseEntry {
  id: number;
  description: string;
  amount: number;
  date: string;
  dueDay?: number | null;
  source: ExpenseSource;
  ownerId?: string | null;
  owner?: ThirdPartyPerson | null;
  subTag?: SubTag | null;
  tag: string;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  subtractFromUltra: boolean;
  informationalOnly: boolean;
  criticalAlert: boolean;
  /** Copiado automaticamente para o próximo mês. */
  isRecurring?: boolean;
  /** Valor a receber já recebido. */
  received?: boolean;
  /** Parcela minha fora dos cartões já paga (aba Contas). */
  paid?: boolean;
  /** Compra dividida ao meio: liga a minha metade à da outra pessoa. */
  splitGroupId?: string | null;
  /** Valor cheio da compra dividida (amount é só a metade). */
  splitTotal?: number | null;
  /** Na minha metade: quem paga a outra. */
  splitWithId?: string | null;
  monthCycleId: string;
}

export interface MonthCycle {
  id: string;
  label: string;
  referencePeriod: string;
  ultraInvoiceTotal: number;
  emergencyReserveTarget: number;
  ultraInvoicePaid?: boolean;
  amazonInvoicePaid?: boolean;
  reserveSaved?: boolean;
  incomeItems: IncomeItem[];
  fixedObligations: FixedObligation[];
  expenseEntries: ExpenseEntry[];
}

export interface UltraReconciliationResult {
  faturaTotal: number;
  totalAssinaturas: number;
  totalTerceiros: number;
  totalMeusGastos: number;
  diferenca: number;
  status: ReconciliationStatus;
}

export interface ThirdPartySummaryResult {
  totalGeral: number;
  totalApenasProprio: number;
  totalNubank: number;
  totalNaoNubank: number;
  informationalItems: ExpenseEntry[];
}

export interface MonthSummaryResult {
  totalReceitas: number;
  totalObrigacoesFixas: number;
  totalGastosPorFonte: number;
  reservaEmergencia: number;
  saldoLivreDoMes: number;
  gastosPorFonte: Record<string, number>;
}

export interface CycleSummaryDto {
  id: string;
  label: string;
  referencePeriod: string;
  ultraInvoiceTotal: number;
  totalReceitas: number;
  totalObrigacoes: number;
  totalGastos: number;
  saldoLivre: number;
  reconciliationStatus: ReconciliationStatus;
}

export interface CycleDetailDto {
  cycle: MonthCycle;
  summary: MonthSummaryResult;
  reconciliation: UltraReconciliationResult;
  thirdParty: ThirdPartySummaryResult;
}

export interface UpdateCycleRequest {
  ultraInvoiceTotal: number;
  emergencyReserveTarget: number;
  incomes?: IncomeItem[] | null;
  obligations?: FixedObligation[] | null;
}

/** Compra dividida ao meio. amount = valor cheio. */
export interface SplitEntryRequest {
  description: string;
  amount: number;
  date: string;
  source: ExpenseSource;
  splitWithId: string;
  tag?: string;
  installmentCurrent?: number;
  installmentTotal?: number;
}

export interface PatchEntryRequest {
  /** Só em compra dividida: novo valor cheio. */
  splitTotal?: number;
  paid?: boolean;
  description?: string;
  amount?: number;
  date?: string;
  dueDay?: number;
  source?: ExpenseSource;
  ownerId?: string;
  subTag?: SubTag;
  tag?: string;
  installmentCurrent?: number;
  installmentTotal?: number;
  subtractFromUltra?: boolean;
  informationalOnly?: boolean;
  criticalAlert?: boolean;
  isRecurring?: boolean;
  received?: boolean;
}

export interface PatchCycleRequest {
  ultraInvoiceTotal?: number;
  emergencyReserveTarget?: number;
  ultraInvoicePaid?: boolean;
  amazonInvoicePaid?: boolean;
  reserveSaved?: boolean;
}

export type NewIncome = Omit<IncomeItem, 'id' | 'monthCycleId'>;
export type PatchIncomeRequest = Partial<NewIncome>;

export type NewObligation = Omit<FixedObligation, 'id' | 'monthCycleId' | 'paid'>;
export type PatchObligationRequest = Partial<Omit<FixedObligation, 'id' | 'monthCycleId'>>;
