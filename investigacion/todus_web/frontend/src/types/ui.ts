import type { ComponentType } from 'react';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}