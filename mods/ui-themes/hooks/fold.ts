// Folding limits and policy for the ui-themes mod. A theme JSON may override any field with a
// `fold` object; register.tsx copies that onto FOLD on every theme load.
//
// `verbose` folds tool cards and results even in the verbose view (settings.json
// `viewMode: "verbose"`, or --verbose). Claude Code reports `isExpanded: true` for every row in
// that view (the prop is the OR of the ctrl+o transcript and verbose), so without this switch a
// verbose session would draw every long output whole. With it off, a fold follows `isExpanded`
// alone. In the default view `isExpanded` mirrors ctrl+o, and a fold always yields to it.
export const FOLD = {
  /** Body rows a tool card shows before folding; 0 shows every row. */
  cards: 10,
  /** Lines a fenced reply code block shows before folding; 0 shows every line. */
  code: 12,
  /** Fold tool output in the verbose view too (default), though Claude Code reports it expanded. */
  verbose: true,
}

export type FoldConfig = {
  cards?: number
  code?: number
  verbose?: boolean
}

/** Copies a theme's `fold` block onto FOLD, resetting every field a missing/invalid block omits. */
export function applyFold(cfg: unknown): void {
  const f = cfg && typeof cfg === 'object' ? (cfg as FoldConfig) : {}
  FOLD.cards = typeof f.cards === 'number' && Number.isFinite(f.cards) && f.cards >= 0 ? Math.floor(f.cards) : 10
  FOLD.code = typeof f.code === 'number' && Number.isFinite(f.code) && f.code >= 0 ? Math.floor(f.code) : 12
  FOLD.verbose = typeof f.verbose === 'boolean' ? f.verbose : true
}
