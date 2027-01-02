/**
 * プロジェクトのファイル操作（新規/開く/保存）。
 *
 * ProjectBar のボタンとアプリメニューの双方から呼べるよう、未保存確認やエラー表示を
 * ここに一元化する。破棄確認は main が文書交換直前に行う。
 */

import type { MissingFile } from '../shared/ipc';
import { useDmxStore } from './store';

/**
 * Project 読込後の共通処理。失敗を通知し、参照ファイル（音声）の欠損があれば
 * まとめて再リンクできるモーダル（フォルダ自動マッチ＋行ごとの個別選択）を開く。
 */
function afterLoadProject(r: { ok: boolean; error?: string; missingFiles?: MissingFile[] }): void {
  if (r.error) {
    alert(`読込に失敗しました: ${r.error}`);
    return;
  }
  if (r.ok && r.missingFiles && r.missingFiles.length > 0) {
    useDmxStore.getState().setMissingFiles(r.missingFiles);
  }
}

/** 新規プロジェクト（未保存なら確認）。 */
export function fileNewProject(): void {
  window.dmx.newProject();
}

/** プロジェクトを開く（未保存なら確認）。 */
export async function fileOpenProject(): Promise<void> {
  afterLoadProject(await window.dmx.loadProject());
}

/**
 * OS から渡されたファイル（.dmxproj のダブルクリック / D&D）を開く。
 * main が控えているパスを 1 件取り出し、通常の「開く」と同じ未保存確認・欠損検知を通す。
 */
export async function fileOpenPendingProject(): Promise<void> {
  const filePath = await window.dmx.consumePendingOpenFile();
  if (!filePath) return;
  afterLoadProject(await window.dmx.loadProjectFromPath(filePath));
}

/**
 * 参照ファイル（音声）の存在確認を行い、欠損があれば一括再リンクモーダルを開く。
 * すべて揃っていれば、その旨を通知する。メニュー「ファイルを再リンク」から呼ぶ。
 */
export async function fileRelinkAudio(): Promise<void> {
  const missing = await window.dmx.checkMissingFiles();
  if (missing.length === 0) {
    alert('すべての音声ファイルが見つかりました。');
    return;
  }
  useDmxStore.getState().setMissingFiles(missing);
}

/** 名前を付けて保存（常に保存ダイアログ）。 */
export async function fileSaveProjectAs(): Promise<void> {
  const r = await window.dmx.saveProject();
  if (r.error) alert(`保存に失敗しました: ${r.error}`);
}

/** 上書き保存（パス未確定なら保存ダイアログにフォールバック）。 */
export async function fileSaveProjectOverwrite(): Promise<void> {
  const r = await window.dmx.saveProjectOverwrite();
  if (r.error) alert(`保存に失敗しました: ${r.error}`);
}

/** 指定 Show を .dmxshow として書き出す。 */
export async function fileExportShow(showId: string): Promise<void> {
  const r = await window.dmx.exportShow(showId);
  if (r.error) alert(`書き出しに失敗しました: ${r.error}`);
}

/** 指定 Show の CUE 歌詞をテキスト（歌詞シート）として書き出す。 */
export async function fileExportLyrics(showId: string): Promise<void> {
  const r = await window.dmx.exportLyrics(showId);
  if (r.error) alert(`歌詞の書き出しに失敗しました: ${r.error}`);
}

/**
 * .dmxshow を選んで解析し、成功すればパッチモーダルを開く。
 * 実際の取り込みはモーダル確定時に行う（ここでは Project を変更しない）。
 */
export async function fileImportShow(): Promise<void> {
  const r = await window.dmx.pickShowFile();
  if (r.error) {
    alert(`読み込みに失敗しました: ${r.error}`);
    return;
  }
  if (r.ok && r.payload) useDmxStore.getState().setShowImport(r.payload);
}
