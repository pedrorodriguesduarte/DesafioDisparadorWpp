import { getDatabase } from '../database/connection';
import { wsManager } from '../config/websocket';

export interface Log {
  id: number;
  timestamp: string;
  type: string;
  message: string;
  details?: string;
}

export class LogRepository {
  static async create(type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR', message: string, details?: string): Promise<Log> {
    const db = await getDatabase();
    const result = await db.run(
      'INSERT INTO logs (type, message, details) VALUES (?, ?, ?)',
      [type, message, details || null]
    );

    const logId = result.lastID!;
    const log = await db.get<Log>('SELECT * FROM logs WHERE id = ?', [logId]);

    if (log) {
      wsManager.broadcast('NEW_LOG', log);
    }

    return log!;
  }

  static async findAll(
    limit: number = 100,
    offset: number = 0,
    typeFilter?: string,
    searchFilter?: string
  ): Promise<{ logs: Log[]; total: number }> {
    const db = await getDatabase();

    let query = 'SELECT * FROM logs WHERE 1=1';
    let countQuery = 'SELECT COUNT(*) as total FROM logs WHERE 1=1';
    const params: any[] = [];

    if (typeFilter && typeFilter !== 'ALL') {
      query += ' AND type = ?';
      countQuery += ' AND type = ?';
      params.push(typeFilter);
    }

    if (searchFilter) {
      query += ' AND (message LIKE ? OR details LIKE ?)';
      countQuery += ' AND (message LIKE ? OR details LIKE ?)';
      params.push(`%${searchFilter}%`, `%${searchFilter}%`);
    }

    query += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?';
    const finalParams = [...params, limit, offset];

    const logs = await db.all<Log[]>(query, finalParams);
    const countResult = await db.get<{ total: number }>(countQuery, params);

    return {
      logs: logs || [],
      total: countResult?.total || 0,
    };
  }

  static async clear(): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM logs');
    wsManager.broadcast('LOGS_CLEARED', {});
  }
}
