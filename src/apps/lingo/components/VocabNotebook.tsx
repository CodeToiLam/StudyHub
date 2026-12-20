import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Headphones,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { HardClauseRecord, StudyStats, VocabItem, VoiceChoice } from '../types';
import { pronounceWordQuick } from '../utils/audioEngine';

interface VocabNotebookProps {
  vocabList: VocabItem[];
  hardClauses: HardClauseRecord[];
  activeVoice: VoiceChoice;
  stats: StudyStats;
  onAddVocabItem: (item: Omit<VocabItem, 'id' | 'addedAt' | 'mastered'>) => void;
  onToggleMastered: (id: string) => void;
  onDeleteVocab: (id: string) => void;
  onDeleteHardClause: (id: string) => void;
  onPracticeHardClauses: (clauses: HardClauseRecord[]) => void;
  onToast: (msg: string) => void;
}

export const VocabNotebook: React.FC<VocabNotebookProps> = ({
  vocabList,
  hardClauses,
  activeVoice,
  stats,
  onAddVocabItem,
  onToggleMastered,
  onDeleteVocab,
  onDeleteHardClause,
  onPracticeHardClauses,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'vocab' | 'clauses'>('vocab');
  const [flashcardMode, setFlashcardMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  const [newWord, setNewWord] = useState('');
  const [newPhonetic, setNewPhonetic] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);

  const reviewCards = useMemo(() => {
    const unmastered = vocabList.filter((v) => !v.mastered);
    return unmastered.length > 0 ? unmastered : vocabList;
  }, [vocabList]);

  const currentCard = reviewCards[cardIndex % Math.max(1, reviewCards.length)];
  const masteredCount = vocabList.filter((v) => v.mastered).length;
  const avgAccuracy =
    stats.checkedSentences > 0
      ? Math.round(stats.totalAccuracySum / stats.checkedSentences)
      : 0;

  const handleLookupWord = async () => {
    const clean = newWord.trim();
    if (!clean) {
      onToast('Nhập từ Tiếng Anh trước khi tra nhanh.');
      return;
    }
    setIsLookingUp(true);
    try {
      const res = await fetch('/api/vocab/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Không tra được từ lúc này.');
      if (data.phonetic) setNewPhonetic(data.phonetic);
      if (data.meaningVi) setNewMeaning(data.meaningVi);
      if (data.example) setNewExample(data.example);
      onToast(`Đã điền nghĩa cho "${clean}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không tra được từ tự động.');
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleCreateVocab = (e: React.FormEvent) => {
    e.preventDefault();
    const word = newWord.trim();
    const meaning = newMeaning.trim();
    if (!word) {
      onToast('Vui lòng nhập từ Tiếng Anh.');
      return;
    }
    onAddVocabItem({
      word,
      phonetic: newPhonetic.trim() || undefined,
      meaningVi: meaning || 'Chưa ghi nghĩa (bấm để bổ sung)',
      example: newExample.trim() || undefined,
      sourceLesson: 'Thêm thủ công',
    });
    setNewWord('');
    setNewPhonetic('');
    setNewMeaning('');
    setNewExample('');
  };

  const handleCopyAllClauses = () => {
    if (!hardClauses.length) return;
    const text = hardClauses.map((c, idx) => `${idx + 1}. ${c.text}`).join('\n');
    navigator.clipboard
      ?.writeText(text)
      .then(() => onToast(`Đã sao chép ${hardClauses.length} câu khó vào Clipboard`))
      .catch(() => onToast('Không thể truy cập Clipboard.'));
  };

  return (
    <div className="space-y-6">
      {/* Header & Real Study Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Sổ từ vựng & Câu khó cần ôn
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <span>{vocabList.length} từ đã lưu ({masteredCount} đã thuộc)</span>
            <span aria-hidden="true">·</span>
            <span>{hardClauses.length} câu khó</span>
            <span aria-hidden="true">·</span>
            <span>{stats.checkedSentences} lượt kiểm tra chính tả</span>
            {stats.checkedSentences > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Chính xác TB {avgAccuracy}%</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Chuyển mục từ vựng hoặc câu khó"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'vocab'}
              onClick={() => setSubTab('vocab')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                subTab === 'vocab'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Sổ từ vựng ({vocabList.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'clauses'}
              onClick={() => setSubTab('clauses')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                subTab === 'clauses'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Câu khó ({hardClauses.length})
            </button>
          </div>

          {subTab === 'vocab' && vocabList.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFlashcardMode((v) => !v);
                setCardFlipped(false);
                setCardIndex(0);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                flashcardMode
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              {flashcardMode ? 'Thoát Flashcard' : 'Ôn Flashcard'}
            </button>
          )}
        </div>
      </div>

      {subTab === 'vocab' ? (
        <div className="space-y-5">
          {/* Interactive Flashcard Practice */}
          {flashcardMode && currentCard && (
            <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span>
                  Thẻ {(cardIndex % reviewCards.length) + 1}/{reviewCards.length}
                </span>
                <span>{currentCard.mastered ? 'Đã thuộc' : 'Đang ôn'}</span>
              </div>

              <div className="my-6 space-y-2">
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
                  {currentCard.word}
                </div>
                {currentCard.phonetic && (
                  <div className="font-mono text-sm text-slate-500 dark:text-slate-400">
                    {currentCard.phonetic}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void pronounceWordQuick(currentCard.word, activeVoice, 0.9)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Nghe phát âm
                </button>
              </div>

              {cardFlipped ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-left dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {currentCard.meaningVi}
                  </p>
                  {currentCard.example && (
                    <p className="mt-1.5 text-xs italic text-slate-600 dark:text-slate-400">
                      “{currentCard.example}”
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCardFlipped(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Lật xem nghĩa & ví dụ
                </button>
              )}

              <div className="mt-5 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCardFlipped(false);
                    setCardIndex((i) => (i + 1) % reviewCards.length);
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cần ôn lại · Thẻ tiếp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!currentCard.mastered) onToggleMastered(currentCard.id);
                    setCardFlipped(false);
                    setCardIndex((i) => (i + 1) % Math.max(1, reviewCards.length));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Đánh dấu đã thuộc
                </button>
              </div>
            </div>
          )}

          {/* Add New Word Form */}
          <form
            onSubmit={handleCreateVocab}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="mb-3 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Thêm từ mới vào sổ tay
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="flex gap-1.5 md:col-span-4">
                <input
                  type="text"
                  aria-label="Từ Tiếng Anh mới"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="Từ vựng (VD: resilient)"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={isLookingUp}
                  onClick={handleLookupWord}
                  title="Tự động điền phiên âm, nghĩa tiếng Việt và ví dụ"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {isLookingUp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Tra nhanh
                </button>
              </div>

              <div className="md:col-span-2">
                <input
                  type="text"
                  aria-label="Phiên âm IPA"
                  value={newPhonetic}
                  onChange={(e) => setNewPhonetic(e.target.value)}
                  placeholder="IPA (/.../)"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="md:col-span-4">
                <input
                  type="text"
                  aria-label="Nghĩa tiếng Việt"
                  value={newMeaning}
                  onChange={(e) => setNewMeaning(e.target.value)}
                  placeholder="Nghĩa tiếng Việt..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold whitespace-nowrap text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Lưu từ
                </button>
              </div>
            </div>
            <div className="mt-2.5">
              <input
                type="text"
                aria-label="Câu ví dụ"
                value={newExample}
                onChange={(e) => setNewExample(e.target.value)}
                placeholder="Câu ví dụ (không bắt buộc)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
            </div>
          </form>

          {/* Saved Vocabulary List */}
          {vocabList.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Sổ từ vựng đang trống.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Khi kiểm tra chép chính tả, bạn có thể bấm trực tiếp vào từ viết sai hoặc thiếu để lưu nhanh vào đây.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {vocabList.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Nghe phát âm từ ${item.word}`}
                        onClick={() => void pronounceWordQuick(item.word, activeVoice, 0.9)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                        {item.word}
                      </span>
                      {item.phonetic && (
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {item.phonetic}
                        </span>
                      )}
                      {item.sourceLesson && (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          · {item.sourceLesson}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200">{item.meaningVi}</p>
                    {item.example && (
                      <p className="text-xs italic text-slate-500 dark:text-slate-400">
                        “{item.example}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleMastered(item.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                        item.mastered
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {item.mastered ? '✓ Đã thuộc' : 'Đánh dấu thuộc'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa từ ${item.word}`}
                      onClick={() => onDeleteVocab(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {hardClauses.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tổng hợp các câu bạn đã đánh dấu khó (phím S) hoặc đạt dưới 85% chính xác khi chép.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAllClauses}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Sao chép tất cả
                </button>
                <button
                  type="button"
                  onClick={() => onPracticeHardClauses(hardClauses)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                  Luyện nghe bộ câu khó này
                </button>
              </div>
            </div>
          )}

          {hardClauses.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Chưa có câu khó nào được lưu.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Trong Phòng nghe, nhấn phím S hoặc nút Câu khó để lưu những câu nghe chưa rõ vào đây.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {hardClauses.map((clause) => (
                <div key={clause.id} className="flex items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                      {clause.text}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span>{clause.lessonTitle}</span>
                      {clause.accuracyPct !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Lần gần nhất: {clause.accuracyPct}%</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Nghe lại câu khó này"
                      onClick={() => void pronounceWordQuick(clause.text, activeVoice, 0.85)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Xóa khỏi câu khó"
                      onClick={() => onDeleteHardClause(clause.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
