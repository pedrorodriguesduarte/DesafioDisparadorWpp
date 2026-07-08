import { getDatabase } from '../database/connection';
import { wsManager } from '../config/websocket';

export interface QueueItem {
  id: number;
  contato_id: number;
  mensagem: string;
  status: 'pendente' | 'processando' | 'enviado' | 'cancelado' | 'erro';
  agendado_para: string;
  enviado_em: string | null;
  erro_mensagem: string | null;
  tentativas: number;
  campanha_id: number | null;
  execucao_fluxo_id: number | null;
  created_at: string;
}

export interface QueueItemWithDetails extends QueueItem {
  contato_nome: string;
  contato_whatsapp: string;
  campanha_nome: string | null;
  fluxo_nome: string | null;
  fluxo_id: number | null;
}

export class QueueRepository {
  static async enqueue(
    contatoId: number,
    mensagem: string,
    agendadoPara: Date,
    campanhaId: number | null = null,
    execucaoFluxoId: number | null = null
  ): Promise<QueueItem> {
    const db = await getDatabase();
    const agendadoStr = agendadoPara.toISOString();
    const result = await db.run(
      'INSERT INTO fila_envio (contato_id, mensagem, status, agendado_para, campanha_id, execucao_fluxo_id) VALUES (?, ?, ?, ?, ?, ?)',
      [contatoId, mensagem, 'pendente', agendadoStr, campanhaId, execucaoFluxoId]
    );

    const item = await db.get<QueueItem>('SELECT * FROM fila_envio WHERE id = ?', [result.lastID]);
    wsManager.broadcast('QUEUE_CHANGED', {});
    return item!;
  }

  static async updateStatus(
    id: number,
    status: 'pendente' | 'processando' | 'enviado' | 'cancelado' | 'erro',
    erroMensagem: string | null = null,
    enviadoEm: Date | null = null
  ): Promise<void> {
    const db = await getDatabase();
    const enviadoEmStr = enviadoEm ? enviadoEm.toISOString() : null;
    if (status === 'processando') {
      await db.run(
        'UPDATE fila_envio SET status = ?, erro_mensagem = ?, enviado_em = ?, tentativas = tentativas + 1 WHERE id = ?',
        [status, erroMensagem, enviadoEmStr, id]
      );
    } else {
      await db.run(
        'UPDATE fila_envio SET status = ?, erro_mensagem = ?, enviado_em = ? WHERE id = ?',
        [status, erroMensagem, enviadoEmStr, id]
      );
    }
    wsManager.broadcast('QUEUE_CHANGED', {});
  }

  static async findPendingToSend(): Promise<QueueItem[]> {
    const db = await getDatabase();
    // Fetch pending items scheduled for now or in the past
    // Filter out items belonging to paused/cancelled campaigns or inactive flow executions
    const nowStr = new Date().toISOString();
    const query = `
      SELECT f.* FROM fila_envio f
      LEFT JOIN campanhas ca ON f.campanha_id = ca.id
      LEFT JOIN execucao_fluxo ef ON f.execucao_fluxo_id = ef.id
      WHERE f.status = 'pendente' 
      AND f.agendado_para <= ?
      AND (f.campanha_id IS NULL OR ca.status IN ('em_progresso', 'pendente'))
      AND (f.execucao_fluxo_id IS NULL OR ef.status = 'ativo')
      ORDER BY f.agendado_para ASC
    `;
    const items = await db.all<QueueItem[]>(query, [nowStr]);
    return items || [];
  }


