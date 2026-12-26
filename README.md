# StudyHub

Nền tảng học tập dạng **module** kết hợp nhiều công cụ trong một ứng dụng duy nhất, dễ mở rộng khi thêm công cụ mới:

- **Luyện đề** (`src/apps/exam`): soạn/tách đề, trắc nghiệm và tự luận, đếm giờ, chấm điểm, xem giải thích, ôn câu sai và lưu lịch sử.
- **Nghe & viết** (`src/apps/lingo`): nghe chép chính tả, luyện viết có nhận xét AI, thư viện bài học, sổ từ vựng và ôn các câu khó.

## Chạy nhanh trên Windows

Nhấn đúp **`run.bat`**. Script sẽ cài dependencies nếu cần, build giao diện lần đầu, khởi động server tại `http://localhost:3000` và mở trình duyệt.

Nếu cổng 3000 đang bận:

```bat
set PORT=3001
run.bat
```

## Chạy bằng terminal

Yêu cầu Node.js 22.12+ (khuyến nghị bản LTS mới nhất).

```bash
npm install --legacy-peer-deps
npm run dev
```

Mở `http://localhost:3000`. Chế độ này dùng Express + Vite nên hỗ trợ đầy đủ giao diện và API.

### Lệnh khác

```bash
npm run typecheck  # kiểm tra TypeScript
npm test           # tự động chạy unit tests trong src/core và mọi src/apps/*
npm run build      # build production vào dist/
```

Chạy production thủ công trên Windows:

```bat
npm run build
set NODE_ENV=production
npm start
```

## Cấu hình AI & giọng đọc

Sao chép `.env.example` thành `.env` và điền `GEMINI_API_KEY` nếu muốn dùng giọng Gemini (mặc định: **Kore**), tạo bài nghe bằng AI, chấm bài viết và tra từ tự động. Audio đã tạo được **cache ra đĩa** tại `.cache/tts/` và **tải trước** ở nền để phát lại gần như tức thì. Không có API key vẫn có thể dùng **Luyện đề**, bài học có sẵn, Google TTS dự phòng và giọng đọc trình duyệt.

Nếu muốn dùng giọng đọc local từ [VoiceStudio](https://github.com/nasa8x/voice-studio) (khuyến nghị model **Kokoro** cho tốc độ nhanh), mở ứng dụng VoiceStudio ở `http://127.0.0.1:6868` rồi thêm vào `.env` nếu cần đổi cấu hình:

```env
VOICESTUDIO_URL="http://127.0.0.1:6868"
VOICESTUDIO_MODEL=""
VOICESTUDIO_VOICE=""
```

**Không commit `.env`** vì chứa khóa bí mật; `.gitignore` đã loại trừ file này.

## Cấu trúc mã nguồn

```text
Study/
├── src/
│   ├── App.tsx                  # Shell StudyHub: top bar, theme chung, router #hash, lazy keep-alive
│   ├── core/
│   │   ├── registry.ts          # Nơi duy nhất đăng ký các app con (code-splitting với React.lazy)
│   │   ├── types.ts             # Kiểu StudyAppDefinition / StudyAppProps
│   │   ├── storage.ts           # Helper localStorage an toàn + createAppStorage(appId)
│   │   ├── theme.ts             # Hook đồng bộ dark/light cho toàn bộ app
│   │   ├── AppLauncher.tsx      # Trang chọn ứng dụng (#home)
│   │   └── ErrorBoundary.tsx    # Cô lập lỗi từng app con
│   ├── apps/
│   │   ├── exam/                # Module Luyện đề
│   │   └── lingo/               # Module Nghe & viết
│   ├── index.css                # Giao diện dùng chung (--hub-header-h)
│   └── main.tsx                 # Entry point duy nhất
├── server/
│   ├── ai.ts                    # Gemini clients & xử lý lỗi dùng chung
│   └── routes/
│       └── lingo.ts             # API routes của module Nghe & viết
├── server.ts                    # Express entry point (mount routes + Vite/dist)
├── public/                      # Tài nguyên tĩnh dùng chung
├── package.json
├── run.bat
└── vite.config.ts
```

## Cách thêm một app học tập mới

1. Tạo thư mục `src/apps/<id>/App.tsx` export default component nhận `StudyAppProps` (`{ isActive, theme, onToggleTheme }`):
   - Khi `isActive` là `false`, tạm dừng timer/audio/keyboard shortcut toàn cục nếu có.
   - Dùng `createAppStorage('<id>')` từ `../../core/storage` để dữ liệu `localStorage` không đụng app khác.
   - Nếu app có header riêng sticky, đặt `top-[var(--hub-header-h)]` (hoặc `top-16`).
2. Thêm 1 mục vào mảng `STUDY_APPS` trong `src/core/registry.ts`:
   ```ts
   {
     id: 'flashcards',
     label: 'Flashcards',
     description: 'Ôn tập lặp lại ngắt quãng (SRS).',
     icon: Layers,
     accentClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
     component: lazy(() => import('../apps/flashcards/App')),
   }
   ```
3. *(Tuỳ chọn)* Nếu app cần backend API, tạo `server/routes/<id>.ts` (tái sử dụng `ai` từ `../ai.ts`), mount trong `server.ts`, và khuyên dùng prefix `/api/<id>/...`.
4. Unit test đặt ở `src/apps/<id>/utils/*.test.ts` sẽ tự động chạy khi gọi `npm test`.
