import { lazy } from 'react';
import { AudioLines, BookOpenCheck } from 'lucide-react';
import type { StudyAppDefinition } from './types';

/**
 * Central registry for all StudyHub mini-apps.
 *
 * To add a new study app:
 * 1. Create `src/apps/<id>/App.tsx` exporting a default component accepting `StudyAppProps`.
 * 2. Add one entry below with `lazy(() => import('../apps/<id>/App'))`.
 * 3. (Optional) Register backend routes in `server/routes/<id>.ts` and mount in `server.ts`.
 */
export const STUDY_APPS: readonly StudyAppDefinition[] = [
  {
    id: 'exam',
    label: 'Luyện đề',
    description: 'Soạn/tách đề thông minh, làm trắc nghiệm & tự luận có đếm giờ, chấm điểm và lưu lịch sử.',
    icon: BookOpenCheck,
    accentClass: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
    component: lazy(() => import('../apps/exam/App')),
  },
  {
    id: 'lingo',
    label: 'Nghe & viết',
    description: 'Nghe chép chính tả tách cụm, luyện viết có góp ý AI, thư viện bài học và sổ từ vựng.',
    icon: AudioLines,
    accentClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
    component: lazy(() => import('../apps/lingo/App')),
  },
];

export const DEFAULT_APP_ID = STUDY_APPS[0].id;
