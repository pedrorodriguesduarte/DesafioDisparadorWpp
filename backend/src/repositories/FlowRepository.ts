import { getDatabase } from '../database/connection';
import { wsManager } from '../config/websocket';

export interface Flow {
  id: number;
  nome: string;
  created_at: string;
}

export interface FlowEtapa {
  id: number;
  fluxo_id: number;
  ordem: number;
  mensagem: string;
  tempo_espera: number;
  tempo_unidade: 'minutos' | 'horas' | 'dias';
  created_at: string;
}

export interface FlowExecution {
  id: number;
  contato_id: number;
  fluxo_id: number;
  etapa_atual_id: number | null;
  status: 'ativo' | 'concluido' | 'cancelado';
  agendado_para: string;
  created_at: string;
  updated_at: string;
}

export interface FlowExecutionWithDetails extends FlowExecution {
  contato_nome: string;
  contato_whatsapp: string;
  etapa_ordem: number | null;
  etapa_mensagem: string | null;
}

export interface FlowWithDetails extends Flow {
  etapas: FlowEtapa[];
  activeContacts: number;
}

export class FlowRepository {
  // Flows CRUD
  static async createFlow(nome: string): Promise<Flow> {
    const db = await getDatabase();
    const result = await db.run('INSERT INTO fluxos (nome) VALUES (?)', [nome]);
    const flow = await db.get<Flow>('SELECT * FROM fluxos WHERE id = ?', [result.lastID]);
    wsManager.broadcast('FLOWS_CHANGED', {});
    return flow!;
  }

  static async updateFlow(id: number, nome: string): Promise<Flow | null> {
    const db = await getDatabase();
    await db.run('UPDATE fluxos SET nome = ? WHERE id = ?', [nome, id]);
    const flow = await db.get<Flow>('SELECT * FROM fluxos WHERE id = ?', [id]);
    wsManager.broadcast('FLOWS_CHANGED', {});
    return flow || null;
  }

  static async deleteFlow(id: number): Promise<boolean> {
    const db = await getDatabase();
    // Cascade triggers delete on stages and executions
    const result = await db.run('DELETE FROM fluxos WHERE id = ?', [id]);
    const affected = (result.changes ?? 0) > 0;
    if (affected) {
      wsManager.broadcast('FLOWS_CHANGED', {});
    }
    return affected;
  }

  static async findFlowById(id: number): Promise<FlowWithDetails | null> {
    const db = await getDatabase();
    const flow = await db.get<Flow>('SELECT * FROM fluxos WHERE id = ?', [id]);
    if (!flow) return null;

    const etapas = await db.all<FlowEtapa[]>(
      'SELECT * FROM fluxo_etapas WHERE fluxo_id = ? ORDER BY ordem ASC',
      [id]
    );

    const activeCount = await db.get<{ count: number }>(
      "SELECT COUNT(*) as count FROM execucao_fluxo WHERE fluxo_id = ? AND status = 'ativo'",
      [id]
    );

    return {
      ...flow,
      etapas: etapas || [],
      activeContacts: activeCount?.count || 0,
    };
  }

  static async findAllFlows(): Promise<FlowWithDetails[]> {
    const db = await getDatabase();
    const flows = await db.all<Flow[]>('SELECT * FROM fluxos ORDER BY created_at DESC');

    const result: FlowWithDetails[] = [];
    for (const flow of flows) {
      const details = await this.findFlowById(flow.id);
      if (details) {
        result.push(details);
      }
    }

    return result;
  }

  static async duplicateFlow(id: number): Promise<FlowWithDetails | null> {
    const original = await this.findFlowById(id);
    if (!original) return null;

    const copy = await this.createFlow(`${original.nome} (Cópia)`);
    for (const etapa of original.etapas) {
      await this.createEtapa(copy.id, etapa.ordem, etapa.mensagem, etapa.tempo_espera, etapa.tempo_unidade);
    }

    return this.findFlowById(copy.id);
  }

