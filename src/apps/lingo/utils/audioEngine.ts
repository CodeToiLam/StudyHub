import type { VoiceChoice } from '../types';
import { BUILTIN_VOICES } from '../data/lessons';
import { DICTATION_CONFIG, splitTextIntoSubChunks } from './dictationEngine';

const audioUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

interface PrefetchJob {
  key: string;
  text: string;
  engine: 'gemini' | 'google' | 'voicestudio';
  voiceParam: string;
  style?: string;
}

const prefetchQueue: PrefetchJob[] = [];
const queuedPrefetchKeys = new Set<string>();
let prefetchRunning = false;

function runPrefetchQueue() {
  if (prefetchRunning) return;
  const next = prefetchQueue.shift();
  if (!next) return;
  queuedPrefetchKeys.delete(next.key);
  if (audioUrlCache.has(next.key) || inflightRequests.has(next.key)) {
    runPrefetchQueue();
    return;
  }
  prefetchRunning = true;
  fetchServerAudioUrl(next.text, next.engine, next.voiceParam, next.style)
    .catch(() => {
      // silent prefetch miss
    })
    .finally(() => {
      prefetchRunning = false;
      runPrefetchQueue();
    });
}

function putClientCache(key: string, objectUrl: string) {
  if (audioUrlCache.size >= 300) {
    const oldestKey = audioUrlCache.keys().next().value;
    if (oldestKey) {
      const oldestUrl = audioUrlCache.get(oldestKey);
      if (oldestUrl) URL.revokeObjectURL(oldestUrl);
      audioUrlCache.delete(oldestKey);
    }
  }
  audioUrlCache.set(key, objectUrl);
}

export function getBrowserEnglishVoices(): VoiceChoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  const enVoices = voices
    .filter((v) => v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => {
      const score = (v: SpeechSynthesisVoice) => {
        let s = 0;
        const name = v.name.toLowerCase();
        if (name.includes('natural') || name.includes('neural')) s += 20;
        // Standard English Natural voices on Edge are generally more reliable than Multilingual ones.
        if (name.includes('multilingual')) s -= 3;
        if (name.includes('google')) s += 10;
        if (v.lang.toLowerCase().startsWith('en-us')) s += 3;
        if (v.lang.toLowerCase().startsWith('en-gb')) s += 2;
        if (name.includes('david') || name.includes('zira') || name.includes('mark')) s -= 5;
        return s;
      };
      return score(b) - score(a);
    });

  return enVoices.map((v) => ({
    id: `webspeech:${v.voiceURI}`,
    label: `${v.name} (${v.lang})`,
    engine: 'webspeech',
    accent: v.lang,
    voiceParam: v.voiceURI,
  }));
}

export function resolveVoiceChoice(voiceId: string, browserVoices: VoiceChoice[]): VoiceChoice {
  const builtin = BUILTIN_VOICES.find((v) => v.id === voiceId);
  if (builtin) return builtin;
  const sys = browserVoices.find((v) => v.id === voiceId);
  if (sys) return sys;
  return BUILTIN_VOICES[0];
}

const VOICE_TIMEOUT_MS = {
  gemini: 15000,
  google: 6000,
  voicestudio: 12000,
} as const;

async function fetchServerAudioUrl(
  text: string,
  engine: 'gemini' | 'google' | 'voicestudio',
  voiceParam: string,
  style?: string,
): Promise<string> {
  const cacheKey = `${engine}:${voiceParam}:${text}`;
  const cached = audioUrlCache.get(cacheKey);
  if (cached) return cached;

  const existing = inflightRequests.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), VOICE_TIMEOUT_MS[engine]);
    let res: Response;
    try {
      res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          engine,
          voice: voiceParam,
          style,
        }),
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }
    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.error) errMsg = body.error;
      } catch {
        // ignore JSON parse error
      }
      const err = new Error(errMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    putClientCache(cacheKey, url);
    return url;
  })();

  inflightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}

export function clearPrefetchQueue(): void {
  prefetchQueue.length = 0;
  queuedPrefetchKeys.clear();
}

export async function clearTtsCache(): Promise<void> {
  clearPrefetchQueue();
  for (const url of audioUrlCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore revoke errors
    }
  }
  audioUrlCache.clear();
  try {
    await fetch('/api/tts/cache/clear', { method: 'POST' });
  } catch {
    // ignore network errors when clearing cache
  }
}

