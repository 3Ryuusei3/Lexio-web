/**
 * Stand-in for `@supabase/storage-js` (vite.config.ts, `resolve.alias`): the
 * game keeps no files in Supabase, but supabase-js always brings its storage
 * client (28 kB with what it needs). To use `supabase.storage`, take the
 * alias out.
 */
export class StorageClient {}
export class StorageApiError extends Error {}
