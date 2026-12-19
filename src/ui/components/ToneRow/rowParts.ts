/** What the tone-row tool can show, in order (M9d). */
export const ROW_PARTS = ['forms', 'matrix', 'groups'] as const;
export type RowPart = (typeof ROW_PARTS)[number];
