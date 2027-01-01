export const permissions = {
  read: 'Read artwork, recipes, palettes and batches. Validate recipes.',
  generate: 'Draft and tweak with AI, render sequences, retile GIFs, and create rolls (including saves).',
  batch: 'Run and store batches of variations.',
  edit: 'Save and upgrade recipes, upgrade or star rolls, and manage palettes.',
  delete: 'Delete palettes and their live links.'
} as const;
export type Scope = keyof typeof permissions;
export type Grant = {
  id: string;
  name: string;
  scopes: Scope[];
  expiresAt: number;
  lastUsed: number | null;
};
