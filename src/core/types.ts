import type { ComponentType, LazyExoticComponent } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

export interface StudyAppProps {
  /** True when this app is the currently visible workspace in StudyHub. */
  isActive: boolean;
  /** Shared StudyHub theme so every app stays visually consistent. */
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export interface StudyAppDefinition {
  /** Unique lowercase slug used in URL hash (`#<id>`) and storage keys. */
  id: string;
  /** Label shown in the top navigation bar and launcher card. */
  label: string;
  /** Short one-line summary shown in the StudyHub app launcher (`#home`). */
  description: string;
  /** Lucide icon component for the nav tab and launcher card. */
  icon: LucideIcon;
  /** Tailwind background/text classes for the launcher icon badge. */
  accentClass: string;
  /** Lazy-loaded root component of the mini-app. */
  component: LazyExoticComponent<ComponentType<StudyAppProps>>;
}