export function isSegmentCached(text: string, voice: VoiceChoice): boolean {
  if (!text.trim() || voice.engine === 'webspeech') return true;
  const maxLen =
    voice.engine === 'gemini' ? DICTATION_CONFIG.geminiMaxChars : DICTATION_CONFIG.googleMaxChars;
  const chunks = splitTextIntoSubChunks(text, maxLen);
  return chunks.every((chunk) => audioUrlCache.has(`${voice.engine}:${voice.voiceParam}:${chunk}`));
}

export function countCachedSegments(texts: string[], voice: VoiceChoice): number {
  let count = 0;
  for (const text of texts) {
    if (isSegmentCached(text, voice)) count++;
  }
  return count;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Sequentially pre-generates and caches every segment of a lesson starting from
 * `startIndex` (wrapping around to `0..startIndex-1`) so playback and repeats never stall.
 */
export async function preloadLessonAudio(
  texts: string[],
  voice: VoiceChoice,
  startIndex: number,
  onProgress?: (done: number, total: number, failed: number) => void,
  signal?: AbortSignal,
): Promise<{ done: number; failed: number; fatalError?: string }> {
  const total = texts.length;
  if (!total || voice.engine === 'webspeech') {
    onProgress?.(total, total, 0);
    return { done: total, failed: 0 };
  }

  const maxLen =
    voice.engine === 'gemini' ? DICTATION_CONFIG.geminiMaxChars : DICTATION_CONFIG.googleMaxChars;
  const safeStart = Math.max(0, Math.min(startIndex, total - 1));
  const order: number[] = [];
  for (let i = safeStart; i < total; i++) order.push(i);
  for (let i = 0; i < safeStart; i++) order.push(i);

  let done = 0;
  let failed = 0;
  let fatalError: string | undefined;

  for (const idx of order) {
    if (signal?.aborted) break;
    const text = texts[idx];
    const chunks = splitTextIntoSubChunks(text, maxLen);
    let segOk = true;
    let fetchedFromNetwork = false;

    for (const chunk of chunks) {
      if (signal?.aborted) break;
      const key = `${voice.engine}:${voice.voiceParam}:${chunk}`;
      if (audioUrlCache.has(key)) continue;

      fetchedFromNetwork = true;
      const t0 = performance.now();
      try {
        await fetchServerAudioUrl(chunk, voice.engine, voice.voiceParam, voice.style);
      } catch (err) {
        segOk = false;
        if (signal?.aborted) break;
        const status = (err as { status?: number })?.status;
        if (status === 429 || status === 503) {
          fatalError =
            err instanceof Error && err.message
              ? err.message
              : status === 429
                ? 'Đã chạm giới hạn lượt gọi TTS (429). Hãy chuyển sang giọng khác hoặc thử lại sau.'
                : 'Không kết nối được dịch vụ TTS (503).';
          break;
        }
      }
      // Small spacing only after real uncached cloud synthesis to avoid Gemini 429 bursts.
      const elapsed = performance.now() - t0;
      if (voice.engine === 'gemini' && elapsed > 300 && !signal?.aborted) {
        await waitMs(350, signal);
      }
    }

    if (signal?.aborted) break;
    if (segOk) {
      done++;
    } else {
      failed++;
    }
    onProgress?.(done, total, failed);
    if (fatalError) break;
    if (!fetchedFromNetwork) continue;
  }

  return { done, failed, fatalError };
}

export function prefetchSegmentAudio(text: string, voice: VoiceChoice): void {
  if (!text.trim() || voice.engine === 'webspeech') return;
  const maxLen =
    voice.engine === 'gemini' ? DICTATION_CONFIG.geminiMaxChars : DICTATION_CONFIG.googleMaxChars;
  const chunks = splitTextIntoSubChunks(text, maxLen);
  for (const chunk of chunks) {
    const key = `${voice.engine}:${voice.voiceParam}:${chunk}`;
    if (audioUrlCache.has(key) || inflightRequests.has(key) || queuedPrefetchKeys.has(key)) {
      continue;
    }
    if (prefetchQueue.length >= 16) {
      const dropped = prefetchQueue.shift();
      if (dropped) queuedPrefetchKeys.delete(dropped.key);
    }
    queuedPrefetchKeys.add(key);
    prefetchQueue.push({
      key,
      text: chunk,
      engine: voice.engine,
      voiceParam: voice.voiceParam,
      style: voice.style,
    });
  }
  runPrefetchQueue();
}

let webSpeechToken = 0;
let webSpeechTimer: number | null = null;
let lastWebSpeechCancelAt = 0;
let activeUtterance: SpeechSynthesisUtterance | null = null;

export function cancelWebSpeech(): void {
  webSpeechToken++;
  if (webSpeechTimer !== null) {
    window.clearTimeout(webSpeechTimer);
    webSpeechTimer = null;
  }
  activeUtterance = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
      lastWebSpeechCancelAt = performance.now();
    }
  }
}

