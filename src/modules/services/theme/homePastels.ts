import type { ServiceCategoryTheme } from './serviceTheme';

/**
 * Explore tile colour on Services Home. It is the same tint the category's own
 * pages open with (the top of their header gradient), so a tile and the screen
 * it leads to always match. A colour set for the tile in Home Screen
 * Management still wins. The same category always gives the same colour.
 */
export function homeTilePastel(theme: Pick<ServiceCategoryTheme, 'headerGradient'>, managerColor?: string | null): string {
  return managerColor || theme.headerGradient[0];
}