  static async findAll(
    limit: number = 50,
    offset: number = 0,
    statusFilter?: string,
    campanhaId?: number,
    fluxoId?: number,
    contatoId?: number,
    search?: string
  ): Promise<{ queue: QueueItemWithDetails[]; total: number }> {
    const db = await getDatabase();

    let query = `
      SELECT 
        f.*,
        c.nome as contato_nome,
        c.whatsapp as contato_whatsapp,
        ca.nome as campanha_nome,
        fl.nome as fluxo_nome,
        ef.fluxo_id as fluxo_id
      FROM fila_envio f
      INNER JOIN contatos c ON f.contato_id = c.id
      LEFT JOIN campanhas ca ON f.campanha_id = ca.id
      LEFT JOIN execucao_fluxo ef ON f.execucao_fluxo_id = ef.id
      LEFT JOIN fluxos fl ON ef.fluxo_id = fl.id
      WHERE 1=1
    `;

    let countQuery = `
      SELECT COUNT(*) as total 
      FROM fila_envio f
      INNER JOIN contatos c ON f.contato_id = c.id
      LEFT JOIN campanhas ca ON f.campanha_id = ca.id
      LEFT JOIN execucao_fluxo ef ON f.execucao_fluxo_id = ef.id
      LEFT JOIN fluxos fl ON ef.fluxo_id = fl.id
      WHERE 1=1
    `;

    const params: any[] = [];

    if (statusFilter && statusFilter !== 'ALL') {
      query += ' AND f.status = ?';
      countQuery += ' AND f.status = ?';
      params.push(statusFilter);
    }

    if (campanhaId) {
      query += ' AND f.campanha_id = ?';
      countQuery += ' AND f.campanha_id = ?';
      params.push(campanhaId);
    }

    if (fluxoId) {
      query += ' AND ef.fluxo_id = ?';
      countQuery += ' AND ef.fluxo_id = ?';
      params.push(fluxoId);
    }

    if (contatoId) {
      query += ' AND f.contato_id = ?';
      countQuery += ' AND f.contato_id = ?';
      params.push(contatoId);
    }

    if (search) {
      query += ' AND (c.nome LIKE ? OR c.whatsapp LIKE ? OR f.mensagem LIKE ?)';
      countQuery += ' AND (c.nome LIKE ? OR c.whatsapp LIKE ? OR f.mensagem LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY f.created_at DESC LIMIT ? OFFSET ?';
    const finalParams = [...params, limit, offset];

    const queue = await db.all<QueueItemWithDetails[]>(query, finalParams);
    const countResult = await db.get<{ total: number }>(countQuery, params);

    return {
      queue: queue || [],
      total: countResult?.total || 0,
    };
  }

  static async resendFailed(id: number): Promise<boolean> {
    const db = await getDatabase();
    const nowStr = new Date().toISOString();
    const result = await db.run(
      "UPDATE fila_envio SET status = 'pendente', erro_mensagem = NULL, agendado_para = ? WHERE id = ? AND status = 'erro'",
      [nowStr, id]
    );
    const affected = (result.changes ?? 0) > 0;
    if (affected) {
      wsManager.broadcast('QUEUE_CHANGED', {});
    }
    return affected;
  }

  static async resendCampaignFailed(campaignId: number): Promise<number> {
    const db = await getDatabase();
    const nowStr = new Date().toISOString();
    const result = await db.run(
      "UPDATE fila_envio SET status = 'pendente', erro_mensagem = NULL, agendado_para = ? WHERE campanha_id = ? AND status = 'erro'",
      [nowStr, campaignId]
    );
    const changes = result.changes ?? 0;
    if (changes > 0) {
      wsManager.broadcast('QUEUE_CHANGED', {});
    }
    return changes;
  }

  static async cancel(id: number): Promise<boolean> {
    const db = await getDatabase();
    const result = await db.run(
      "UPDATE fila_envio SET status = 'cancelado' WHERE id = ? AND status IN ('pendente', 'erro')",
      [id]
    );
    const affected = (result.changes ?? 0) > 0;
    if (affected) {
      wsManager.broadcast('QUEUE_CHANGED', {});
    }
    return affected;
  }

  static async delete(id: number): Promise<boolean> {
    const db = await getDatabase();
    const result = await db.run('DELETE FROM fila_envio WHERE id = ?', [id]);
    const affected = (result.changes ?? 0) > 0;
    if (affected) {
      wsManager.broadcast('QUEUE_CHANGED', {});
    }
    return affected;
  }

  static async countStats(): Promise<{
    enviadas: number;
    pendentes: number;
    erro: number;
    processando: number;
    total: number;
  }> {
    const db = await getDatabase();
    const counts = await db.all<{ status: string; count: number }>(
      'SELECT status, COUNT(*) as count FROM fila_envio GROUP BY status'
    );

    let enviadas = 0;
    let pendentes = 0;
    let erro = 0;
    let processando = 0;
    let total = 0;

    counts.forEach((c) => {
      total += c.count;
      if (c.status === 'enviado') enviadas += c.count;
      else if (c.status === 'pendente') pendentes += c.count;
      else if (c.status === 'erro') erro += c.count;
      else if (c.status === 'processando') processando += c.count;
    });

    return { enviadas, pendentes, erro, processando, total };
  }

  static async getNextSendings(limit: number = 5): Promise<QueueItemWithDetails[]> {
    const db = await getDatabase();
    const query = `
      SELECT 
        f.*,
        c.nome as contato_nome,
        c.whatsapp as contato_whatsapp,
        ca.nome as campanha_nome,
        fl.nome as fluxo_nome
      FROM fila_envio f
      INNER JOIN contatos c ON f.contato_id = c.id
      LEFT JOIN campanhas ca ON f.campanha_id = ca.id
      LEFT JOIN execucao_fluxo ef ON f.execucao_fluxo_id = ef.id
      LEFT JOIN fluxos fl ON ef.fluxo_id = fl.id
      WHERE f.status = 'pendente'
      ORDER BY f.agendado_para ASC
      LIMIT ?
    `;
    const items = await db.all<QueueItemWithDetails[]>(query, [limit]);
    return items || [];
  }

  static async getLastSendings(limit: number = 5): Promise<QueueItemWithDetails[]> {
    const db = await getDatabase();
    const query = `
      SELECT 
        f.*,
        c.nome as contato_nome,
        c.whatsapp as contato_whatsapp,
        ca.nome as campanha_nome,
        fl.nome as fluxo_nome
      FROM fila_envio f
      INNER JOIN contatos c ON f.contato_id = c.id
      LEFT JOIN campanhas ca ON f.campanha_id = ca.id
      LEFT JOIN execucao_fluxo ef ON f.execucao_fluxo_id = ef.id
      LEFT JOIN fluxos fl ON ef.fluxo_id = fl.id
      WHERE f.status = 'enviado'
      ORDER BY f.enviado_em DESC
      LIMIT ?
    `;
    const items = await db.all<QueueItemWithDetails[]>(query, [limit]);
    return items || [];
  }

  static async clearAll(): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM fila_envio');
    wsManager.broadcast('QUEUE_CHANGED', {});
  }

  static async clearHistory(): Promise<void> {
    const db = await getDatabase();
    await db.run("DELETE FROM fila_envio WHERE status NOT IN ('pendente', 'processando')");
    wsManager.broadcast('QUEUE_CHANGED', {});
  }
}
