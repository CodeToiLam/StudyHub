import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  Keyboard,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipBack,
  SkipForward,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type {
  DictationCheckResult,
  SplitMode,
  TextSegment,
  VoiceChoice,
} from '../types';
import { BUILTIN_VOICES } from '../data/lessons';
import {
  DICTATION_CONFIG,
  SPEED_STEPS,
  type TargetHintWord,
  buildProgressiveHint,
  evaluateDictation,
  formatTime,
  getCurrentTargetHintWord,
  getNextPlayableIndex,
  parsePassage,
  parseSrtToPlainText,
  splitTextIntoSubChunks,
} from '../utils/dictationEngine';
import {
  cancelWebSpeech,
  clearPrefetchQueue,
  clearTtsCache,
  countCachedSegments,
  fetchAudioWithFallback,
  getBrowserEnglishVoices,
  prefetchSegmentAudio,
  preloadLessonAudio,
  pronounceWordQuick,
  resolveVoiceChoice,
  speakViaWebSpeech,
} from '../utils/audioEngine';
import {
  type UserPreferences,
  loadPassageProgress,
  savePassageProgress,
} from '../utils/storage';

interface DictationStudioProps {
  isActive?: boolean;
  lessonTitle: string;
  rawText: string;
  onChangePassage: (title: string, text: string) => void;
  onSaveAsCustomLesson: (title: string, text: string) => void;
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onAddVocabWord: (word: string, contextSentence: string, sourceLesson: string) => void;
  onToggleHardClauseGlobal: (text: string, lessonTitle: string, isNowStarred: boolean, accuracyPct?: number) => void;
  onRecordDictationCheck: (accuracyPct: number) => void;
  editRequestTick: number;
  onToast: (msg: string) => void;
}

const PAUSE_OPTIONS = [
  { value: 0, label: 'Nghỉ viết: 0s (Liên tục)' },
  { value: 2, label: 'Nghỉ viết: 2 giây' },
  { value: 3, label: 'Nghỉ viết: 3 giây' },
  { value: 5, label: 'Nghỉ viết: 5 giây' },
  { value: 8, label: 'Nghỉ viết: 8 giây' },
  { value: -1, label: 'Tự dừng chờ viết xong' },
];

const WORD_HINT_DURATION_MS = 5000;

const SPLIT_OPTIONS: { value: SplitMode; label: string }[] = [
  { value: 'clause', label: 'Tách cụm ngắn' },
  { value: 'sentence', label: 'Tách theo câu' },
  { value: 'line', label: 'Tách theo dòng' },
];

