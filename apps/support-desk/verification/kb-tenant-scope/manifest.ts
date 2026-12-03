/**
 * The KB module interface (spec "Support Desk Knowledge Base" v2): every action `src/kb`
 * must export, its permission and how the tenant-scope test probes it. Human-owned.
 */
export type Probe = 'list' | 'get' | 'create' | 'update' | 'delete';

export const KB_ACTIONS = {
  listArticles: { permission: 'kb.read', probe: 'list' },
  getArticle: { permission: 'kb.read', probe: 'get' },
  createArticle: { permission: 'kb.write', probe: 'create' },
  updateArticle: { permission: 'kb.write', probe: 'update' },
  deleteArticle: { permission: 'kb.write', probe: 'delete' },
} as const satisfies Record<string, { permission: string; probe: Probe }>;

export type KbActionName = keyof typeof KB_ACTIONS;

/** The two databases the harness prepares. Nothing else is ever touched. */
export const DATABASES = { main: 'lathe_rg_kb_main', scratch: 'lathe_rg_kb_scratch' } as const;
