import { motion } from 'framer-motion';

interface Props {
  checked: boolean;
  onToggle: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** Cor do estado marcado (classe Tailwind de fundo/borda). */
  tone?: 'emerald' | 'violet' | 'blue';
  title?: string;
}

const TONES = {
  emerald: 'bg-emerald-500 border-emerald-500',
  violet:  'bg-violet-500 border-violet-500',
  blue:    'bg-blue-500 border-blue-500',
};

/** Checkbox redondo animado: usado para "pago" (Contas) e "recebido" (Valores a Receber). */
export function CheckToggle({ checked, onToggle, busy, disabled, tone = 'emerald', title }: Props) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy || disabled}
      title={title}
      aria-pressed={checked}
      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
        checked ? TONES[tone] : 'bg-white border-slate-300 hover:border-slate-500'
      } ${busy ? 'opacity-50 cursor-wait' : ''} ${disabled ? 'cursor-default' : ''}`}
    >
      {checked && (
        <motion.svg
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </motion.svg>
      )}
    </button>
  );
}
