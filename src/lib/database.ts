import { Directory, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';

let database: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * The phone's local database: every captured photo with its upload state, the
 * changes (new projects, edits, collections) and markup waiting to be sent. It is the source of
 * truth for work JobLens doesn't have yet. Downloaded data is saved by TanStack Query.
 */
export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  database ??= openAndMigrate();

  return database;
}

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('joblens.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS captures (
      id TEXT PRIMARY KEY NOT NULL,
      project_public_id TEXT NOT NULL,
      project_name TEXT NOT NULL,
      file_uri TEXT NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      captured_at TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      location_accuracy REAL,
      idempotency_key TEXT NOT NULL,
      session_key TEXT,
      media_public_id TEXT,
      state TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS captures_state ON captures (state, next_attempt_at);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pending_changes (
      id TEXT PRIMARY KEY NOT NULL,
      kind TEXT NOT NULL,
      project_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      state TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      created_at INTEGER NOT NULL
    );
    -- Markup saved on this phone and not sent yet (version 9 in the phone app spec): one row
    -- a photo. A photo that hasn't uploaded is known by its capture id until JobLens has it.
    CREATE TABLE IF NOT EXISTS markup_saves (
      id TEXT PRIMARY KEY NOT NULL,
      project_public_id TEXT NOT NULL,
      capture_id TEXT,
      media_public_id TEXT,
      annotation_data TEXT NOT NULL,
      base_version INTEGER NOT NULL,
      image_uri TEXT,
      state TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      account_id TEXT,
      updated_at INTEGER NOT NULL
    );
  `);

  // Downloaded projects, details and sections used to be saved in tables here. They are now
  // TanStack Query's saved cache (`lib/query-persister.ts`), so the old tables are removed.
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((version?.user_version ?? 0) < 2) {
    await db.execAsync(`
      DROP TABLE IF EXISTS projects;
      DROP TABLE IF EXISTS project_details;
      DROP TABLE IF EXISTS project_sections;
      PRAGMA user_version = 2;
    `);
  }

  // Chat photos (version 5 in the phone app spec): a photo sent in a chat message waits for
  // its message, then uploads into it. Columns are added when missing rather than behind a
  // version number, so this runs whichever order the other features' migrations arrive in.
  const captureColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(captures)');
  const has = (column: string) => captureColumns.some((row) => row.name === column);
  if (!has('chat_client_key'))
    await db.execAsync('ALTER TABLE captures ADD COLUMN chat_client_key TEXT');
  if (!has('chat_message_id'))
    await db.execAsync('ALTER TABLE captures ADD COLUMN chat_message_id TEXT');
  // Photos taken with camera tags on remember them (a JSON list of tag ids) until they upload.
  if (!has('tag_ids')) await db.execAsync('ALTER TABLE captures ADD COLUMN tag_ids TEXT');
  // Photos and changes remember the account that made them, so only that account sends them.
  if (!has('account_id')) await db.execAsync('ALTER TABLE captures ADD COLUMN account_id TEXT');
  const changeColumns = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(pending_changes)',
  );
  if (!changeColumns.some((row) => row.name === 'account_id'))
    await db.execAsync('ALTER TABLE pending_changes ADD COLUMN account_id TEXT');
  // Tags changed after a photo started uploading: the ones it was sent with, to fix once accepted.
  if (!has('tags_sent')) await db.execAsync('ALTER TABLE captures ADD COLUMN tags_sent TEXT');

  // How each photo was added, sent with its upload. Before this, only the camera saved a position.
  if (!has('capture_source')) {
    await db.execAsync(`
      ALTER TABLE captures ADD COLUMN capture_source TEXT;
      UPDATE captures SET capture_source = 'phone_camera' WHERE latitude IS NOT NULL;
    `);
  }

  return db;
}

/** Remove every photo, change and saved detail on this phone, after the user confirms. */
export async function clearLocalData(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(
    'DELETE FROM captures; DELETE FROM pending_changes; DELETE FROM markup_saves; DELETE FROM meta;',
  );

  for (const name of ['captures', 'markup']) {
    const directory = new Directory(Paths.document, name);
    if (directory.exists) {
      directory.delete();
    }
  }
}
