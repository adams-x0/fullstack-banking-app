/**
 * Responsive breakpoints in pixels. Must match src/styles/responsive.css.
 *   mobile   0 – 767
 *   tablet   768 – 1023
 *   desktop  1024+
 *   wide     1280+
 */
export const BREAKPOINTS = {
  tablet: 768,
  desktop: 1024,
  wide: 1280,
} as const;

/** Media queries for use with window.matchMedia(). */
export const MEDIA_QUERIES = {
  mobile: `(max-width: ${BREAKPOINTS.tablet - 1}px)`,
  belowDesktop: `(max-width: ${BREAKPOINTS.desktop - 1}px)`,
  desktop: `(min-width: ${BREAKPOINTS.desktop}px)`,
} as const;
