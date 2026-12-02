import { defineConfig } from 'drizzle-kit';

// Recipe/roll tables live in src/store/schema.ts; Studio/auth/share/saved-design tables live in
// the app layer (PAT-245). Both share this migrations folder — never rewrite applied SQL.
export default defineConfig({
  dialect: 'sqlite',
  schema: ['./src/store/schema.ts', '../../server/persistence/schema.ts'],
  out: './migrations'
});
