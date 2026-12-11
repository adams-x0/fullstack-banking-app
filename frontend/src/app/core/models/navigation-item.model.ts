/**
 * One entry in the sidebar.
 *
 * A plain item is a link to `route`.
 * An item with `children` is an expandable group: it is a button, not a link,
 * and `route` is the path prefix its children share. The group opens by itself
 * when the current page is inside that prefix.
 */
export interface NavigationItem {
  label: string;
  route: string;
  /** Name of an icon in shared/components/icon/icon-paths.ts. */
  icon?: string;
  children?: readonly NavigationItem[];
}
