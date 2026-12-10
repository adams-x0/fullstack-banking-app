/**
 * Application branding. Change the name here and it updates everywhere
 * (layouts, sidebar, page titles). Keep in sync with the <title> in src/index.html.
 */
export const APP_BRAND = {
  name: 'Arcstone Bank',
  shortName: 'Arcstone',
  tagline: 'Banking built on trust',
  logoPath: 'images/logo.svg',
} as const;

/** Builds a browser tab title such as "My Accounts | Arcstone Bank". */
export function pageTitle(page: string): string {
  return `${page} | ${APP_BRAND.name}`;
}
