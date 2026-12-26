import type { Express } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ThinkingLevel, Type } from '@google/genai';
import { ai, formatApiError, ttsAi } from '../ai.ts';

const ALLOWED_GEMINI_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);
const ALLOWED_GOOGLE_LANGS = new Set(['en-US', 'en-GB', 'en-AU']);

interface CachedAudio {
  buffer: Buffer;
  contentType: string;
}

const serverAudioCache = new Map<string, CachedAudio>();
const DISK_CACHE_DIR = path.resolve(import.meta.dirname, '..', '..', '.cache', 'tts');

function getDiskCachePaths(key: string, contentType: string) {
  const hash = crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
  const ext = contentType.includes('mpeg') ? 'mp3' : 'wav';
  return {
    hash,
    file: path.join(DISK_CACHE_DIR, `${hash}.${ext}`),
  };
}

function getAudioCache(key: string, contentType: string): CachedAudio | null {
  const mem = serverAudioCache.get(key);
  if (mem) return mem;
  const { file } = getDiskCachePaths(key, contentType);
  try {
    if (fs.existsSync(file)) {
      const buffer = fs.readFileSync(file);
      if (buffer.length > 0) {
        const entry = { buffer, contentType };
        serverAudioCache.set(key, entry);
        return entry;
      }
    }
  } catch {
    // ignore disk cache read errors
  }
  return null;
}

function putAudioCache(key: string, value: CachedAudio) {
  if (serverAudioCache.size >= 240) {
    const oldest = serverAudioCache.keys().next().value;
    if (oldest) serverAudioCache.delete(oldest);
  }
  serverAudioCache.set(key, value);
  try {
    fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
    const { file } = getDiskCachePaths(key, value.contentType);
    fs.writeFileSync(file, value.buffer);
  } catch {
    // ignore disk cache write errors
  }
}

function clearAudioCache(): { removedFiles: number } {
  serverAudioCache.clear();
  let removedFiles = 0;
  try {
    if (fs.existsSync(DISK_CACHE_DIR)) {
      for (const name of fs.readdirSync(DISK_CACHE_DIR)) {
        if (name.endsWith('.wav') || name.endsWith('.mp3')) {
          fs.unlinkSync(path.join(DISK_CACHE_DIR, name));
          removedFiles++;
        }
      }
    }
  } catch {
    // ignore disk cache cleanup errors
  }
  return { removedFiles };
}

/**
 * Registers all API routes used by the `lingo` (Nghe & viết) mini-app.
 * Routes keep their original `/api/*` paths for full backward compatibility.
 */
