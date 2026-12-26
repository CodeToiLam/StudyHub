import { GoogleGenAI } from '@google/genai';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 503,
      message:
        'Chưa kết nối được API key cho tính năng AI. Bạn có thể kiểm tra lại API key trong file .env hoặc dùng giọng Google / Trình duyệt.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    if (msg.includes('PerDay') || msg.includes('per day')) {
      return {
        status: 429,
        message:
          'API key Gemini (gói Free) đã hết lượt gọi trong ngày. Bạn có thể chuyển sang giọng trình duyệt Edge (Natural), Google TTS hoặc VoiceStudio Local.',
      };
    }
    return {
      status: 429,
      message:
        'Hệ thống đang chạm giới hạn lượt gọi tạm thời. Vui lòng thử lại sau ít giây hoặc chuyển sang giọng Google TTS.',
    };
  }
  return {
    status: 500,
    message: `Không thể xử lý yêu cầu lúc này (${msg.slice(0, 120)}).`,
  };
}
