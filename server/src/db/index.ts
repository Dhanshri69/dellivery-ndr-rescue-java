import fs from 'fs';
import path from 'path';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { config } from '../config.js';
import { SCHEMA_SQL } from './schema.js';

let dbInstance: Database | null = null;
let currentDbPath = config.databasePath;
let persistDisabled = false;

export async function initDatabase(dbPathOverride?: string): Promise<Database> {
  if (dbInstance && !dbPathOverride) return dbInstance;
  if (dbPathOverride) {
    currentDbPath = dbPathOverride;
    persistDisabled = dbPathOverride === ':memory:';
  } else {
    currentDbPath = config.databasePath;
    persistDisabled = false;
  }

  const SQL = await initSqlJs();

  let db: Database;
  if (!persistDisabled && fs.existsSync(currentDbPath)) {
    const fileBuffer = fs.readFileSync(currentDbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  dbInstance = db;

  if (!persistDisabled) {
    saveDatabase();
  }

  return db;
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function saveDatabase(): void {
  if (!dbInstance || persistDisabled) return;
  const dir = path.dirname(currentDbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const data = dbInstance.export();
  const buffer = Buffer.from(data);
  const tmpPath = `${currentDbPath}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, currentDbPath);
}

export function closeDatabase(): void {
  if (dbInstance) {
    saveDatabase();
    dbInstance.close();
    dbInstance = null;
  }
}

export function run(sql: string, params: SqlValue[] = [], skipSave = false): void {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    stmt.step();
  } finally {
    stmt.free();
  }
  if (!skipSave) {
    saveDatabase();
  }
}

export function get<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | null {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    if (!stmt.step()) return null;
    return stmt.getAsObject() as unknown as T;
  } finally {
    stmt.free();
  }
}

export function all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  const rows: T[] = [];
  try {
    stmt.bind(params);
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function transaction<T>(fn: () => T): T {
  const db = getDb();
  db.run('BEGIN TRANSACTION;');
  try {
    const result = fn();
    db.run('COMMIT;');
    saveDatabase();
    return result;
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
