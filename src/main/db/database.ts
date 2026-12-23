import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { MediaKind } from '../../shared/formats';
import {
  type AppSettings,
  DEFAULT_SETTINGS,
  type LibraryItem,
  type MediaInfo,
  type Playlist,
  type PlaylistItem,
  type WatchedFolder,
} from '../../shared/types';

export class LocalDatabase {
  private db: Database | null = null;
  private dbPath = '';
  private saveTimer: NodeJS.Timeout | null = null;

  public async init(userDataPath: string): Promise<void> {
    fs.mkdirSync(userDataPath, { recursive: true });
    this.dbPath = path.join(userDataPath, 'library.sqlite');

    const SQL: SqlJsStatic = await initSqlJs({
      locateFile: (file: string) => {
        // Resolve sql-wasm.wasm reliably both in dev and packaged app
        const candidates = [
          path.join(__dirname, '..', '..', '..', 'node_modules', 'sql.js', 'dist', file),
          path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file),
          process.resourcesPath ? path.join(process.resourcesPath, 'sqljs', file) : '',
        ].filter(Boolean);
        for (const c of candidates) {
          if (fs.existsSync(c)) return c;
        }
        return file;
      },
    });

    if (fs.existsSync(this.dbPath)) {
      try {
        const buffer = await fs.promises.readFile(this.dbPath);
        this.db = new SQL.Database(buffer);
      } catch {
        this.db = new SQL.Database();
      }
    } else {
      this.db = new SQL.Database();
    }

