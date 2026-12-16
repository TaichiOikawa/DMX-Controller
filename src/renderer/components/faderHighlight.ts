export const faderHighlights = {
  action: { panel: 'bg-emerald-500/15 ring-emerald-400', badge: 'bg-emerald-400', label: 'Action 出力中' },
  busking: { panel: 'bg-purple-500/10 ring-purple-500/70', badge: 'bg-purple-400', label: '手動上書き中' },
  edit: { panel: 'bg-sky-500/10 ring-sky-500/70', badge: 'bg-sky-400', label: '編集対象' },
  none: { panel: 'ring-transparent', badge: '', label: '' },
};

export type FaderHighlight = keyof typeof faderHighlights;
