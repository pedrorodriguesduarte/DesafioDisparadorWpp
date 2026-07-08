import { getDatabase } from '../database/connection';
import { wsManager } from '../config/websocket';

export interface Campaign {
  id: number;
  nome: string;
  mensagem: string;
  status: 'pendente' | 'em_progresso' | 'pausada' | 'cancelada' | 'concluida';
  created_at: string;
  updated_at: string;
}

export interface CampaignProgress {
  enviadas: number;
  pendentes: number;
  falhas: number;
  total: number;
}

export interface CampaignWithProgress extends Campaign {
  progress: CampaignProgress;
}

export class CampaignRepository {
  static async create(nome: string, mensagem: string): Promise<Campaign> {
    const db = await getDatabase();
    const result = await db.run(
      "INSERT INTO campanhas (nome, mensagem, status) VALUES (?, ?, 'pendente')",
      [nome, mensagem]
    );
    const newCamp = await db.get<Campaign>('SELECT * FROM campanhas WHERE id = ?', [result.lastID]);
    wsManager.broadcast('CAMPAIGNS_CHANGED', {});
    return newCamp!;
  }

  static async update(id: number, fields: Partial<Omit<Campaign, 'id' | 'created_at'>>): Promise<Campaign | null> {
    const db = await getDatabase();
    const sets: string[] = [];
    const params: any[] = [];

    Object.entries(fields).forEach(([key, value]) => {
      sets.push(`${key} = ?`);
      params.push(value);
    });

    if (sets.length === 0) return this.findById(id);

    sets.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);

    await db.run(`UPDATE campanhas SET ${sets.join(', ')} WHERE id = ?`, params);
    const updated = await this.findById(id);
    wsManager.broadcast('CAMPAIGNS_CHANGED', {});
    return updated;
  }

  static async delete(id: number): Promise<boolean> {
    const db = await getDatabase();
    const result = await db.run('DELETE FROM campanhas WHERE id = ?', [id]);
    const affected = (result.changes ?? 0) > 0;
    if (affected) {
      wsManager.broadcast('CAMPAIGNS_CHANGED', {});
    }
    return affected;
  }

  static async findById(id: number): Promise<Campaign | null> {
    const db = await getDatabase();
    const camp = await db.get<Campaign>('SELECT * FROM campanhas WHERE id = ?', [id]);
    return camp || null;
  }

  static async findByIdWithProgress(id: number): Promise<CampaignWithProgress | null> {
    const camp = await this.findById(id);
    if (!camp) return null;

    const progress = await this.getCampaignProgress(id);
    return { ...camp, progress };
  }

  static async findAll(): Promise<CampaignWithProgress[]> {
    const db = await getDatabase();
    const camps = await db.all<Campaign[]>('SELECT * FROM campanhas ORDER BY created_at DESC');

    const result: CampaignWithProgress[] = [];
    for (const camp of camps) {
      const progress = await this.getCampaignProgress(camp.id);
      result.push({ ...camp, progress });
    }

    return result;
  }

  static async getCampaignProgress(campaignId: number): Promise<CampaignProgress> {
    const db = await getDatabase();
    const counts = await db.all<{ status: string; count: number }>(
      'SELECT status, COUNT(*) as count FROM fila_envio WHERE campanha_id = ? GROUP BY status',
      [campaignId]
    );

    let enviadas = 0;
    let pendentes = 0;
    let falhas = 0;
    let total = 0;

    counts.forEach((c) => {
      // Exclude 'cancelado' from the progress total so the % can reach 100%
      if (c.status === 'enviado') {
        enviadas += c.count;
        total += c.count;
      } else if (c.status === 'pendente' || c.status === 'processando') {
        pendentes += c.count;
        total += c.count;
      } else if (c.status === 'erro') {
        falhas += c.count;
        total += c.count;
      }
      // 'cancelado' status is excluded from the total and percentage calculation
    });

    return { enviadas, pendentes, falhas, total };
  }

  static async count(): Promise<number> {
    const db = await getDatabase();
    const result = await db.get<{ total: number }>('SELECT COUNT(*) as total FROM campanhas');
    return result?.total || 0;
  }

  static async clearAll(): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM campanhas');
    wsManager.broadcast('CAMPAIGNS_CHANGED', {});
  }
}
