/**
 * Line icons drawn on a 24×24 grid with a 1.75px stroke.
 * Each icon is a list of SVG path "d" strings. To add one, add an entry here.
 */
export const ICON_PATHS: Readonly<Record<string, readonly string[]>> = {
  dashboard: ['M4 4h6v7H4z', 'M14 4h6v4h-6z', 'M14 12h6v8h-6z', 'M4 15h6v5H4z'],
  wallet: [
    'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h14a1 1 0 0 1 1 1v3',
    'M3 6v12a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-3',
    'M21 12h-4a2 2 0 0 0 0 4h4z',
  ],
  'file-plus': [
    'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
    'M14 3v5h5',
    'M12 11v6',
    'M9 14h6',
  ],
  mail: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'm3 7 9 6 9-6'],
  banknote: [
    'M3 6h18v12H3z',
    'M12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
    'M6.5 12h.01',
    'M17.5 12h.01',
  ],
  deposit: ['M12 3v12', 'm7 10 5 5 5-5', 'M5 21h14'],
  withdraw: ['M12 15V3', 'm7 8 5-5 5 5', 'M5 21h14'],
  transfer: ['M4 8h15', 'm15 4 4 4-4 4', 'M20 16H5', 'm9 12-4 4 4 4'],
  users: [
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    'M3 20a6 6 0 0 1 12 0',
    'M16 4.3a3.5 3.5 0 0 1 0 6.4',
    'M18 14.2A6 6 0 0 1 21 20',
  ],
  clipboard: [
    'M9 3h6v4H9z',
    'M15 5h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3',
    'M9 12h6',
    'M9 16h4',
  ],
  logout: ['M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4', 'm15 16 4-4-4-4', 'M19 12H9'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  'chevron-down': ['m6 9 6 6 6-6'],
  'chevrons-left': ['m11 17-5-5 5-5', 'm18 17-5-5 5-5'],
  'chevrons-right': ['m13 17 5-5-5-5', 'm6 17 5-5-5-5'],
  user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
};