    this.createSchema();
    this.persistSync();
  }

  private createSchema(): void {
    if (!this.db) return;
    this.db.run(`
      CREATE TABLE IF NOT EXISTS library (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_path TEXT UNIQUE NOT NULL,
        file_name TEXT NOT NULL,
        kind TEXT NOT NULL,
        extension TEXT NOT NULL,
        container TEXT,
        codec TEXT,
        width INTEGER,
        height INTEGER,
        duration REAL,
        fps REAL,
        bit_depth INTEGER,
        hdr_format TEXT,
        file_size INTEGER NOT NULL DEFAULT 0,
        device_hint TEXT,
        last_position REAL NOT NULL DEFAULT 0,
        last_opened_at INTEGER,
        play_count INTEGER NOT NULL DEFAULT 0,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS playlists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS playlist_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        playlist_id INTEGER NOT NULL,
        file_path TEXT NOT NULL,
        position INTEGER NOT NULL,
        added_at INTEGER NOT NULL,
        FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS watched_folders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        folder_path TEXT UNIQUE NOT NULL,
        label TEXT NOT NULL,
        added_at INTEGER NOT NULL,
        last_scanned_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_library_kind ON library(kind);
      CREATE INDEX IF NOT EXISTS idx_library_last_opened ON library(last_opened_at DESC);
      CREATE INDEX IF NOT EXISTS idx_playlist_items_pid ON playlist_items(playlist_id, position);
    `);
  }

  private schedulePersist(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistSync();
    }, 500);
  }

  public persistSync(): void {
    if (!this.db || !this.dbPath) return;
    try {
      const data = this.db.export();
      const tmp = `${this.dbPath}.tmp`;
      fs.writeFileSync(tmp, Buffer.from(data));
      fs.renameSync(tmp, this.dbPath);
    } catch {
      // ignore save errors during shutdown
    }
  }

  private queryAll<T>(sql: string, params: Array<string | number | null> = []): T[] {
    if (!this.db) return [];
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }

  private run(sql: string, params: Array<string | number | null> = []): void {
    if (!this.db) return;
    this.db.run(sql, params);
    this.schedulePersist();
  }

  private mapLibraryRow(row: Record<string, unknown>): LibraryItem {
    return {
      id: Number(row.id),
      filePath: String(row.file_path),
      fileName: String(row.file_name),
      kind: String(row.kind) as MediaKind,
      extension: String(row.extension),
      container: row.container ? String(row.container) : null,
      codec: row.codec ? String(row.codec) : null,
      width: row.width != null ? Number(row.width) : null,
      height: row.height != null ? Number(row.height) : null,
      duration: row.duration != null ? Number(row.duration) : null,
      fps: row.fps != null ? Number(row.fps) : null,
      bitDepth: row.bit_depth != null ? Number(row.bit_depth) : null,
      hdrFormat: row.hdr_format ? String(row.hdr_format) : null,
      fileSize: Number(row.file_size || 0),
      deviceHint: row.device_hint ? String(row.device_hint) : null,
      lastPosition: Number(row.last_position || 0),
      lastOpenedAt: row.last_opened_at != null ? Number(row.last_opened_at) : null,
      playCount: Number(row.play_count || 0),
      addedAt: Number(row.added_at || 0),
    };
  }

  public upsertMediaInfo(info: MediaInfo, markOpened = false): void {
    const now = Date.now();
    const pv = info.primaryVideo;
    const pa = info.primaryAudio;
    const im = info.imageMeta;
    const codec = pv?.codecName || pa?.codecName || im?.format || null;
    const width = pv?.width || im?.width || null;
    const height = pv?.height || im?.height || null;
    const bitDepth = pv?.bitDepth || pa?.bitDepth || im?.bitDepth || null;
    const hdrFormat = pv?.hdrFormat || null;

    const existing = this.queryAll<{ id: number; play_count: number; last_position: number }>(
      'SELECT id, play_count, last_position FROM library WHERE file_path = ?',
      [info.filePath]
    )[0];

    if (existing) {
      this.run(
        `UPDATE library SET
          file_name = ?, kind = ?, extension = ?, container = ?, codec = ?,
          width = ?, height = ?, duration = ?, fps = ?, bit_depth = ?,
          hdr_format = ?, file_size = ?, device_hint = ?,
          last_opened_at = CASE WHEN ? = 1 THEN ? ELSE last_opened_at END,
          play_count = CASE WHEN ? = 1 THEN play_count + 1 ELSE play_count END
        WHERE file_path = ?`,
        [
          info.fileName,
          info.detectedKind,
          info.extension,
          info.containerFormat || null,
          codec,
          width,
          height,
          info.duration ?? null,
          pv?.frameRate ?? null,
          bitDepth,
          hdrFormat,
          info.fileSize,
          info.deviceHint || null,
          markOpened ? 1 : 0,
          now,
          markOpened ? 1 : 0,
          info.filePath,
        ]
      );
    } else {
      this.run(
        `INSERT INTO library (
          file_path, file_name, kind, extension, container, codec,
          width, height, duration, fps, bit_depth, hdr_format,
          file_size, device_hint, last_position, last_opened_at, play_count, added_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        [
          info.filePath,
          info.fileName,
          info.detectedKind,
          info.extension,
          info.containerFormat || null,
          codec,
          width,
          height,
          info.duration ?? null,
          pv?.frameRate ?? null,
          bitDepth,
          hdrFormat,
          info.fileSize,
          info.deviceHint || null,
          markOpened ? now : null,
          markOpened ? 1 : 0,
          now,
        ]
      );
    }
  }

  public updatePlaybackPosition(filePath: string, position: number, duration?: number): void {
    const safePos = duration && position > duration - 5 ? 0 : Math.max(0, position);
    this.run('UPDATE library SET last_position = ? WHERE file_path = ?', [safePos, filePath]);
  }

  public getLastPosition(filePath: string): number {
    const rows = this.queryAll<{ last_position: number }>(
      'SELECT last_position FROM library WHERE file_path = ?',
      [filePath]
    );
    return rows[0]?.last_position || 0;
  }

  public getLibrary(filter: { kind?: MediaKind | 'all'; search?: string; limit?: number } = {}): LibraryItem[] {
    const clauses: string[] = [];
    const params: Array<string | number | null> = [];

    if (filter.kind && filter.kind !== 'all') {
      clauses.push('kind = ?');
      params.push(filter.kind);
    }
    if (filter.search && filter.search.trim()) {
      clauses.push('(file_name LIKE ? OR file_path LIKE ? OR codec LIKE ? OR hdr_format LIKE ? OR device_hint LIKE ?)');
      const q = `%${filter.search.trim()}%`;
      params.push(q, q, q, q, q);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(500, Math.max(1, filter.limit || 200));
    params.push(limit);

    const rows = this.queryAll<Record<string, unknown>>(
      `SELECT * FROM library ${where} ORDER BY COALESCE(last_opened_at, added_at) DESC LIMIT ?`,
      params
    );
    return rows.map((r) => this.mapLibraryRow(r));
  }

  public getRecent(limit = 30): LibraryItem[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM library WHERE last_opened_at IS NOT NULL ORDER BY last_opened_at DESC LIMIT ?',
      [Math.min(100, limit)]
    );
    return rows.map((r) => this.mapLibraryRow(r));
  }

  public removeFromLibrary(filePath: string): void {
    this.run('DELETE FROM library WHERE file_path = ?', [filePath]);
  }

  public clearRecent(): void {
    this.run('UPDATE library SET last_opened_at = NULL, last_position = 0');
  }

  public clearAllData(): void {
    this.run('DELETE FROM playlist_items');
    this.run('DELETE FROM playlists');
    this.run('DELETE FROM watched_folders');
    this.run('DELETE FROM library');
    this.persistSync();
  }

  // Playlists
  public getPlaylists(): Playlist[] {
    const rows = this.queryAll<Record<string, unknown>>(`
      SELECT p.*, COUNT(pi.id) AS item_count
      FROM playlists p
      LEFT JOIN playlist_items pi ON pi.playlist_id = p.id
      GROUP BY p.id
      ORDER BY p.updated_at DESC
    `);
    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      description: String(r.description || ''),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      itemCount: Number(r.item_count || 0),
    }));
  }

  public createPlaylist(name: string, description = ''): Playlist {
    const now = Date.now();
    this.run(
      'INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [name.trim().slice(0, 120) || 'Untitled Playlist', description.slice(0, 400), now, now]
    );
    const id = Number(this.queryAll<{ id: number }>('SELECT last_insert_rowid() AS id')[0]?.id || 0);
    return { id, name: name.trim(), description, createdAt: now, updatedAt: now, itemCount: 0 };
  }

  public renamePlaylist(id: number, name: string): void {
    this.run('UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?', [
      name.trim().slice(0, 120) || 'Untitled Playlist',
      Date.now(),
      id,
    ]);
  }

  public deletePlaylist(id: number): void {
    this.run('DELETE FROM playlist_items WHERE playlist_id = ?', [id]);
    this.run('DELETE FROM playlists WHERE id = ?', [id]);
  }

  public getPlaylistItems(playlistId: number): PlaylistItem[] {
    const rows = this.queryAll<Record<string, unknown>>(
      `SELECT pi.id AS pi_id, pi.playlist_id, pi.file_path AS pi_path, pi.position, pi.added_at AS pi_added,
              l.*
       FROM playlist_items pi
       LEFT JOIN library l ON l.file_path = pi.file_path
       WHERE pi.playlist_id = ?
       ORDER BY pi.position ASC, pi.id ASC`,
      [playlistId]
    );
    return rows.map((r) => ({
      id: Number(r.pi_id),
      playlistId: Number(r.playlist_id),
      filePath: String(r.pi_path),
      position: Number(r.position),
      addedAt: Number(r.pi_added),
      media: r.id != null ? this.mapLibraryRow(r) : null,
    }));
  }

  public addToPlaylist(playlistId: number, filePath: string): void {
    const maxPos =
      this.queryAll<{ m: number }>(
        'SELECT COALESCE(MAX(position), -1) AS m FROM playlist_items WHERE playlist_id = ?',
        [playlistId]
      )[0]?.m ?? -1;
    this.run(
      'INSERT INTO playlist_items (playlist_id, file_path, position, added_at) VALUES (?, ?, ?, ?)',
      [playlistId, filePath, maxPos + 1, Date.now()]
    );
    this.run('UPDATE playlists SET updated_at = ? WHERE id = ?', [Date.now(), playlistId]);
  }

  public removeFromPlaylist(itemId: number): void {
    this.run('DELETE FROM playlist_items WHERE id = ?', [itemId]);
  }

  // Watched Folders
  public getWatchedFolders(): WatchedFolder[] {
    return this.queryAll<Record<string, unknown>>(
      'SELECT * FROM watched_folders ORDER BY added_at DESC'
    ).map((r) => ({
      id: Number(r.id),
      folderPath: String(r.folder_path),
      label: String(r.label),
      addedAt: Number(r.added_at),
      lastScannedAt: r.last_scanned_at != null ? Number(r.last_scanned_at) : null,
    }));
  }

  public addWatchedFolder(folderPath: string): WatchedFolder {
    const now = Date.now();
    const label = path.basename(folderPath) || folderPath;
    this.run(
      'INSERT OR IGNORE INTO watched_folders (folder_path, label, added_at) VALUES (?, ?, ?)',
      [folderPath, label, now]
    );
    const row = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM watched_folders WHERE folder_path = ?',
      [folderPath]
    )[0];
    return {
      id: Number(row.id),
      folderPath: String(row.folder_path),
      label: String(row.label),
      addedAt: Number(row.added_at),
      lastScannedAt: row.last_scanned_at != null ? Number(row.last_scanned_at) : null,
    };
  }

  public markFolderScanned(folderPath: string): void {
    this.run('UPDATE watched_folders SET last_scanned_at = ? WHERE folder_path = ?', [
      Date.now(),
      folderPath,
    ]);
  }

  public removeWatchedFolder(id: number): void {
    this.run('DELETE FROM watched_folders WHERE id = ?', [id]);
  }

  // Settings
  public getSettings(): AppSettings {
    const rows = this.queryAll<{ key: string; value: string }>('SELECT key, value FROM settings');
    const out: AppSettings = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      try {
        if (row.key in out) {
          (out as unknown as Record<string, unknown>)[row.key] = JSON.parse(row.value);
        }
      } catch {
        // ignore invalid setting entry
      }
    }
    return out;
  }

  public updateSettings(partial: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const merged: AppSettings = { ...current, ...partial };
    for (const [k, v] of Object.entries(partial)) {
      if (k in DEFAULT_SETTINGS) {
        this.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, JSON.stringify(v)]);
      }
    }
    return merged;
  }

  public close(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.persistSync();
    this.db?.close();
    this.db = null;
  }
}
