import { createContext } from 'react';

/**
 * The category whose colours the current service screen uses. Kept in its own
 * module so both serviceTheme (the provider) and useServicesTheme (which every
 * service component reads) can use it without importing each other.
 * Value shape: serviceTheme's CategoryDescriptor; null outside any provider.
 */
export type CategoryDescriptorValue = {
  name?: string | null;
  slug?: string | null;
  color?: string | null;
  key?: string | null;
} | null | undefined;

export const ThemeDescriptorContext = createContext<CategoryDescriptorValue>(null);
