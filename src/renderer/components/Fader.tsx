/**
 * 単一フェーダー = 1 DMX チャンネル（§5.1, 1:1）。
 * 縦スライダー + ch 番号 + 数値表示/直接入力 + クリア(X)。
 *
 */

import { Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { InlineText } from './InlineText';

import { faderHighlights, type FaderHighlight } from './faderHighlight';

interface FaderProps {
  /** 0-511 のチャンネル番号 */
  ch: number;
  /** フェーダー位置 0-255 */
  value: number;
  /** エンジンの最終出力 0-255。 */
  output: number;
  /** ライブ上書き中か。 */
  busking: boolean;
  highlight: FaderHighlight;
  clearable: boolean;
  /** X ボタンで実行する操作の説明。 */
  clearTitle: string;
  /** Show 未読込（解放中）か。busking 概念を持たず、X は「値を 0 に」リセット。 */
  released?: boolean;
  /** ch ラベル（任意）。 */
  label?: string;
  /** ラベル編集可（EDIT モード）。 */
  editable: boolean;
  onChange: (value: number) => void;
  /** X 押下: キャプチャ解除＋値クリア（CUE ch なら CUE から ch を削除） */
  onClear: () => void;
  /** 編集用の X と手動上書き解除が同じ ch にある場合の解除操作。 */
  onReleaseOverride?: () => void;
  /** ラベル変更（空文字で削除）。 */
  onLabelChange: (label: string) => void;
}

export function Fader({
  ch,
  value,
  output,
  busking,
  highlight,
  clearable,
  clearTitle,
  released,
  label,
  editable,
  onChange,
  onClear,
  onReleaseOverride,
  onLabelChange,
}: FaderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const pct = (value / 255) * 100;
  const outPct = (output / 255) * 100;
  const diverged = output !== value;
  const style = faderHighlights[highlight];
  const showOverrideMarker = busking && highlight !== 'busking';

  const commitDraft = () => {
    const n = Math.max(0, Math.min(255, Math.round(Number(draft))));
    if (Number.isFinite(n)) onChange(n);
    setEditing(false);
  };

  return (
    <div
      className={`flex h-full min-h-0 w-12 shrink-0 flex-col items-center gap-1 rounded-md py-1 ring-1 transition-colors ${
        style.panel
      }`}
    >
      <button
        type="button"
        onClick={() => onChange(value)}
        disabled={released}
        className={`relative w-8 rounded text-center text-[10px] font-mono transition-colors ${
          highlight !== 'none' ? style.badge + ' font-bold text-neutral-900' : 'text-neutral-500 enabled:hover:bg-neutral-800 enabled:hover:text-neutral-300'
        }`}
        title={[`CH${ch + 1}`, style.label, showOverrideMarker && faderHighlights.busking.label].filter(Boolean).join(' · ')}
      >
        {ch + 1}
        {showOverrideMarker && (
          <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-purple-500 ring-1 ring-neutral-900" />
        )}
      </button>

      {/* ch ラベル（高さ固定でフェーダーの縦位置を揃える） */}
      <div className="flex h-3 w-11 items-center justify-center">
        <InlineText
          value={label ?? ''}
          placeholder="＋名前"
          editable={editable}
          onCommit={onLabelChange}
          className="block w-11 truncate px-0.5 text-center text-[9px] text-neutral-400"
          title={label ? `CH${ch + 1}: ${label}` : `CH${ch + 1} のラベルを編集`}
        />
      </div>

      {/* スライダー領域。高さはパネルに追従（min-h でつぶれ過ぎを防ぐ）。 */}
      <div className="relative min-h-12 w-8 flex-1">
        {/* 実出力バー（右端） */}
        <div className="absolute inset-y-0 right-0 w-1 rounded bg-neutral-800">
          <div
            className={`absolute bottom-0 w-full rounded ${diverged ? 'bg-amber-400' : 'bg-emerald-500'}`}
            style={{ height: `${outPct}%` }}
          />
        </div>

        {/* フェーダーのトラック（見た目のみ。操作は上に重ねた透明な range が受ける） */}
        <div className="absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-neutral-700">
          <div
            className="absolute bottom-0 w-full rounded-full bg-sky-600"
            style={{ height: `${pct}%` }}
          />
        </div>

        <input
          type="range"
          min={0}
          max={255}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="fader-vertical absolute inset-y-0 left-1/2 -translate-x-1/2 cursor-pointer"
        />
      </div>

      {editing ? (
        <input
          autoFocus
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-10 rounded bg-neutral-800 text-center text-[11px] font-mono text-neutral-100 outline-none ring-1 ring-sky-500"
        />
      ) : (
        <button
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
          className="w-10 rounded text-center text-[11px] font-mono text-neutral-200 hover:bg-neutral-800"
          title="クリックで直接入力"
        >
          {value}
        </button>
      )}

      <div className="flex gap-0.5">
        <button
          type="button"
          onClick={onClear}
          disabled={!clearable}
          className={`flex h-5 w-5 items-center justify-center rounded text-xs ${
            clearable
              ? 'bg-neutral-800 text-neutral-300 hover:bg-red-900/60 hover:text-red-200'
              : 'text-neutral-700'
          }`}
          title={clearable ? clearTitle : '—'}
          aria-label={`CH${ch + 1} ${clearTitle}`}
        >
          <X size={13} />
        </button>
        {onReleaseOverride && (
          <button
            type="button"
            onClick={onReleaseOverride}
            className="flex h-5 w-5 items-center justify-center rounded bg-purple-900/60 text-purple-300 hover:bg-purple-800"
            title="手動上書きを解除"
            aria-label={`CH${ch + 1} 手動上書きを解除`}
          >
            <Undo2 size={13} />
          </button>
        )}
      </div>
    </div>
  );
}
