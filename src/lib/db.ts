type Database = D1Database;

export async function ensureSchema(db: Database) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT NOT NULL,
      email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      reviewed_at TEXT,
      branch_name TEXT,
      pull_request_number INTEGER,
      pull_request_url TEXT,
      last_successful_check TEXT,
      last_failed_check TEXT,
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL DEFAULT 'active',
      verification_error TEXT,
      removal_branch_name TEXT,
      removal_pull_request_number INTEGER,
      removal_pull_request_url TEXT
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS submissions_status_idx ON submissions(status)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS mailing_list (
      email TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS visitor_counter (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0)
    )`),
  ]);
  const counterColumns = await db.prepare('PRAGMA table_info(visitor_counter)').all<{ name: string }>();
  const counterColumn = counterColumns.results?.some((column) => column.name === 'total') ? 'total' : 'count';
  await db.prepare(`INSERT OR IGNORE INTO visitor_counter (id, ${counterColumn}) VALUES (1, 0)`).run();

  // Keep older databases compatible with the submission workflow.
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN reviewed_at TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN branch_name TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN pull_request_number INTEGER').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN pull_request_url TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN last_successful_check TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN last_failed_check TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN consecutive_failures INTEGER NOT NULL DEFAULT 0').run(); } catch { /* already present */ }
  try { await db.prepare("ALTER TABLE submissions ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'active'").run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN verification_error TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN removal_branch_name TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN removal_pull_request_number INTEGER').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN removal_pull_request_url TEXT').run(); } catch { /* already present */ }
}

export async function visitorCounterColumn(db: Database): Promise<'count' | 'total'> {
  const columns = await db.prepare('PRAGMA table_info(visitor_counter)').all<{ name: string }>();
  return columns.results?.some((column) => column.name === 'total') ? 'total' : 'count';
}
