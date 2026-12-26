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
      pull_request_url TEXT
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS submissions_status_idx ON submissions(status)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS mailing_list (
      email TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    )`)
  ]);

  // Keep older databases compatible with the submission workflow.
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN reviewed_at TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN branch_name TEXT').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN pull_request_number INTEGER').run(); } catch { /* already present */ }
  try { await db.prepare('ALTER TABLE submissions ADD COLUMN pull_request_url TEXT').run(); } catch { /* already present */ }
}
