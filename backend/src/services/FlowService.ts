import { FlowRepository, FlowWithDetails, FlowEtapa, FlowExecutionWithDetails } from '../repositories/FlowRepository';
import { QueueRepository } from '../repositories/QueueRepository';
import { LogRepository } from '../repositories/LogRepository';

interface StageInput {
  id?: number;
  mensagem: string;
  tempo_espera: number;
  tempo_unidade: 'minutos' | 'horas' | 'dias';
}

export class FlowService {
  public static async createFlow(nome: string, stages: StageInput[]): Promise<FlowWithDetails> {
    const flow = await FlowRepository.createFlow(nome);

    for (let i = 0; i < stages.length; i++) {
      const s = stages[i];
      await FlowRepository.createEtapa(flow.id, i, s.mensagem, s.tempo_espera, s.tempo_unidade);
    }

    await LogRepository.create('INFO', `Fluxo "${nome}" criado com ${stages.length} etapas.`);
    const details = await FlowRepository.findFlowById(flow.id);
    return details!;
  }

  public static async updateFlow(id: number, nome: string, stages: StageInput[]): Promise<FlowWithDetails> {
    const flowDetails = await FlowRepository.findFlowById(id);
    if (!flowDetails) {
      throw new Error('Fluxo não encontrado.');
    }

    // 1. Update flow name
    await FlowRepository.updateFlow(id, nome);

    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    // 2. Identify stages to keep, delete, or create
    const incomingIds = stages.filter((s) => s.id !== undefined).map((s) => s.id!);

    // Delete stages that are not in the updated stages list
    if (flowDetails.etapas.length > 0) {
      const currentIds = flowDetails.etapas.map((e) => e.id);
      const toDelete = currentIds.filter((cid) => !incomingIds.includes(cid));
      if (toDelete.length > 0) {
        const placeholders = toDelete.map(() => '?').join(',');
        await db.run(`DELETE FROM fluxo_etapas WHERE id IN (${placeholders})`, toDelete);
      }
    }

    // Update existing stages and create new ones
    for (let i = 0; i < stages.length; i++) {
      const s = stages[i];
      if (s.id) {
        // Update
        await db.run(
          'UPDATE fluxo_etapas SET ordem = ?, mensagem = ?, tempo_espera = ?, tempo_unidade = ? WHERE id = ?',
          [i, s.mensagem, s.tempo_espera, s.tempo_unidade, s.id]
        );
      } else {
        // Create
        await FlowRepository.createEtapa(id, i, s.mensagem, s.tempo_espera, s.tempo_unidade);
      }
    }

    await LogRepository.create('INFO', `Fluxo "${nome}" (ID ${id}) atualizado.`);
    const updated = await FlowRepository.findFlowById(id);
    return updated!;
  }

  public static async deleteFlow(id: number): Promise<void> {
    const flow = await FlowRepository.findFlowById(id);
    if (!flow) {
      throw new Error('Fluxo não encontrado.');
    }

    await FlowRepository.deleteFlow(id);
    await LogRepository.create('INFO', `Fluxo deletado do sistema: "${flow.nome}"`);
  }

  public static async duplicateFlow(id: number): Promise<FlowWithDetails> {
    const duplicated = await FlowRepository.duplicateFlow(id);
    if (!duplicated) {
      throw new Error('Falha ao duplicar fluxo.');
    }
    await LogRepository.create('INFO', `Fluxo duplicado com sucesso.`);
    return duplicated;
  }

  // Contact Execution Services
  public static async enrollContactInFlow(contatoId: number, fluxoId: number): Promise<void> {
    const flow = await FlowRepository.findFlowById(fluxoId);
    if (!flow) {
      throw new Error('Fluxo não encontrado.');
    }

    if (flow.etapas.length === 0) {
      throw new Error('Não é possível iniciar um fluxo que não contém etapas.');
    }

    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    const contact = await db.get('SELECT nome, whatsapp FROM contatos WHERE id = ?', [contatoId]);
    if (!contact) {
      throw new Error('Contato não encontrado.');
    }

    // Check if contact already has an active execution for this flow
    const active = await FlowRepository.findActiveExecution(contatoId, fluxoId);
    if (active) {
      throw new Error(`O contato "${contact.nome}" já está executando o fluxo "${flow.nome}".`);
    }

    // First stage
    const firstStage = flow.etapas[0];
    const now = new Date();

    // Start execution
    const exec = await FlowRepository.startExecution(contatoId, fluxoId, now);

    // Enqueue message
    await QueueRepository.enqueue(contatoId, firstStage.mensagem, now, null, exec.id);

    await LogRepository.create(
      'INFO',
      `Contato "${contact.nome}" inscrito no fluxo "${flow.nome}". Etapa 0 agendada para envio imediato.`
    );
  }

  public static async enrollContactsInFlowBulk(
    contatoIds: number[],
    fluxoId: number
  ): Promise<{ enrolled: number[]; skipped: { id: number; reason: string }[] }> {
    const enrolled: number[] = [];
    const skipped: { id: number; reason: string }[] = [];

    for (const contatoId of contatoIds) {
      try {
        await this.enrollContactInFlow(contatoId, fluxoId);
        enrolled.push(contatoId);
      } catch (err: any) {
        skipped.push({ id: contatoId, reason: err.message });
      }
    }

    return { enrolled, skipped };
  }

  public static async cancelExecution(execId: number): Promise<void> {
    const exec = await FlowRepository.findExecutionById(execId);
    if (!exec) {
      throw new Error('Execução de fluxo não encontrada.');
    }

    if (exec.status !== 'ativo') {
      throw new Error('Apenas execuções ativas podem ser canceladas.');
    }

    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    const contact = await db.get('SELECT nome FROM contatos WHERE id = ?', [exec.contato_id]);
    const flow = await db.get('SELECT nome FROM fluxos WHERE id = ?', [exec.fluxo_id]);

    // 1. Update execution status
    await FlowRepository.updateExecution(execId, { status: 'cancelado' });

    // 2. Cancel any pending queue messages linked to this execution
    await db.run(
      "UPDATE fila_envio SET status = 'cancelado' WHERE execucao_fluxo_id = ? AND status = 'pendente'",
      [execId]
    );

    await LogRepository.create(
      'WARNING',
      `Execução do fluxo "${flow?.nome || exec.fluxo_id}" para o contato "${
        contact?.nome || exec.contato_id
      }" cancelada pelo usuário.`
    );
  }

  public static async restartExecution(execId: number): Promise<void> {
    const exec = await FlowRepository.findExecutionById(execId);
    if (!exec) {
      throw new Error('Execução de fluxo não encontrada.');
    }

    const contatoId = exec.contato_id;
    const fluxoId = exec.fluxo_id;

    // 1. Cancel the current execution
    try {
      await this.cancelExecution(execId);
    } catch (e) {
      // If it was already completed, cancellation might fail, just continue
    }

    // 2. Start a new execution
    await this.enrollContactInFlow(contatoId, fluxoId);
  }

  public static async getExecutionsForFlow(fluxoId: number): Promise<FlowExecutionWithDetails[]> {
    return FlowRepository.findExecutionsByFlowId(fluxoId);
  }

  public static async listFlows(): Promise<FlowWithDetails[]> {
    return FlowRepository.findAllFlows();
  }
}
