import { getDatabase } from '../database/connection';
import { wsManager } from '../config/websocket';

export interface Contact {
  id: number;
  nome: string;
  whatsapp: string;
  created_at: string;
}

export class ContactRepository {
  static async create(nome: string, whatsapp: string): Promise<Contact> {
    const db = await getDatabase();
    const result = await db.run(
      'INSERT INTO contatos (nome, whatsapp) VALUES (?, ?)',
      [nome, whatsapp]
    );
    const newContact = await db.get<Contact>('SELECT * FROM contatos WHERE id = ?', [result.lastID]);
    wsManager.broadcast('CONTACTS_CHANGED', {});
    return newContact!;
  }

  static async update(id: number, nome: string, whatsapp: string): Promise<Contact | null> {
    const db = await getDatabase();
    await db.run(
      'UPDATE contatos SET nome = ?, whatsapp = ? WHERE id = ?',
      [nome, whatsapp, id]
    );
    const updated = await db.get<Contact>('SELECT * FROM contatos WHERE id = ?', [id]);
    wsManager.broadcast('CONTACTS_CHANGED', {});
    return updated || null;
  }

  static async delete(id: number): Promise<boolean> {
    const db = await getDatabase();
    const result = await db.run('DELETE FROM contatos WHERE id = ?', [id]);
    const affected = (result.changes ?? 0) > 0;
    if (affected) {
      wsManager.broadcast('CONTACTS_CHANGED', {});
    }
    return affected;
  }

  static async deleteMany(ids: number[]): Promise<number> {
    if (ids.length === 0) return 0;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const result = await db.run(`DELETE FROM contatos WHERE id IN (${placeholders})`, ids);
    const changes = result.changes ?? 0;
    if (changes > 0) {
      wsManager.broadcast('CONTACTS_CHANGED', {});
    }
    return changes;
  }

  static async findById(id: number): Promise<Contact | null> {
    const db = await getDatabase();
    const contact = await db.get<Contact>('SELECT * FROM contatos WHERE id = ?', [id]);
    return contact || null;
  }

  static async findByWhatsapp(whatsapp: string): Promise<Contact | null> {
    const db = await getDatabase();
    const contact = await db.get<Contact>('SELECT * FROM contatos WHERE whatsapp = ?', [whatsapp]);
    return contact || null;
  }

  static async findAll(
    limit: number = 50,
    offset: number = 0,
    search?: string
  ): Promise<{ contacts: Contact[]; total: number }> {
    const db = await getDatabase();
    let query = 'SELECT * FROM contatos WHERE 1=1';
    let countQuery = 'SELECT COUNT(*) as total FROM contatos WHERE 1=1';
    const params: any[] = [];

    if (search) {
      query += ' AND (nome LIKE ? OR whatsapp LIKE ?)';
      countQuery += ' AND (nome LIKE ? OR whatsapp LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY nome ASC LIMIT ? OFFSET ?';
    const finalParams = [...params, limit, offset];

    const contacts = await db.all<Contact[]>(query, finalParams);
    const countResult = await db.get<{ total: number }>(countQuery, params);

    return {
      contacts: contacts || [],
      total: countResult?.total || 0,
    };
  }

  static async getAllRaw(): Promise<Contact[]> {
    const db = await getDatabase();
    return db.all<Contact[]>('SELECT * FROM contatos ORDER BY nome ASC');
  }

  static async count(): Promise<number> {
    const db = await getDatabase();
    const result = await db.get<{ total: number }>('SELECT COUNT(*) as total FROM contatos');
    return result?.total || 0;
  }

  static async clearAll(): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM contatos');
    wsManager.broadcast('CONTACTS_CHANGED', {});
  }
}