export const DictationStudio: React.FC<DictationStudioProps> = ({
  isActive = true,
  lessonTitle,
  rawText,
  onChangePassage,
  onSaveAsCustomLesson,
  prefs,
  onUpdatePrefs,
  onAddVocabWord,
  onToggleHardClauseGlobal,
  onRecordDictationCheck,
  editRequestTick,
  onToast,
}) => {
  const parsed = useMemo(() => parsePassage(rawText, prefs.splitMode), [rawText, prefs.splitMode]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [starredSet, setStarredSet] = useState<Set<number>>(() => new Set());
  const [onlyStarredMode, setOnlyStarredMode] = useState(false);
  const [accuracyBySeg, setAccuracyBySeg] = useState<Record<number, number>>({});

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [waitingForNext, setWaitingForNext] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    'Sẵn sàng luyện nghe · Phím Space để phát, R nghe lại, B che chữ, 2 gợi ý mờ từ đang viết',
  );
  const [subElapsedBase, setSubElapsedBase] = useState(0);

  const [blurredHint, setBlurredHint] = useState<
    (TargetHintWord & { expiresAt: number; remainingMs: number }) | null
  >(null);
  const blurredHintTimeoutRef = useRef<number | null>(null);
  const blurredHintIntervalRef = useRef<number | null>(null);
  const [hintWordCount, setHintWordCount] = useState(0);
  const hintWordCountRef = useRef(0);
  const [dictationInput, setDictationInput] = useState('');
  const dictationInputRef = useRef('');
  const [dictationResult, setDictationResult] = useState<DictationCheckResult | null>(null);

  const [isEditingText, setIsEditingText] = useState(false);
  const [draftTitle, setDraftTitle] = useState(lessonTitle);
  const [draftText, setDraftText] = useState(rawText);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [seekPreviewText, setSeekPreviewText] = useState<string | null>(null);
  const [draggingSliderVal, setDraggingSliderVal] = useState<number | null>(null);

  const [browserVoices, setBrowserVoices] = useState<VoiceChoice[]>([]);
  const [preloadState, setPreloadState] = useState<{
    running: boolean;
    done: number;
    total: number;
    failed: number;
    errorMsg?: string;
  }>({ running: false, done: 0, total: 0, failed: 0 });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAbortRef = useRef<AbortController | null>(null);
  const prevContentHashRef = useRef<string | null>(null);
  const clearCachePromiseRef = useRef<Promise<void> | null>(null);
  const sessionIdRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());
  const activeSegRef = useRef<HTMLSpanElement | null>(null);
  const dictInputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stateRef = useRef({
    segments: parsed.segments,
    currentIndex,
    isPlaying,
    isPaused,
    waitingForNext,
    onlyStarredMode,
    starredSet,
    prefs,
    voice: resolveVoiceChoice(prefs.voiceId, browserVoices),
    lessonTitle,
    accuracyBySeg,
  });

  const activeVoice = useMemo(
    () => resolveVoiceChoice(prefs.voiceId, browserVoices),
    [prefs.voiceId, browserVoices],
  );

  useEffect(() => {
    stateRef.current = {
      segments: parsed.segments,
      currentIndex,
      isPlaying,
      isPaused,
      waitingForNext,
      onlyStarredMode,
      starredSet,
      prefs,
      voice: activeVoice,
      lessonTitle,
      accuracyBySeg,
    };
  }, [
    parsed.segments,
    currentIndex,
    isPlaying,
    isPaused,
    waitingForNext,
    onlyStarredMode,
    starredSet,
    prefs,
    activeVoice,
    lessonTitle,
    accuracyBySeg,
  ]);

  // Load browser speech synthesis voices
  useEffect(() => {
    const syncVoices = () => setBrowserVoices(getBrowserEnglishVoices());
    syncVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = syncVoices;
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  const cancelPreload = useCallback(() => {
    preloadAbortRef.current?.abort();
    preloadAbortRef.current = null;
    clearPrefetchQueue();
    setPreloadState((prev) => ({ ...prev, running: false }));
  }, []);

  const startPreloadLesson = useCallback(
    async (startIdx?: number, silent = false) => {
      const segs = stateRef.current.segments;
      const voice = stateRef.current.voice;
      if (!segs.length || voice.engine === 'webspeech') return;

      const texts = segs.map((s) => s.text);
      const alreadyCached = countCachedSegments(texts, voice);
      if (alreadyCached >= texts.length) {
        setPreloadState({ running: false, done: texts.length, total: texts.length, failed: 0 });
        if (!silent) onToast(`Cả bài đã sẵn sàng (${texts.length}/${texts.length} câu).`);
        return;
      }

      if (preloadAbortRef.current) {
        if (silent) return;
        preloadAbortRef.current.abort();
      }

      clearPrefetchQueue();
      const controller = new AbortController();
      preloadAbortRef.current = controller;
      setPreloadState({ running: true, done: alreadyCached, total: texts.length, failed: 0, errorMsg: undefined });
      if (!silent) {
        onToast(`Đang tải sẵn giọng đọc cho ${texts.length} câu...`);
      }

      const result = await (async () => {
        if (clearCachePromiseRef.current) {
          await clearCachePromiseRef.current;
          if (controller.signal.aborted) return { done: 0, failed: 0, fatalError: undefined };
        }
        return preloadLessonAudio(
          texts,
          voice,
          startIdx ?? stateRef.current.currentIndex,
          (done, total, failed) => {
            if (controller.signal.aborted) return;
            setPreloadState({ running: true, done, total, failed });
          },
          controller.signal,
        );
      })();

      if (preloadAbortRef.current === controller) {
        preloadAbortRef.current = null;
      }
      if (controller.signal.aborted) return;

      const finalCached = countCachedSegments(texts, voice);
      setPreloadState({
        running: false,
        done: finalCached,
        total: texts.length,
        failed: result.failed,
        errorMsg: result.fatalError,
      });
      if (result.fatalError) {
        onToast(result.fatalError);
      } else if (!silent) {
        if (result.failed > 0) {
          onToast(`Đã tải ${finalCached}/${texts.length} câu (${result.failed} câu lỗi tạm thời).`);
        } else {
          onToast(`Đã tải sẵn cả bài (${finalCached}/${texts.length} câu) — phát & lặp tức thì!`);
        }
      }
    },
    [onToast],
  );

  // Auto-delete old lesson audio from RAM and disk (.cache/tts/) when switching to a different lesson.
  useEffect(() => {
    preloadAbortRef.current?.abort();
    preloadAbortRef.current = null;
    clearPrefetchQueue();

    const prevHash = prevContentHashRef.current;
    prevContentHashRef.current = parsed.contentHash;
    const isLessonChanged = prevHash !== null && prevHash !== parsed.contentHash;

    if (isLessonChanged) {
      const clearPromise = clearTtsCache().finally(() => {
        if (clearCachePromiseRef.current === clearPromise) {
          clearCachePromiseRef.current = null;
        }
      });
      clearCachePromiseRef.current = clearPromise;
      setPreloadState({
        running: false,
        done: activeVoice.engine === 'webspeech' ? parsed.segments.length : 0,
        total: parsed.segments.length,
        failed: 0,
      });
    } else {
      const texts = parsed.segments.map((s) => s.text);
      const cached =
        activeVoice.engine === 'webspeech' ? texts.length : countCachedSegments(texts, activeVoice);
      setPreloadState({ running: false, done: cached, total: texts.length, failed: 0 });
    }

    return () => {
      preloadAbortRef.current?.abort();
      preloadAbortRef.current = null;
    };
  }, [parsed.contentHash, parsed.segments, activeVoice]);

  // Preload current + upcoming segments on lesson/index/voice change so Play starts immediately.
  useEffect(() => {
    if (!isActive || activeVoice.engine === 'webspeech' || !parsed.segments.length || preloadState.running) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (clearCachePromiseRef.current) {
        await clearCachePromiseRef.current;
      }
      if (cancelled || preloadAbortRef.current) return;
      for (let offset = 0; offset <= DICTATION_CONFIG.prefetchCount; offset++) {
        const seg = parsed.segments[currentIndex + offset];
        if (seg) {
          prefetchSegmentAudio(seg.text, activeVoice);
        }
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isActive, parsed.contentHash, parsed.segments, currentIndex, activeVoice, preloadState.running]);

  useEffect(() => {
    dictationInputRef.current = dictationInput;
  }, [dictationInput]);

  const clearBlurredWordHint = useCallback(() => {
    if (blurredHintTimeoutRef.current !== null) {
      window.clearTimeout(blurredHintTimeoutRef.current);
      blurredHintTimeoutRef.current = null;
    }
    if (blurredHintIntervalRef.current !== null) {
      window.clearInterval(blurredHintIntervalRef.current);
      blurredHintIntervalRef.current = null;
    }
    setBlurredHint(null);
  }, []);

  // Create persistent audio element once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;
    return () => {
      sessionIdRef.current++;
      timersRef.current.forEach((id) => {
        window.clearTimeout(id);
        window.clearInterval(id);
      });
      timersRef.current.clear();
      if (blurredHintTimeoutRef.current !== null) {
        window.clearTimeout(blurredHintTimeoutRef.current);
      }
      if (blurredHintIntervalRef.current !== null) {
        window.clearInterval(blurredHintIntervalRef.current);
      }
      audio.pause();
      cancelWebSpeech();
    };
  }, []);

  // Sync draft editor when external lesson changes
  useEffect(() => {
    setDraftTitle(lessonTitle);
    setDraftText(rawText);
  }, [lessonTitle, rawText]);

  // Trigger edit mode when user clicks top-bar "Dán bài mới"
  useEffect(() => {
    if (editRequestTick > 0) {
      setIsEditingText(true);
      setDraftTitle(lessonTitle);
      setDraftText(rawText);
    }
  }, [editRequestTick, lessonTitle, rawText]);

  // Restore saved progress whenever passage hash changes
  useEffect(() => {
    const prog = loadPassageProgress(parsed.contentHash, parsed.segments.length);
    setCurrentIndex(prog.currentIndex);
    setStarredSet(new Set(prog.starred));
    setOnlyStarredMode(false);
    setAccuracyBySeg({});
    setDictationInput('');
    setDictationResult(null);
    setHintWordCount(0);
    setSubElapsedBase(0);
  }, [parsed.contentHash, parsed.segments.length]);

  // Persist progress per passage hash
  useEffect(() => {
    if (parsed.segments.length === 0) return;
    savePassageProgress(parsed.contentHash, {
      currentIndex: Math.min(currentIndex, parsed.segments.length - 1),
      starred: Array.from(starredSet),
    });
  }, [parsed.contentHash, parsed.segments.length, currentIndex, starredSet]);

  // Reset per-segment dictation state when switching sentence
  useEffect(() => {
    hintWordCountRef.current = 0;
    setHintWordCount(0);
    clearBlurredWordHint();
    setDictationInput('');
    setDictationResult(null);
    setSubElapsedBase(0);
    if (activeSegRef.current && !isEditingText) {
      activeSegRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [clearBlurredWordHint, currentIndex, isEditingText]);

  const clearSessionTimers = useCallback(() => {
    timersRef.current.forEach((id) => {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    timersRef.current.clear();
  }, []);

  const cancelPlaybackAudio = useCallback(() => {
    sessionIdRef.current++;
    clearSessionTimers();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    cancelWebSpeech();
  }, [clearSessionTimers]);

  const sleepCancellable = useCallback(
    (ms: number, sessionId: number, onTick?: (remainingSec: number) => void) =>
      new Promise<boolean>((resolve) => {
        if (ms <= 0) {
          resolve(sessionIdRef.current === sessionId);
          return;
        }
        const start = Date.now();
        let intervalId: number | null = null;
        if (onTick) {
          onTick(Math.ceil(ms / 1000));
          intervalId = window.setInterval(() => {
            if (sessionIdRef.current !== sessionId) {
              if (intervalId !== null) {
                window.clearInterval(intervalId);
                timersRef.current.delete(intervalId);
              }
              return;
            }
            const rem = Math.max(0, Math.ceil((ms - (Date.now() - start)) / 1000));
            onTick(rem);
          }, 250);
          timersRef.current.add(intervalId);
        }
        const timeoutId = window.setTimeout(() => {
          timersRef.current.delete(timeoutId);
          if (intervalId !== null) {
            window.clearInterval(intervalId);
            timersRef.current.delete(intervalId);
          }
          resolve(sessionIdRef.current === sessionId);
        }, ms);
        timersRef.current.add(timeoutId);
      }),
    [],
  );

  const playHtmlAudio = useCallback(
    (url: string, sessionId: number, segDuration: number, chunkShare: number, chunkOffset: number) =>
      new Promise<void>((resolve, reject) => {
        const audio = audioRef.current;
        if (!audio || sessionIdRef.current !== sessionId) {
          resolve();
          return;
        }

        const cleanup = () => {
          audio.onended = null;
          audio.onerror = null;
          audio.ontimeupdate = null;
        };

        if (audio.src === url) {
          audio.currentTime = 0;
        } else {
          audio.src = url;
        }
        audio.playbackRate = stateRef.current.prefs.rate;
        audio.preservesPitch = true;

        audio.ontimeupdate = () => {
          if (sessionIdRef.current !== sessionId) return;
          if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
            const frac = audio.currentTime / audio.duration;
            setSubElapsedBase((chunkOffset + frac * chunkShare) * segDuration);
          }
        };
        audio.onended = () => {
          cleanup();
          resolve();
        };
        audio.onerror = () => {
          cleanup();
          reject(new Error('Không thể phát tệp âm thanh.'));
        };

        audio.play().catch((err) => {
          cleanup();
          reject(err);
        });
      }),
    [],
  );

  const speakSingleSegment = useCallback(
    async (seg: TextSegment, sessionId: number): Promise<void> => {
      const voice = stateRef.current.voice;
      const maxChars =
        voice.engine === 'gemini' ? DICTATION_CONFIG.geminiMaxChars : DICTATION_CONFIG.googleMaxChars;
      const chunks = splitTextIntoSubChunks(seg.text, maxChars);

      for (let c = 0; c < chunks.length; c++) {
        if (sessionIdRef.current !== sessionId) return;
        const chunkText = chunks[c];
        const share = 1 / chunks.length;
        const offset = c / chunks.length;

        if (voice.engine === 'webspeech') {
          await speakViaWebSpeech(chunkText, stateRef.current.prefs.rate, voice.voiceParam);
          continue;
        }

        const { url, fallbackUsed } = await fetchAudioWithFallback(chunkText, voice);
        if (sessionIdRef.current !== sessionId) return;

        if (fallbackUsed) {
          setStatusMessage(`Đang phát bằng giọng dự phòng (${fallbackUsed}) · Câu ${seg.index + 1}`);
        }

        if (url) {
          await playHtmlAudio(url, sessionId, seg.baseDuration, share, offset);
        } else {
          await speakViaWebSpeech(chunkText, stateRef.current.prefs.rate);
        }
      }
    },
    [playHtmlAudio],
  );

  const startReadingLoop = useCallback(
    async (startIdx: number) => {
      const segs = stateRef.current.segments;
      if (!segs.length) {
        onToast('Vui lòng dán hoặc chọn một đoạn văn bản Tiếng Anh trước.');
        return;
      }

      cancelPlaybackAudio();
      const mySession = sessionIdRef.current;

      const clampedStart = Math.max(0, Math.min(startIdx, segs.length - 1));
      setCurrentIndex(clampedStart);
      setIsPlaying(true);
      setIsPaused(false);
      setWaitingForNext(false);

      // Automatically pre-generate & cache the whole lesson so later sentences and repeats never stutter.
      if (stateRef.current.voice.engine !== 'webspeech') {
        void startPreloadLesson(clampedStart, true);
      }

      let idx = clampedStart;
      while (idx < stateRef.current.segments.length && sessionIdRef.current === mySession) {
        const seg = stateRef.current.segments[idx];
        setCurrentIndex(idx);
        setSubElapsedBase(0);

        // Prefetch upcoming segments when whole-lesson preload is not already running.
        if (!preloadAbortRef.current) {
          for (let p = 1; p <= DICTATION_CONFIG.prefetchCount; p++) {
            const nextSeg = stateRef.current.segments[idx + p];
            if (nextSeg) {
              prefetchSegmentAudio(nextSeg.text, stateRef.current.voice);
            }
          }
        }

        let repeatDone = 0;
        while (sessionIdRef.current === mySession) {
          const targetRepeat = stateRef.current.prefs.repeatCount;
          repeatDone++;
          const label =
            targetRepeat === 0
              ? `Đang lặp mãi câu ${idx + 1} (lần ${repeatDone})`
              : targetRepeat > 1
                ? `Đang đọc câu ${idx + 1} · lần ${repeatDone}/${targetRepeat}`
                : `Đang đọc câu ${idx + 1}/${stateRef.current.segments.length}`;
          setStatusMessage(label);

          try {
            await speakSingleSegment(seg, mySession);
          } catch {
            if (sessionIdRef.current !== mySession) return;
            setStatusMessage(`Lỗi giọng đọc, chuyển sang giọng dự phòng cho câu ${idx + 1}...`);
            try {
              await speakViaWebSpeech(seg.text, stateRef.current.prefs.rate);
            } catch {
              setIsPlaying(false);
              setIsPaused(false);
              setStatusMessage('Không thể phát âm thanh trên trình duyệt này.');
              return;
            }
          }

          if (sessionIdRef.current !== mySession) return;

          if (targetRepeat === 0) {
            const pauseMs = Math.max(1200, stateRef.current.prefs.pauseSec > 0 ? stateRef.current.prefs.pauseSec * 1000 : 1800);
            const ok = await sleepCancellable(pauseMs, mySession, (rem) => {
              setStatusMessage(`Lặp lại câu ${idx + 1} sau ${rem}s · Nhấn → để sang câu kế`);
            });
            if (!ok) return;
            continue;
          }

          if (repeatDone < targetRepeat) {
            const ok = await sleepCancellable(900, mySession, (rem) => {
              setStatusMessage(`Chuẩn bị đọc lại câu ${idx + 1} (${rem}s)...`);
            });
            if (!ok) return;
            continue;
          }
          break;
        }

        if (sessionIdRef.current !== mySession) return;

        const pauseSec = stateRef.current.prefs.pauseSec;
        if (pauseSec === -1) {
          setWaitingForNext(true);
          setIsPlaying(false);
          setIsPaused(false);
          setStatusMessage(`Đã đọc xong câu ${idx + 1} · Viết xong nhấn Space hoặc → để qua câu kế`);
          return;
        }

        const nextIdx = getNextPlayableIndex(
          idx,
          1,
          stateRef.current.segments.length,
          stateRef.current.onlyStarredMode,
          stateRef.current.starredSet,
        );

        if (nextIdx >= stateRef.current.segments.length) {
          break;
        }

        if (pauseSec > 0) {
          const ok = await sleepCancellable(pauseSec * 1000, mySession, (rem) => {
            setStatusMessage(`Nghỉ viết ${rem}s trước khi sang câu ${nextIdx + 1}...`);
          });
          if (!ok) return;
        }

        idx = nextIdx;
      }

      if (sessionIdRef.current === mySession) {
        setIsPlaying(false);
        setIsPaused(false);
        setWaitingForNext(false);
        setSubElapsedBase(0);
        setStatusMessage('Hoàn thành bài nghe! Nhấn Space hoặc R để luyện lại.');
      }
    },
    [cancelPlaybackAudio, onToast, sleepCancellable, speakSingleSegment, startPreloadLesson],
  );

  const stopReading = useCallback(() => {
    cancelPlaybackAudio();
    setIsPlaying(false);
    setIsPaused(false);
    setWaitingForNext(false);
    setSubElapsedBase(0);
    setStatusMessage('Đã dừng phát · Nhấn Space để tiếp tục từ câu hiện tại');
  }, [cancelPlaybackAudio]);

  // Stop playback when the user moves to the exam workspace.
  useEffect(() => {
    if (isActive) return;
    clearBlurredWordHint();
    if (isPlaying || isPaused || waitingForNext) stopReading();
  }, [clearBlurredWordHint, isActive, isPlaying, isPaused, waitingForNext, stopReading]);

  const jumpToSegment = useCallback(
    (targetIdx: number, autoPlay: boolean, toastLabel?: string) => {
      const segs = stateRef.current.segments;
      if (!segs.length) return;
      const clamped = Math.max(0, Math.min(targetIdx, segs.length - 1));
      setCurrentIndex(clamped);
      setWaitingForNext(false);
      if (toastLabel) onToast(`${toastLabel} (#${clamped + 1})`);
      if (autoPlay) {
        void startReadingLoop(clamped);
      } else {
        cancelPlaybackAudio();
        setIsPlaying(false);
        setIsPaused(false);
      }
    },
    [cancelPlaybackAudio, onToast, startReadingLoop],
  );

  const replayCurrentSegment = useCallback(
    (announce = false) => {
      if (!stateRef.current.segments.length) return;
      if (announce) onToast(`Đọc lại câu ${stateRef.current.currentIndex + 1}`);
      void startReadingLoop(stateRef.current.currentIndex);
    },
    [onToast, startReadingLoop],
  );

  const togglePlayPause = useCallback(
    (announce = false) => {
      const s = stateRef.current;
      if (!s.segments.length) {
        onToast('Chưa có nội dung để đọc.');
        return;
      }
      if (s.waitingForNext) {
        const nextIdx = getNextPlayableIndex(
          s.currentIndex,
          1,
          s.segments.length,
          s.onlyStarredMode,
          s.starredSet,
        );
        if (nextIdx < s.segments.length) {
          void startReadingLoop(nextIdx);
        } else {
          onToast('Đã đến câu cuối của bài!');
          setWaitingForNext(false);
        }
        return;
      }

      const audio = audioRef.current;
      if (s.isPlaying && !s.isPaused) {
        if (audio && !audio.paused) {
          audio.pause();
        } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.pause();
        }
        setIsPaused(true);
        setStatusMessage(`Đã tạm dừng ở câu ${s.currentIndex + 1}`);
        if (announce) onToast('Tạm dừng');
      } else if (s.isPlaying && s.isPaused) {
        if (audio && audio.src && audio.paused) {
          audio.play().catch(() => {
            void startReadingLoop(s.currentIndex);
          });
        } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.resume();
        }
        setIsPaused(false);
        setStatusMessage(`Tiếp tục câu ${s.currentIndex + 1}`);
        if (announce) onToast('Tiếp tục');
      } else {
        void startReadingLoop(s.currentIndex);
      }
    },
    [onToast, startReadingLoop],
  );

  const handleSetRate = useCallback(
    (newRate: number, announce = false) => {
      onUpdatePrefs({ rate: newRate });
      if (audioRef.current) {
        audioRef.current.playbackRate = newRate;
      }
      if (announce) onToast(`Tốc độ ${newRate}x`);
    },
    [onToast, onUpdatePrefs],
  );

  const stepRate = useCallback(
    (delta: 1 | -1) => {
      const curIdx = SPEED_STEPS.findIndex((r) => Math.abs(r - stateRef.current.prefs.rate) < 0.01);
      const base = curIdx === -1 ? 3 : curIdx;
      const next = Math.max(0, Math.min(SPEED_STEPS.length - 1, base + delta));
      handleSetRate(SPEED_STEPS[next], true);
    },
    [handleSetRate],
  );

  const handleSetRepeat = useCallback(
    (count: number, announce = false) => {
      onUpdatePrefs({ repeatCount: count });
      if (announce) {
        onToast(count === 0 ? 'Lặp mãi 1 câu (nhấn → để sang câu kế)' : `Đọc lặp ${count} lần mỗi câu`);
      }
    },
    [onToast, onUpdatePrefs],
  );

  const toggleBlurMode = useCallback(
    (announce = false) => {
      const next = !stateRef.current.prefs.blurText;
      onUpdatePrefs({ blurText: next });
      if (!next) {
        hintWordCountRef.current = 0;
        setHintWordCount(0);
      }
      if (announce) {
        onToast(next ? 'Đã BẬT che mờ chữ (Bấm 2 gợi ý mờ từ đang viết, V gợi ý từng từ)' : 'Đã TẮT che mờ chữ');
      }
    },
    [onToast, onUpdatePrefs],
  );

  const triggerBlurredWordHint = useCallback(() => {
    const seg = stateRef.current.segments[stateRef.current.currentIndex];
    if (!seg) return;

    const inputEl = dictInputRef.current;
    const text = dictationInputRef.current;
    const caretPos =
      inputEl && document.activeElement === inputEl && typeof inputEl.selectionStart === 'number'
        ? inputEl.selectionStart
        : text.length;

    const target = getCurrentTargetHintWord(seg.text, text, caretPos);
    if (!target) {
      clearBlurredWordHint();
      onToast('Bạn đã gõ đủ số từ của câu này.');
      return;
    }

    if (blurredHintTimeoutRef.current !== null) {
      window.clearTimeout(blurredHintTimeoutRef.current);
    }
    if (blurredHintIntervalRef.current !== null) {
      window.clearInterval(blurredHintIntervalRef.current);
    }

    const expiresAt = Date.now() + WORD_HINT_DURATION_MS;
    setBlurredHint({
      ...target,
      expiresAt,
      remainingMs: WORD_HINT_DURATION_MS,
    });

    blurredHintIntervalRef.current = window.setInterval(() => {
      const rem = Math.max(0, expiresAt - Date.now());
      setBlurredHint((prev) => (prev ? { ...prev, remainingMs: rem } : null));
      if (rem <= 0 && blurredHintIntervalRef.current !== null) {
        window.clearInterval(blurredHintIntervalRef.current);
        blurredHintIntervalRef.current = null;
      }
    }, 100);

    blurredHintTimeoutRef.current = window.setTimeout(() => {
      clearBlurredWordHint();
    }, WORD_HINT_DURATION_MS);
  }, [clearBlurredWordHint, onToast]);

  const revealNextHintWord = useCallback(() => {
    const seg = stateRef.current.segments[stateRef.current.currentIndex];
    if (!seg) return;
    const maxWords = seg.text.trim().split(/\s+/).filter(Boolean).length;
    const next = Math.min(maxWords, hintWordCountRef.current + 1);
    hintWordCountRef.current = next;
    setHintWordCount(next);
    onToast(`Gợi ý từ ${next}/${maxWords}`);
  }, [onToast]);

  const toggleStarCurrent = useCallback(
    (announce = false) => {
      const s = stateRef.current;
      const seg = s.segments[s.currentIndex];
      if (!seg) return;
      const idx = s.currentIndex;
      const willBeStarred = !s.starredSet.has(idx);
      const nextSet = new Set(s.starredSet);
      if (willBeStarred) nextSet.add(idx);
      else nextSet.delete(idx);
      setStarredSet(nextSet);
      if (nextSet.size === 0) {
        setOnlyStarredMode(false);
      }
      onToggleHardClauseGlobal(seg.text, s.lessonTitle, willBeStarred, s.accuracyBySeg[idx]);
      if (announce) {
        onToast(willBeStarred ? `Đã đánh dấu câu ${idx + 1} vào câu khó` : `Đã bỏ đánh dấu câu ${idx + 1}`);
      }
    },
    [onToast, onToggleHardClauseGlobal],
  );

  const toggleOnlyStarred = useCallback(() => {
    const s = stateRef.current;
    if (!s.onlyStarredMode && s.starredSet.size === 0) {
      onToast('Chưa có câu khó nào — nhấn S để đánh dấu câu khó trước.');
      return;
    }
    const nextMode = !s.onlyStarredMode;
    setOnlyStarredMode(nextMode);
    if (nextMode && !s.starredSet.has(s.currentIndex)) {
      const first = Array.from(s.starredSet).sort((a, b) => a - b)[0];
      if (typeof first === 'number') setCurrentIndex(first);
    }
    onToast(nextMode ? `Chế độ ôn ${s.starredSet.size} câu khó` : 'Đã chuyển về đọc toàn bộ bài');
  }, [onToast]);

  const handleCopyStarred = useCallback(() => {
    const list = Array.from(starredSet).sort((a, b) => a - b);
    if (!list.length) {
      onToast('Chưa có câu khó nào để sao chép.');
      return;
    }
    const text = list
      .map((idx, i) => {
        const seg = parsed.segments[idx];
        const acc = accuracyBySeg[idx] !== undefined ? ` [${accuracyBySeg[idx]}%]` : '';
        return `${i + 1}. ${seg ? seg.text : ''}${acc}`;
      })
      .join('\n');
    navigator.clipboard
      ?.writeText(text)
      .then(() => onToast(`Đã sao chép ${list.length} câu khó vào Clipboard`))
      .catch(() => onToast('Không thể truy cập Clipboard trên trình duyệt này.'));
  }, [accuracyBySeg, onToast, parsed.segments, starredSet]);

  const handleCheckDictation = useCallback(() => {
    const curSeg = parsed.segments[currentIndex];
    if (!curSeg) return;
    if (!dictationInput.trim()) {
      onToast('Hãy gõ câu bạn vừa nghe được trước khi kiểm tra.');
      dictInputRef.current?.focus();
      return;
    }
    const res = evaluateDictation(curSeg.text, dictationInput);
    setDictationResult(res);
    setAccuracyBySeg((prev) => ({ ...prev, [currentIndex]: res.accuracyPct }));
    onRecordDictationCheck(res.accuracyPct);

    if (res.autoStarred && !starredSet.has(currentIndex)) {
      setStarredSet((prev) => new Set(prev).add(currentIndex));
      onToggleHardClauseGlobal(curSeg.text, lessonTitle, true, res.accuracyPct);
    }
  }, [
    currentIndex,
    dictationInput,
    lessonTitle,
    onRecordDictationCheck,
    onToast,
    onToggleHardClauseGlobal,
    parsed.segments,
    starredSet,
  ]);

  // Global smart keyboard shortcuts (1-tap when not typing, Alt+key while typing)
  useEffect(() => {
    if (!isActive) return;
    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = (target as HTMLInputElement).type;
        return type !== 'range' && type !== 'button' && type !== 'checkbox';
      }
      return target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (e.code === 'Escape') {
        clearBlurredWordHint();
        setShowShortcuts(false);
        return;
      }

      const typing = isTypingTarget(e.target);
      const inDictationBox = e.target instanceof HTMLElement && e.target.id === 'dictation-answer-input';
      const isDirectActionKey =
        !e.shiftKey &&
        (e.code === 'Digit1' ||
          e.code === 'Digit2' ||
          e.code === 'Digit3' ||
          e.code === 'Numpad4' ||
          e.code === 'Numpad6');

      if (typing && !e.altKey && !(inDictationBox && isDirectActionKey)) return;

      if (e.code === 'Space' || (e.altKey && e.code === 'KeyP')) {
        e.preventDefault();
        togglePlayPause(true);
      } else if (e.code === 'ArrowLeft' || (!e.shiftKey && e.code === 'Numpad4')) {
        e.preventDefault();
        const prev = getNextPlayableIndex(
          stateRef.current.currentIndex,
          -1,
          stateRef.current.segments.length,
          stateRef.current.onlyStarredMode,
          stateRef.current.starredSet,
        );
        jumpToSegment(prev, true, 'Câu trước');
      } else if (e.code === 'ArrowRight' || (!e.shiftKey && e.code === 'Numpad6')) {
        e.preventDefault();
        const next = getNextPlayableIndex(
          stateRef.current.currentIndex,
          1,
          stateRef.current.segments.length,
          stateRef.current.onlyStarredMode,
          stateRef.current.starredSet,
        );
        jumpToSegment(Math.min(next, stateRef.current.segments.length - 1), true, 'Câu sau');
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        stepRate(1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        stepRate(-1);
      } else if (e.code === 'KeyR' || (!e.shiftKey && e.code === 'Digit3')) {
        e.preventDefault();
        replayCurrentSegment(true);
      } else if (e.code === 'KeyB' || (!e.shiftKey && e.code === 'Digit1')) {
        e.preventDefault();
        toggleBlurMode(true);
      } else if (!e.shiftKey && e.code === 'Digit2') {
        e.preventDefault();
        triggerBlurredWordHint();
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        revealNextHintWord();
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        toggleStarCurrent(true);
      } else if (!typing && !e.shiftKey && e.code === 'Digit0') {
        e.preventDefault();
        handleSetRepeat(0, true);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [
    isActive,
    clearBlurredWordHint,
    handleSetRepeat,
    jumpToSegment,
    replayCurrentSegment,
    revealNextHintWord,
    stepRate,
    toggleBlurMode,
    togglePlayPause,
    toggleStarCurrent,
    triggerBlurredWordHint,
  ]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const cleanName = file.name.replace(/\.(txt|srt|vtt)$/i, '');
      const parsedText = /\.(srt|vtt)$/i.test(file.name) ? parseSrtToPlainText(content) : content;
      setDraftTitle(cleanName || 'Bài nhập từ tệp');
      setDraftText(parsedText);
      onToast(`Đã nhập nội dung từ ${file.name}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyDraft = (saveToLibrary = false) => {
    const cleanText = draftText.trim();
    if (!cleanText) {
      onToast('Vui lòng dán văn bản Tiếng Anh trước khi áp dụng.');
      return;
    }
    const cleanTitle = draftTitle.trim() || 'Bài luyện nghe tùy chỉnh';
    stopReading();
    onChangePassage(cleanTitle, cleanText);
    if (saveToLibrary) {
      onSaveAsCustomLesson(cleanTitle, cleanText);
    }
    setIsEditingText(false);
  };

  const curSeg = parsed.segments[currentIndex];
  const isCurrentStarred = starredSet.has(currentIndex);
  const elapsedBase = (curSeg ? curSeg.baseStart : 0) + subElapsedBase;
  const elapsedEffective = elapsedBase / prefs.rate;
  const totalEffective = parsed.totalBaseDuration / prefs.rate;
  const remainingEffective = Math.max(0, totalEffective - elapsedEffective);
  const sliderValue =
    draggingSliderVal !== null
      ? draggingSliderVal
      : parsed.totalBaseDuration > 0
        ? Math.min(1000, Math.round((elapsedBase / parsed.totalBaseDuration) * 1000))
        : 0;

  const hintPreview =
    hintWordCount > 0 && curSeg ? buildProgressiveHint(curSeg.text, hintWordCount) : '';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* LEFT / PRIMARY STAGE */}
      <section className="space-y-5 lg:col-span-7 xl:col-span-8">
        {/* Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="min-w-0">
            <h1 className="line-clamp-2 font-display text-xl font-semibold tracking-tight text-slate-900 sm:truncate sm:text-2xl dark:text-slate-50">
              {lessonTitle}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span>{parsed.segments.length} đoạn</span>
              <span aria-hidden="true">·</span>
              <span>{parsed.totalWords} từ</span>
              <span aria-hidden="true">·</span>
              <span>~{formatTime(totalEffective)} ở {prefs.rate}x</span>
              {onlyStarredMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    Chỉ ôn {starredSet.size} câu khó
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                aria-label="Giảm cỡ chữ"
                onClick={() => onUpdatePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) })}
                className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                A-
              </button>
              <span className="min-w-9 text-center font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {prefs.fontSize}px
              </span>
              <button
                type="button"
                aria-label="Tăng cỡ chữ"
                onClick={() => onUpdatePrefs({ fontSize: Math.min(28, prefs.fontSize + 1) })}
                className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              aria-expanded={showShortcuts}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                showShortcuts
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              Phím tắt
            </button>

            <button
              type="button"
              onClick={() => setIsEditingText((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                isEditingText
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              {isEditingText ? 'Đang sửa bài' : 'Sửa văn bản'}
            </button>
          </div>
        </div>

        {/* Collapsible Keyboard Shortcuts Reference */}
        {showShortcuts && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Phím tắt 1 chạm (Trong ô chép: 1/2/3 &amp; Num 4/6 dùng trực tiếp; phím khác giữ thêm Alt)
              </h2>
              <button
                type="button"
                aria-label="Đóng bảng phím tắt"
                onClick={() => setShowShortcuts(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs text-slate-600 sm:grid-cols-3 dark:text-slate-300">
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Space</kbd>Phát / Tạm dừng</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">R / 3</kbd>Đọc lại câu này</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">←/→ · Num 4/6</kbd>Lùi / Sang câu</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">↑ / ↓</kbd>Tăng / Giảm tốc độ</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">B / 1</kbd>Che mờ / Hiện chữ</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">2</kbd>Gợi ý mờ từ đang viết (5s)</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">V</kbd>Gợi ý từng từ</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">S</kbd>Đánh dấu câu khó</div>
              <div><kbd className="mr-1.5 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">0</kbd>Lặp mãi 1 câu</div>
            </div>
          </div>
        )}

        {/* Raw Text Paste / Edit View */}
        {isEditingText ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Dán văn bản Tiếng Anh hoặc nhập tệp phụ đề
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hỗ trợ bài đọc IELTS, hội thoại, đoạn báo hoặc tệp .txt / .srt.
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.srt,.vtt"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Nhập tệp .txt / .srt
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="passage-title-input"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Tiêu đề bài học
                </label>
                <input
                  id="passage-title-input"
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Ví dụ: TED Talk - Daily Focus Habits"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="passage-body-input"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Nội dung Tiếng Anh
                </label>
                <textarea
                  id="passage-body-input"
                  rows={9}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Dán đoạn văn Tiếng Anh bạn muốn luyện nghe và chép chính tả vào đây..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingText(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyDraft(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Lưu vào Thư viện & Học
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyDraft(false)}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Áp dụng & Luyện nghe
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* ACTIVE CLAUSE + DICTATION STAGE */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              {/* Top line: index + status + star */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    Câu {parsed.segments.length ? currentIndex + 1 : 0}/{parsed.segments.length}
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-slate-300 dark:text-slate-700">·</span>
                  <span
                    className={`truncate font-medium ${
                      isPlaying || waitingForNext
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {statusMessage}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleStarCurrent(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    isCurrentStarred
                      ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${isCurrentStarred ? 'fill-amber-500 text-amber-500' : ''}`}
                    aria-hidden="true"
                  />
                  {isCurrentStarred ? 'Đã lưu câu khó (S)' : 'Câu khó (S)'}
                </button>
              </div>

              {/* Active Clause Display */}
              <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/70">
                <p
                  data-testid="active-segment-text"
                  className={`leading-relaxed text-slate-900 transition-[filter,opacity] duration-150 dark:text-slate-50 ${
                    prefs.blurText ? 'blur-study opacity-70' : ''
                  }`}
                  style={{ fontSize: `${prefs.fontSize}px` }}
                >
                  {curSeg ? curSeg.text : 'Dán văn bản Tiếng Anh hoặc chọn bài trong Thư viện để bắt đầu.'}
                </p>

                {prefs.blurText && hintWordCount === 0 && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-slate-900/5 px-4 text-center text-xs font-medium text-slate-700 dark:bg-slate-950/35 dark:text-slate-200">
                    Đang che chữ — Bấm phím 2 để gợi ý mờ từ đang viết (5s), bấm V để gợi ý từng từ
                  </div>
                )}
              </div>

              {/* Progressive Hint Strip */}
              {hintPreview && (
                <div
                  data-testid="hint-preview"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <div className="font-mono leading-relaxed">
                    <span className="mr-2 font-sans font-semibold">Gợi ý ({hintWordCount} từ):</span>
                    {hintPreview}
                  </div>
                </div>
              )}

              {/* Blur / Peek / Hint Controls */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => toggleBlurMode(true)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3 ${
                    prefs.blurText
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {prefs.blurText ? (
                    <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {prefs.blurText ? 'Đang che' : 'Che mờ chữ'}
                    <span className="hidden sm:inline"> (B)</span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!curSeg}
                  onClick={triggerBlurredWordHint}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:px-3 ${
                    !curSeg
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-600'
                      : blurredHint
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate">
                    {blurredHint
                      ? `Đang gợi ý (${Math.ceil(blurredHint.remainingMs / 1000)}s)`
                      : 'Gợi ý mờ'}
                    {!blurredHint && <span className="hidden sm:inline"> (2)</span>}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={revealNextHintWord}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50 sm:px-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  <span className="truncate">
                    Gợi ý từ<span className="hidden sm:inline"> (V)</span>
                  </span>
                </button>
              </div>

              {/* Dictation Workspace */}
              <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <label
                  htmlFor="dictation-answer-input"
                  className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <span>Ô chép chính tả (Chấm thông minh kiểu Duolingo)</span>
                  <span className="hidden font-normal text-slate-500 sm:inline dark:text-slate-400">
                    Enter kiểm tra · Num 4/6 chuyển câu · 1/2/3 che mờ/gợi ý mờ/nghe lại
                  </span>
                </label>

                <textarea
                  id="dictation-answer-input"
                  ref={dictInputRef}
                  rows={2}
                  value={dictationInput}
                  onChange={(e) => setDictationInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleCheckDictation();
                    }
                  }}
                  placeholder="Nghe câu hiện tại rồi gõ lại chính xác những gì bạn nghe được..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none transition-colors focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-500"
                />

                {blurredHint && (
                  <div
                    data-testid="blurred-word-hint"
                    role="status"
                    aria-live="polite"
                    className="relative mt-1.5 overflow-hidden rounded-lg border border-indigo-200/80 bg-indigo-50/45 px-3.5 py-2 dark:border-indigo-900/60 dark:bg-indigo-950/25"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0 text-[11px] font-medium text-indigo-700/80 tabular-nums dark:text-indigo-300/80">
                          Gợi ý mờ từ {blurredHint.index + 1}/{blurredHint.total}:
                        </span>
                        <span
                          aria-hidden="true"
                          className="blur-word-hint truncate font-display text-lg font-semibold tracking-wide text-slate-900 dark:text-slate-100"
                        >
                          {blurredHint.word}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-indigo-700/80 tabular-nums dark:text-indigo-300/80">
                        {Math.ceil(blurredHint.remainingMs / 1000)}s
                      </span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-0.5 bg-indigo-200/60 dark:bg-indigo-900/60">
                      <div
                        className="h-full bg-indigo-500/70 transition-[width] duration-100 ease-linear"
                        style={{
                          width: `${Math.max(0, Math.min(100, (blurredHint.remainingMs / WORD_HINT_DURATION_MS) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {accuracyBySeg[currentIndex] !== undefined ? (
                      <span className="tabular-nums">
                        Lần kiểm tra gần nhất:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {accuracyBySeg[currentIndex]}%
                        </strong>
                      </span>
                    ) : (
                      <span>Bỏ qua hoa/thường & dấu câu · chấp nhận viết tắt & typo nhẹ 1 ký tự</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        clearBlurredWordHint();
                        setDictationInput('');
                        setDictationResult(null);
                        dictInputRef.current?.focus();
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Xóa ô gõ
                    </button>
                    <button
                      type="button"
                      onClick={handleCheckDictation}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Kiểm tra (Enter)
                    </button>
                  </div>
                </div>

                {/* LCS Diff Result */}
                {dictationResult && (
                  <div
                    data-testid="dictation-diff-result"
                    className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold tabular-nums ${
                          dictationResult.isPassed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {dictationResult.isPassed && dictationResult.typoCount === 0
                          ? '✓ Chính xác 100%!'
                          : dictationResult.isPassed
                            ? `✓ Đúng! (${dictationResult.typoCount} lỗi gõ nhẹ được chấp nhận · ${dictationResult.accuracyPct}%)`
                            : `Đúng ${dictationResult.correctCount}/${dictationResult.totalCount} từ (${dictationResult.accuracyPct}%)${
                                dictationResult.typoCount > 0
                                  ? ` · ${dictationResult.typoCount} lỗi nhẹ`
                                  : ''
                              }${
                                dictationResult.extraCount > 0
                                  ? ` · ${dictationResult.extraCount} từ thừa`
                                  : ''
                              }${
                                dictationResult.autoStarred ? ' · Đã tự đánh dấu câu khó' : ''
                              }`}
                      </span>

                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bấm vào từ lỗi/thiếu để nghe phát âm & lưu vào Từ vựng
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-2 text-sm leading-relaxed">
                      {dictationResult.tokens.map((tok, idx) => {
                        if (tok.type === 'ok') {
                          const isContraction = tok.matchKind === 'contraction' && tok.typed;
                          return (
                            <span
                              key={idx}
                              title={
                                isContraction
                                  ? `Chấp nhận dạng viết tắt / đầy đủ ("${tok.typed}" = "${tok.expected}")`
                                  : undefined
                              }
                              className={`font-medium text-emerald-700 dark:text-emerald-400 ${
                                isContraction ? 'underline decoration-emerald-400/70 decoration-dotted underline-offset-4' : ''
                              }`}
                            >
                              {tok.expected}
                            </span>
                          );
                        }
                        if (tok.type === 'typo') {
                          return (
                            <button
                              key={idx}
                              type="button"
                              title="Lỗi gõ nhẹ 1 ký tự (vẫn được tính đúng) · Bấm để nghe phát âm và lưu vào sổ từ vựng"
                              onClick={() => {
                                if (tok.cleanWord && curSeg) {
                                  void pronounceWordQuick(tok.cleanWord, activeVoice, prefs.rate);
                                  onAddVocabWord(tok.cleanWord, curSeg.text, lessonTitle);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900 hover:bg-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900"
                            >
                              <span className="line-through opacity-75">{tok.typed}</span>
                              <span aria-hidden="true">→</span>
                              <span>{tok.expected}</span>
                              <BookmarkPlus className="h-3 w-3 opacity-70" aria-hidden="true" />
                            </button>
                          );
                        }
                        if (tok.type === 'wrong') {
                          return (
                            <button
                              key={idx}
                              type="button"
                              title={
                                tok.rejectReason === 'real_word'
                                  ? 'Sai 1 ký tự nhưng thành một từ tiếng Anh khác · Bấm để nghe phát âm và lưu vào sổ từ vựng'
                                  : 'Sai từ · Bấm để nghe phát âm và lưu vào sổ từ vựng'
                              }
                              onClick={() => {
                                if (tok.cleanWord && curSeg) {
                                  void pronounceWordQuick(tok.cleanWord, activeVoice, prefs.rate);
                                  onAddVocabWord(tok.cleanWord, curSeg.text, lessonTitle);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 font-medium text-rose-900 hover:bg-rose-200 dark:bg-rose-950/70 dark:text-rose-200 dark:hover:bg-rose-900"
                            >
                              <span className="line-through opacity-75">{tok.typed}</span>
                              <span aria-hidden="true">→</span>
                              <span>{tok.expected}</span>
                              <BookmarkPlus className="h-3 w-3 opacity-70" aria-hidden="true" />
                            </button>
                          );
                        }
                        if (tok.type === 'miss') {
                          return (
                            <button
                              key={idx}
                              type="button"
                              title="Thiếu từ · Bấm để nghe phát âm và lưu vào sổ từ vựng"
                              onClick={() => {
                                if (tok.cleanWord && curSeg) {
                                  void pronounceWordQuick(tok.cleanWord, activeVoice, prefs.rate);
                                  onAddVocabWord(tok.cleanWord, curSeg.text, lessonTitle);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 font-medium text-rose-800 underline decoration-rose-400 decoration-wavy underline-offset-2 hover:bg-rose-200 dark:bg-rose-950/70 dark:text-rose-200"
                            >
                              <span aria-hidden="true">+</span>
                              <span>{tok.expected}</span>
                              <BookmarkPlus className="h-3 w-3 opacity-70" aria-hidden="true" />
                            </button>
                          );
                        }
                        return (
                          <span
                            key={idx}
                            className="text-xs text-slate-400 line-through dark:text-slate-500"
                            title="Từ thừa"
                          >
                            × {tok.typed}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* FULL INTERACTIVE TRANSCRIPT */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Toàn văn bài nghe (Bấm vào câu bất kỳ để nghe ngay)
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Giọng đọc được lưu tạm cho bài này và tự động xoá khi bạn đổi sang bài khác.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingText(true)}
                  className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Chỉnh sửa văn bản
                </button>
              </div>

              <div
                onDoubleClick={() => setIsEditingText(true)}
                className="max-h-[380px] space-y-2 overflow-y-auto pr-1 leading-relaxed"
                style={{ fontSize: `${prefs.fontSize}px` }}
              >
                {parsed.lines.map((line) => {
                  const isActiveLine = curSeg?.lineIndex === line.lineIndex;
                  if (line.segmentIndices.length === 0) {
                    return <div key={line.lineIndex} className="h-2" />;
                  }
                  return (
                    <p
                      key={line.lineIndex}
                      className={`rounded-lg px-2.5 py-1 transition-colors ${
                        isActiveLine ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                      }`}
                    >
                      {line.segmentIndices.map((sIdx, i) => {
                        const seg = parsed.segments[sIdx];
                        const isActive = sIdx === currentIndex;
                        const isRead = sIdx < currentIndex;
                        const isStarred = starredSet.has(sIdx);
                        const shouldBlur = prefs.blurText;
                        return (
                          <span
                            key={sIdx}
                            ref={isActive ? activeSegRef : null}
                            role="button"
                            tabIndex={0}
                            onClick={() => jumpToSegment(sIdx, true)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                jumpToSegment(sIdx, true);
                              }
                            }}
                            className={`inline cursor-pointer rounded px-1 py-0.5 transition-colors ${
                              isActive
                                ? 'bg-amber-300 text-slate-950 dark:bg-amber-400 dark:text-slate-950'
                                : isRead
                                  ? 'text-slate-400 hover:bg-slate-100 dark:text-slate-500 dark:hover:bg-slate-800'
                                  : 'text-slate-800 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800'
                            } ${isStarred ? 'underline decoration-amber-500 decoration-dotted underline-offset-4' : ''} ${
                              shouldBlur ? 'blur-study' : ''
                            }`}
                          >
                            {seg.text}
                            {i < line.segmentIndices.length - 1 ? ' ' : ''}
                          </span>
                        );
                      })}
                    </p>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {/* RIGHT / PLAYBACK & STUDY CONTROL DECK */}
      <aside className="space-y-4 lg:sticky lg:top-36 lg:col-span-5 xl:col-span-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {/* Timeline Scrubber */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span>
                Đã đọc <strong className="text-slate-900 dark:text-slate-100">{formatTime(elapsedEffective)}</strong>
              </span>
              <span>
                Còn <strong className="text-slate-900 dark:text-slate-100">-{formatTime(remainingEffective)}</strong> /{' '}
                {formatTime(totalEffective)}
              </span>
            </div>

            <input
              type="range"
              aria-label="Thanh tua bài nghe"
              min={0}
              max={1000}
              value={sliderValue}
              onChange={(e) => {
                const val = Number(e.target.value);
                setDraggingSliderVal(val);
                const targetBaseSec = (val / 1000) * parsed.totalBaseDuration;
                const previewSeg =
                  parsed.segments.find(
                    (s) => targetBaseSec >= s.baseStart && targetBaseSec < s.baseEnd,
                  ) || parsed.segments[parsed.segments.length - 1];
                if (previewSeg) {
                  const previewContent = prefs.blurText ? '[Đang bật che mờ chữ]' : previewSeg.text;
                  setSeekPreviewText(
                    `Câu #${previewSeg.index + 1} (${formatTime(targetBaseSec / prefs.rate)}): ${previewContent}`,
                  );
                }
              }}
              onMouseUp={(e) => {
                const val = Number((e.target as HTMLInputElement).value);
                setDraggingSliderVal(null);
                setSeekPreviewText(null);
                const targetBaseSec = (val / 1000) * parsed.totalBaseDuration;
                const targetSeg =
                  parsed.segments.find(
                    (s) => targetBaseSec >= s.baseStart && targetBaseSec < s.baseEnd,
                  ) || parsed.segments[parsed.segments.length - 1];
                if (targetSeg) jumpToSegment(targetSeg.index, isPlaying);
              }}
              onTouchEnd={(e) => {
                const val = Number((e.target as HTMLInputElement).value);
                setDraggingSliderVal(null);
                setSeekPreviewText(null);
                const targetBaseSec = (val / 1000) * parsed.totalBaseDuration;
                const targetSeg =
                  parsed.segments.find(
                    (s) => targetBaseSec >= s.baseStart && targetBaseSec < s.baseEnd,
                  ) || parsed.segments[parsed.segments.length - 1];
                if (targetSeg) jumpToSegment(targetSeg.index, isPlaying);
              }}
              className="h-1.5 w-full cursor-pointer accent-blue-600"
            />
            {seekPreviewText && (
              <p className="truncate text-xs font-medium text-blue-700 dark:text-blue-400">
                {seekPreviewText}
              </p>
            )}
          </div>

          {/* Primary Transport Buttons */}
          <div className="mt-4 grid grid-cols-5 gap-1.5">
            <button
              type="button"
              aria-label="Câu trước"
              onClick={() => {
                const prev = getNextPlayableIndex(
                  currentIndex,
                  -1,
                  parsed.segments.length,
                  onlyStarredMode,
                  starredSet,
                );
                jumpToSegment(prev, true, 'Câu trước');
              }}
              className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-label="Đọc lại câu hiện tại"
              onClick={() => replayCurrentSegment(true)}
              className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => togglePlayPause(false)}
              className={`col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap text-white transition-colors ${
                waitingForNext
                  ? 'bg-blue-600 hover:bg-blue-700'
                  : isPlaying && !isPaused
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {waitingForNext ? (
                <>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Câu tiếp
                </>
              ) : isPlaying && !isPaused ? (
                <>
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  Tạm dừng
                </>
              ) : isPlaying && isPaused ? (
                <>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Tiếp tục
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Bắt đầu nghe
                </>
              )}
            </button>

            <button
              type="button"
              aria-label="Câu tiếp theo"
              onClick={() => {
                const next = getNextPlayableIndex(
                  currentIndex,
                  1,
                  parsed.segments.length,
                  onlyStarredMode,
                  starredSet,
                );
                jumpToSegment(Math.min(next, parsed.segments.length - 1), true, 'Câu sau');
              }}
              className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {isPlaying && (
            <button
              type="button"
              onClick={stopReading}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              Dừng hẳn
            </button>
          )}

          {activeVoice.engine !== 'webspeech' && parsed.segments.length > 0 && (
            <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {preloadState.running ? (
                    <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      Đang tạo giọng: {preloadState.done}/{preloadState.total} câu
                      {preloadState.failed > 0 ? ` · ${preloadState.failed} lỗi` : ''}
                    </span>
                  ) : preloadState.total > 0 && preloadState.done >= preloadState.total ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Đã lưu cả bài ({preloadState.done}/{preloadState.total})
                    </span>
                  ) : (
                    <span>
                      Bộ nhớ bài: {preloadState.done}/{preloadState.total} câu
                      {preloadState.failed > 0 ? ` · ${preloadState.failed} lỗi` : ''}
                    </span>
                  )}
                </div>
                {preloadState.running ? (
                  <button
                    type="button"
                    onClick={cancelPreload}
                    className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Dừng tải
                  </button>
                ) : preloadState.done < preloadState.total ? (
                  <button
                    type="button"
                    onClick={() => void startPreloadLesson(currentIndex, false)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Tải cả bài
                  </button>
                ) : null}
              </div>
              {preloadState.total > 0 && (
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      preloadState.done >= preloadState.total ? 'bg-emerald-500' : 'bg-blue-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round((preloadState.done / preloadState.total) * 100))}%`,
                    }}
                  />
                </div>
              )}
              {preloadState.errorMsg && (
                <p className="mt-1.5 text-[11px] leading-snug text-amber-700 dark:text-amber-400">
                  {preloadState.errorMsg}
                </p>
              )}
            </div>
          )}

          {/* Speed Controls */}
          <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Tốc độ đọc (↑ / ↓)</span>
              <span className="font-mono font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                {prefs.rate}x
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
              {SPEED_STEPS.map((speed) => {
                const active = Math.abs(prefs.rate - speed) < 0.01;
                return (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => handleSetRate(speed, true)}
                    className={`rounded-md py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {speed}x
                  </button>
                );
              })}
            </div>
          </div>

          {/* Repeat Controls */}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Lặp mỗi câu (Phím 0 lặp mãi)
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
              {[
                { val: 1, label: '1 lần' },
                { val: 2, label: '2 lần' },
                { val: 3, label: '3 lần' },
                { val: 0, label: 'Lặp mãi' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => handleSetRepeat(opt.val, true)}
                  className={`rounded-md py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    prefs.repeatCount === opt.val
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Pause & Split Mode */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="pause-select"
                className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Nghỉ để viết
              </label>
              <select
                id="pause-select"
                value={prefs.pauseSec}
                onChange={(e) => onUpdatePrefs({ pauseSec: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {PAUSE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="split-select"
                className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Kiểu tách đoạn
              </label>
              <select
                id="split-select"
                value={prefs.splitMode}
                onChange={(e) => {
                  stopReading();
                  onUpdatePrefs({ splitMode: e.target.value as SplitMode });
                  setCurrentIndex(0);
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {SPLIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Voice Engine Selector */}
          <div className="mt-4">
            <label
              htmlFor="voice-select"
              className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Giọng đọc Tiếng Anh
            </label>
            <select
              id="voice-select"
              value={prefs.voiceId}
              onChange={(e) => {
                onUpdatePrefs({ voiceId: e.target.value });
                if (isPlaying) {
                  window.setTimeout(() => void startReadingLoop(stateRef.current.currentIndex), 60);
                }
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <optgroup label="Giọng Studio Tự Nhiên (US / UK / AU)">
                {BUILTIN_VOICES.filter((v) => v.engine === 'gemini').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="VoiceStudio Local (Miễn phí, chạy trên máy)">
                {BUILTIN_VOICES.filter((v) => v.engine === 'voicestudio').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Google TTS (Dự phòng nhanh)">
                {BUILTIN_VOICES.filter((v) => v.engine === 'google').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </optgroup>
              {browserVoices.length > 0 && (
                <optgroup label="Giọng có sẵn trên trình duyệt / máy tính">
                  {browserVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* Hard Clauses Review Actions */}
          <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleOnlyStarred}
              className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                onlyStarredMode
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {onlyStarredMode ? `Đang ôn ${starredSet.size} câu khó` : `Chỉ ôn câu khó (${starredSet.size})`}
            </button>

            <button
              type="button"
              onClick={handleCopyStarred}
              aria-label="Sao chép danh sách câu khó"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Sao chép
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