export function registerLingoRoutes(app: Express) {
  app.post('/api/tts/cache/clear', (_req, res) => {
    const { removedFiles } = clearAudioCache();
    return res.json({ ok: true, removedFiles });
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const rawEngine = typeof req.body?.engine === 'string' ? req.body.engine : '';
      const engine =
        rawEngine === 'google' || rawEngine === 'voicestudio' ? rawEngine : 'gemini';
      const voiceParam = typeof req.body?.voice === 'string' ? req.body.voice.trim() : '';
      const style = typeof req.body?.style === 'string' ? req.body.style.trim().slice(0, 160) : '';

      if (!rawText) {
        return res.status(400).json({ error: 'Văn bản cần đọc không được để trống.' });
      }
      if (rawText.length > 480) {
        return res.status(400).json({ error: 'Đoạn cần đọc quá dài (tối đa 480 ký tự mỗi lượt).' });
      }

      if (engine === 'voicestudio') {
        const baseUrl = (process.env.VOICESTUDIO_URL || 'http://127.0.0.1:6868').replace(/\/+$/, '');
        const model = (process.env.VOICESTUDIO_MODEL || '').trim();
        const voice = (voiceParam || process.env.VOICESTUDIO_VOICE || '').trim();
        const cacheKey = `voicestudio:${baseUrl}:${model}:${voice}:${rawText}`;
        const hit = getAudioCache(cacheKey, 'audio/wav');
        if (hit) {
          res.setHeader('Content-Type', hit.contentType);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          return res.send(hit.buffer);
        }

        const payload: Record<string, string> = {
          input: rawText,
          response_format: 'wav',
        };
        if (model) payload.model = model;
        if (voice) payload.voice = voice;

        let upstream: Response;
        try {
          upstream = await fetch(`${baseUrl}/v1/audio/speech`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(8000),
          });
        } catch {
          return res.status(503).json({
            error: `Không kết nối được VoiceStudio tại ${baseUrl}. Hãy bật ứng dụng VoiceStudio hoặc chuyển sang giọng Google TTS.`,
          });
        }

        if (!upstream.ok) {
          return res.status(502).json({
            error: `VoiceStudio trả về mã lỗi ${upstream.status}.`,
          });
        }

        const contentType = upstream.headers.get('content-type') || 'audio/wav';
        const buf = Buffer.from(await upstream.arrayBuffer());
        putAudioCache(cacheKey, { buffer: buf, contentType });
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(buf);
      }

      if (engine === 'google') {
        const tl = ALLOWED_GOOGLE_LANGS.has(voiceParam) ? voiceParam : 'en-US';
        const cacheKey = `google:${tl}:${rawText}`;
        const hit = getAudioCache(cacheKey, 'audio/mpeg');
        if (hit) {
          res.setHeader('Content-Type', hit.contentType);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          return res.send(hit.buffer);
        }

        const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(rawText)}`;
        const upstream = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0',
            Referer: 'https://translate.google.com/',
          },
        });
        if (!upstream.ok) {
          return res.status(502).json({ error: `Google TTS trả về mã lỗi ${upstream.status}.` });
        }
        const arrayBuf = await upstream.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        putAudioCache(cacheKey, { buffer: buf, contentType: 'audio/mpeg' });
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(buf);
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Hãy dùng giọng Google TTS hoặc giọng trình duyệt.',
        });
      }

      const voiceName = ALLOWED_GEMINI_VOICES.has(voiceParam) ? voiceParam : 'Kore';
      const cacheKey = `gemini:${voiceName}:${style}:${rawText}`;
      const hit = getAudioCache(cacheKey, 'audio/wav');
      if (hit) {
        res.setHeader('Content-Type', hit.contentType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(hit.buffer);
      }

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
                speechMetadata: {
                  style: style || 'Clear, natural English narrator for language listening practice',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'Không nhận được dữ liệu âm thanh từ máy chủ giọng đọc.' });
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      putAudioCache(cacheKey, { buffer: wavBuffer, contentType: 'audio/wav' });
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(wavBuffer);
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/writing/review', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const draft = typeof req.body?.draft === 'string' ? req.body.draft.trim() : '';
      const targetLevel = typeof req.body?.targetLevel === 'string' ? req.body.targetLevel.trim() : 'B2';

      if (draft.length < 20) {
        return res.status(400).json({ error: 'Vui lòng viết ít nhất vài câu (tối thiểu 20 ký tự) để hệ thống chấm bài chi tiết.' });
      }
      if (draft.length > 5000) {
        return res.status(400).json({ error: 'Bài viết quá dài (tối đa 5.000 ký tự).' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Chưa cấu hình API key cho tính năng chấm bài AI. Hãy kiểm tra file .env.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Writing Prompt:\n${prompt || 'Free English writing practice'}\n\nTarget Level: ${targetLevel}\n\nStudent Draft:\n${draft}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an experienced English writing coach for Vietnamese learners. Evaluate the student English draft thoroughly and kindly. Write all explanations, summaries, and strengths in clear, natural Vietnamese. Keep corrected English phrases and the upgraded sample in crisp, natural English matching or slightly above the target CEFR level. Score each criterion from 1.0 to 9.0 (IELTS-style half-band scale like 6.5, 7.0). Identify up to 8 concrete, high-impact corrections.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallBand: { type: Type.STRING, description: 'Estimated band or CEFR rating, e.g. "Band 6.5 · B2"' },
              summaryVi: { type: Type.STRING, description: '2-3 sentence overall evaluation in Vietnamese' },
              scores: {
                type: Type.OBJECT,
                properties: {
                  grammar: { type: Type.NUMBER },
                  vocabulary: { type: Type.NUMBER },
                  coherence: { type: Type.NUMBER },
                  taskResponse: { type: Type.NUMBER },
                },
                required: ['grammar', 'vocabulary', 'coherence', 'taskResponse'],
              },
              strengthsVi: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              corrections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    original: { type: Type.STRING },
                    corrected: { type: Type.STRING },
                    reasonVi: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      enum: ['Ngữ pháp', 'Chính tả', 'Từ vựng', 'Tự nhiên hơn'],
                    },
                  },
                  required: ['original', 'corrected', 'reasonVi', 'category'],
                },
              },
              upgradedVersion: {
                type: Type.STRING,
                description: 'A natural, polished rewritten English version of the student draft',
              },
            },
            required: ['overallBand', 'summaryVi', 'scores', 'strengthsVi', 'corrections', 'upgradedVersion'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/lessons/generate', async (req, res) => {
    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const level = ['A2', 'B1', 'B2', 'C1'].includes(req.body?.level) ? req.body.level : 'B1';
      const length = req.body?.length === 'long' ? 'long' : 'medium';

      if (!topic || topic.length < 2) {
        return res.status(400).json({ error: 'Vui lòng nhập chủ đề bạn muốn tạo bài nghe.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Chưa cấu hình API key để tạo bài nghe mới. Bạn có thể chọn bài trong thư viện hoặc tự dán văn bản.',
        });
      }

      const sentenceTarget =
        length === 'long'
          ? '6 to 8 well-paced sentences across 4 paragraphs'
          : '4 to 5 well-paced sentences across 3 paragraphs';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create an engaging English listening & dictation passage about: "${topic}". CEFR Level: ${level}. Length: ${sentenceTarget}. Use natural spoken rhythm, clear punctuation, and practical vocabulary.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You design authentic English listening and dictation passages for Vietnamese learners. Return valid JSON only. The title and content must be in natural English. The description must be a brief 1-sentence summary in Vietnamese.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              content: { type: Type.STRING },
            },
            required: ['title', 'description', 'content'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        title: parsed.title || topic,
        description: parsed.description || `Bài luyện nghe chủ đề ${topic} (${level}).`,
        content: parsed.content || '',
        level,
        topic,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/vocab/lookup', async (req, res) => {
    try {
      const word = typeof req.body?.word === 'string' ? req.body.word.trim().slice(0, 60) : '';
      const context = typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 260) : '';

      if (!word) {
        return res.status(400).json({ error: 'Vui lòng nhập từ cần tra.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'Chưa cấu hình API key để tra từ tự động.' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Word: "${word}"${context ? `\nContext sentence: "${context}"` : ''}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a concise English-Vietnamese learner dictionary. Return IPA phonetic pronunciation, a crisp natural Vietnamese meaning (matching the context if given), and one clear everyday English example sentence.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              phonetic: { type: Type.STRING },
              meaningVi: { type: Type.STRING },
              example: { type: Type.STRING },
            },
            required: ['phonetic', 'meaningVi', 'example'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });
}
