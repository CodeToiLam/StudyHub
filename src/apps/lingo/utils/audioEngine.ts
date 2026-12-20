import type { VoiceChoice } from '../types';
import { BUILTIN_VOICES } from '../data/lessons';
import { DICTATION_CONFIG, splitTextIntoSubChunks } from './dictationEngine';

const audioUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

function putClientCache(key: string, objectUrl: string) {
  if (audioUrlCache.size >= 140) {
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
        if (v.name.includes('Natural') || v.name.includes('Neural')) s += 10;
        if (v.name.includes('Google')) s += 5;
        if (v.lang.toLowerCase().startsWith('en-us')) s += 3;
        if (v.lang.toLowerCase().startsWith('en-gb')) s += 2;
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

async function fetchServerAudioUrl(
  text: string,
  engine: 'gemini' | 'google',
  voiceParam: string,
  style?: string,
): Promise<string> {
  const cacheKey = `${engine}:${voiceParam}:${text}`;
  const cached = audioUrlCache.get(cacheKey);
  if (cached) return cached;

  const existing = inflightRequests.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        engine,
        voice: voiceParam,
        style,
      }),
    });
    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.error) errMsg = body.error;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(errMsg);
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

export function prefetchSegmentAudio(text: string, voice: VoiceChoice): void {
  if (!text.trim() || voice.engine === 'webspeech') return;
  const maxLen =
    voice.engine === 'gemini' ? DICTATION_CONFIG.geminiMaxChars : DICTATION_CONFIG.googleMaxChars;
  const chunks = splitTextIntoSubChunks(text, maxLen);
  for (const chunk of chunks) {
    fetchServerAudioUrl(chunk, voice.engine, voice.voiceParam, voice.style).catch(() => {
      // silent prefetch miss
    });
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
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = Math.max(0.5, Math.min(2.0, rate));
    const voices = window.speechSynthesis.getVoices();
    if (voiceUri) {
      const matched = voices.find((v) => v.voiceURI === voiceUri);
      if (matched) {
        utter.voice = matched;
        utter.lang = matched.lang;
      }
    } else {
      const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (enVoice) {
        utter.voice = enVoice;
        utter.lang = enVoice.lang;
      }
    }
    utter.onend = () => resolve();
    utter.onerror = (ev) => {
      if (ev.error === 'interrupted' || ev.error === 'canceled') {
        resolve();
      } else {
        reject(new Error(ev.error || 'Lỗi phát giọng trình duyệt'));
      }
    };
    window.speechSynthesis.speak(utter);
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
    if (voice.engine === 'gemini') {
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