export function speakViaWebSpeech(
  text: string,
  rate: number,
  voiceUri?: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Trình duyệt không hỗ trợ Web Speech API.'));
      return;
    }

    const synth = window.speechSynthesis;
    const myToken = ++webSpeechToken;
    if (webSpeechTimer !== null) {
      window.clearTimeout(webSpeechTimer);
      webSpeechTimer = null;
    }
    if (synth.speaking || synth.pending) {
      synth.cancel();
      lastWebSpeechCancelAt = performance.now();
    }

    const startSpeak = () => {
      webSpeechTimer = null;
      if (myToken !== webSpeechToken) {
        resolve();
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = Math.max(0.5, Math.min(2.0, rate));
      const voices = synth.getVoices();
      const ranked = getBrowserEnglishVoices();

      let matched = voiceUri ? voices.find((v) => v.voiceURI === voiceUri) : undefined;
      if (!matched && voiceUri) {
        // Fallback by normalized voice name in case Edge changed voiceURI between sessions.
        matched = voices.find((v) => v.name === voiceUri);
      }
      if (!matched && ranked.length > 0) {
        // Never blindly fall back to voices[0] (usually robotic Microsoft David on Windows).
        matched = voices.find((v) => v.voiceURI === ranked[0].voiceParam);
      }
      if (matched) {
        utter.voice = matched;
        utter.lang = matched.lang;
      }

      utter.onend = () => {
        if (activeUtterance === utter) activeUtterance = null;
        resolve();
      };
      utter.onerror = (ev) => {
        if (activeUtterance === utter) activeUtterance = null;
        if (ev.error === 'interrupted' || ev.error === 'canceled' || myToken !== webSpeechToken) {
          resolve();
        } else {
          reject(new Error(ev.error || 'Lỗi phát giọng trình duyệt'));
        }
      };

      // Keep a module-level reference on Edge/Chromium so GC cannot cut speech mid-sentence.
      activeUtterance = utter;
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utter);
    };

    // Only wait briefly when a cancel() just fired so Edge Online (Natural) voices don't glitch.
    const msSinceCancel = performance.now() - lastWebSpeechCancelAt;
    if (lastWebSpeechCancelAt > 0 && msSinceCancel < 35) {
      webSpeechTimer = window.setTimeout(startSpeak, Math.ceil(35 - msSinceCancel));
    } else {
      startSpeak();
    }
  });
}

export async function fetchAudioWithFallback(
  text: string,
  voice: VoiceChoice,
): Promise<{ url: string | null; fallbackUsed?: string }> {
  if (voice.engine === 'webspeech') {
    return { url: null };
  }

  try {
    const url = await fetchServerAudioUrl(text, voice.engine, voice.voiceParam, voice.style);
    return { url };
  } catch {
    if (voice.engine === 'gemini' || voice.engine === 'voicestudio') {
      const googleLang =
        voice.accent === 'UK' ? 'en-GB' : voice.accent === 'AU' ? 'en-AU' : 'en-US';
      try {
        const url = await fetchServerAudioUrl(text, 'google', googleLang);
        return { url, fallbackUsed: 'Google TTS' };
      } catch {
        return { url: null, fallbackUsed: 'Web Speech' };
      }
    }
    return { url: null, fallbackUsed: 'Web Speech' };
  }
}

export async function pronounceWordQuick(
  word: string,
  voice: VoiceChoice,
  rate = 0.9,
): Promise<void> {
  const clean = word.trim();
  if (!clean) return;
  try {
    const { url } = await fetchAudioWithFallback(clean, voice);
    if (url) {
      const audio = new Audio(url);
      audio.playbackRate = Math.max(0.6, Math.min(1.2, rate));
      audio.preservesPitch = true;
      await audio.play();
      return;
    }
  } catch {
    // fall through to Web Speech
  }
  await speakViaWebSpeech(clean, Math.max(0.65, Math.min(1.1, rate)));
}
