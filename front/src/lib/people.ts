/** Pessoas envolvidas no app (ids = ThirdPartyPerson no backend). */
export const PERSON_CFG: Record<string, { label: string; color: string; emoji: string }> = {
  xus:     { label: 'Xus',          color: '#7C3AED', emoji: '👩' },
  jaum:    { label: 'Jaum',         color: '#0891B2', emoji: '👨' },
  sogra:   { label: 'Sogra/Claudia',color: '#D97706', emoji: '👩‍🦳' },
  tia:     { label: 'Tia/Gui',      color: '#059669', emoji: '👩‍🦱' },
  geovane: { label: 'Geovane',      color: '#DB2777', emoji: '👦' },
  elvis:   { label: 'Elvis',        color: '#8B5CF6', emoji: '🎸' },
  julio:   { label: 'Júlio',        color: '#10B981', emoji: '🧔' },
  julia:   { label: 'Julia (U)',    color: '#2563EB', emoji: '👧' },
};

export const personLabel = (id: string): string => PERSON_CFG[id]?.label ?? id;

/** Mesma regra do backend (ExpenseSplitService.Halves): centavo ímpar fica comigo. */
export function splitHalves(total: number): { mine: number; theirs: number } {
  const cents = Math.round(total * 100);
  const theirs = Math.trunc(cents / 2);
  return { mine: (cents - theirs) / 100, theirs: theirs / 100 };
}