  // Stages CRUD
  static async createEtapa(
    fluxoId: number,
    ordem: number,
    mensagem: string,
    tempoEspera: number,
    tempoUnidade: 'minutos' | 'horas' | 'dias'
  ): Promise<FlowEtapa> {
    const db = await getDatabase();
    const result = await db.run(
      'INSERT INTO fluxo_etapas (fluxo_id, ordem, mensagem, tempo_espera, tempo_unidade) VALUES (?, ?, ?, ?, ?)',
      [fluxoId, ordem, mensagem, tempoEspera, tempoUnidade]
    );
    const newEtapa = await db.get<FlowEtapa>('SELECT * FROM fluxo_etapas WHERE id = ?', [result.lastID]);
    wsManager.broadcast('FLOWS_CHANGED', {});
    return newEtapa!;
  }

  static async deleteEtapasByFlowId(fluxoId: number): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM fluxo_etapas WHERE fluxo_id = ?', [fluxoId]);
    wsManager.broadcast('FLOWS_CHANGED', {});
  }

  // Execution Management
  static async startExecution(contatoId: number, fluxoId: number, scheduledFor: Date): Promise<FlowExecution> {
    const db = await getDatabase();
    // Get first stage
    const firstEtapa = await db.get<FlowEtapa>(
      'SELECT * FROM fluxo_etapas WHERE fluxo_id = ? ORDER BY ordem ASC LIMIT 1',
      [fluxoId]
    );

    if (!firstEtapa) {
      throw new Error('Não é possível iniciar um fluxo sem etapas configuradas.');
    }

    const scheduledStr = scheduledFor.toISOString();

    const result = await db.run(
      "INSERT INTO execucao_fluxo (contato_id, fluxo_id, etapa_atual_id, status, agendado_para) VALUES (?, ?, ?, 'ativo', ?)",
      [contatoId, fluxoId, firstEtapa.id, scheduledStr]
    );

    const exec = await db.get<FlowExecution>('SELECT * FROM execucao_fluxo WHERE id = ?', [result.lastID]);
    wsManager.broadcast('FLOWS_CHANGED', {});
    return exec!;
  }

  static async updateExecution(id: number, fields: Partial<Omit<FlowExecution, 'id' | 'created_at'>>): Promise<void> {
    const db = await getDatabase();
    const sets: string[] = [];
    const params: any[] = [];

    Object.entries(fields).forEach(([key, value]) => {
      sets.push(`${key} = ?`);
      params.push(value);
    });

    if (sets.length === 0) return;

    sets.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);

    await db.run(`UPDATE execucao_fluxo SET ${sets.join(', ')} WHERE id = ?`, params);
    wsManager.broadcast('FLOWS_CHANGED', {});
  }

  static async findExecutionById(id: number): Promise<FlowExecution | null> {
    const db = await getDatabase();
    const exec = await db.get<FlowExecution>('SELECT * FROM execucao_fluxo WHERE id = ?', [id]);
    return exec || null;
  }

  static async findActiveExecution(contatoId: number, fluxoId: number): Promise<FlowExecution | null> {
    const db = await getDatabase();
    const exec = await db.get<FlowExecution>(
      "SELECT * FROM execucao_fluxo WHERE contato_id = ? AND fluxo_id = ? AND status = 'ativo'",
      [contatoId, fluxoId]
    );
    return exec || null;
  }

  static async deleteExecution(id: number): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM execucao_fluxo WHERE id = ?', [id]);
    wsManager.broadcast('FLOWS_CHANGED', {});
  }

  static async findExecutionsByFlowId(fluxoId: number): Promise<FlowExecutionWithDetails[]> {
    const db = await getDatabase();
    const query = `
      SELECT 
        e.*, 
        c.nome as contato_nome, 
        c.whatsapp as contato_whatsapp,
        t.ordem as etapa_ordem,
        t.mensagem as etapa_mensagem
      FROM execucao_fluxo e
      INNER JOIN contatos c ON e.contato_id = c.id
      LEFT JOIN fluxo_etapas t ON e.etapa_atual_id = t.id
      WHERE e.fluxo_id = ?
      ORDER BY e.updated_at DESC
    `;
    const execs = await db.all<FlowExecutionWithDetails[]>(query, [fluxoId]);
    return execs || [];
  }

  static async clearAll(): Promise<void> {
    const db = await getDatabase();
    await db.run('DELETE FROM fluxos'); // Deletes cascade on etapas and executions
    wsManager.broadcast('FLOWS_CHANGED', {});
  }
}
