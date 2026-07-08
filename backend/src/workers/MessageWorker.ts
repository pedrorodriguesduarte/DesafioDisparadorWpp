import { QueueRepository } from '../repositories/QueueRepository';
import { CampaignRepository } from '../repositories/CampaignRepository';
import { FlowRepository } from '../repositories/FlowRepository';
import { LogRepository } from '../repositories/LogRepository';
import { WhatsAppClient } from '../whatsapp/WhatsAppClient';
import { wsManager } from '../config/websocket';

export class MessageWorker {
  private static instance: MessageWorker | null = null;
  private isRunning = false;
  private timer: NodeJS.Timeout | null = null;
  private wppClient = WhatsAppClient.getInstance();

  private constructor() {}

  public static getInstance(): MessageWorker {
    if (!MessageWorker.instance) {
      MessageWorker.instance = new MessageWorker();
    }
    return MessageWorker.instance;
  }

  /**
   * Starts the background worker loop
   */
  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    LogRepository.create('INFO', 'Background Message Worker iniciado.');
    this.tick();
  }

  /**
   * Stops the worker loop
   */
  public stop(): void {
    this.isRunning = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    LogRepository.create('WARNING', 'Background Message Worker interrompido.');
  }

  /**
   * Single tick iteration of the worker
   */
  private async tick(): Promise<void> {
    if (!this.isRunning) return;

    try {
      // 1. Check if WhatsApp client is connected
      if (this.wppClient.isClientConnected()) {
        // 2. Fetch pending messages
        const pendingItems = await QueueRepository.findPendingToSend();

        if (pendingItems.length > 0) {
          // Process messages one by one to avoid race conditions or flooding
          for (const item of pendingItems) {
            // Re-verify connection inside loop in case it drops
            if (!this.wppClient.isClientConnected()) {
              break;
            }

            await this.processQueueItem(item);
          }
        }
      }
    } catch (error: any) {
      console.error('Erro na execução do MessageWorker:', error);
      await LogRepository.create('ERROR', 'Erro na execução do MessageWorker', error.stack || error.message);
    }

    // Schedule next tick (wait 3 seconds between checks)
    if (this.isRunning) {
      this.timer = setTimeout(() => this.tick(), 3000);
    }
  }

  /**
   * Processes a single queue message item
   */
  private async processQueueItem(item: any): Promise<void> {
    // 1. Set status to 'processando'
    await QueueRepository.updateStatus(item.id, 'processando');

    // Fetch contact details from DB
    const { getDatabase } = require('../database/connection');
    const database = await getDatabase();
    const dbContact = await database.get('SELECT * FROM contatos WHERE id = ?', [item.contato_id]);

    if (!dbContact) {
      await QueueRepository.updateStatus(item.id, 'erro', 'Contato não encontrado no banco de dados.');
      await LogRepository.create('WARNING', `Mensagem id ${item.id} falhou: Contato id ${item.contato_id} não existe.`);
      return;
    }

    try {
      // 2. Send the actual WhatsApp message
      await LogRepository.create('INFO', `Disparando mensagem para ${dbContact.nome} (${dbContact.whatsapp})...`);
      await this.wppClient.sendMessage(dbContact.whatsapp, item.mensagem);

      // 3. Update status to 'enviado'
      await QueueRepository.updateStatus(item.id, 'enviado', null, new Date());
      await LogRepository.create(
        'SUCCESS',
        `Mensagem enviada com sucesso para ${dbContact.nome} (${dbContact.whatsapp})`
      );

      // 4. Update campaign stats if campaign_id is present
      if (item.campanha_id) {
        await this.handleCampaignProgress(item.campanha_id);
      }

      // 5. Handle automation flow progression if execucao_fluxo_id is present
      if (item.execucao_fluxo_id) {
        await this.handleFlowProgression(item.execucao_fluxo_id, item.contato_id);
      }

      // Broadcast a stats update for real-time dashboards
      wsManager.broadcast('STATS_UPDATE', {});
    } catch (error: any) {
      // Update status to error
      await QueueRepository.updateStatus(item.id, 'erro', error.message || 'Erro desconhecido');
      await LogRepository.create(
        'ERROR',
        `Falha ao enviar mensagem para ${dbContact.nome} (${dbContact.whatsapp})`,
        error.stack || error.message
      );

      // If campaign_id is present, update campaign status
      if (item.campanha_id) {
        await this.handleCampaignProgress(item.campanha_id);
      }

      // If part of automation flow, DO NOT cancel the execution on a single send failure.
      // The flow can still continue with subsequent stages.
      // Just log the error — the execution remains 'ativo'.
      if (item.execucao_fluxo_id) {
        await LogRepository.create(
          'WARNING',
          `Falha ao enviar etapa do fluxo para ${dbContact.nome}. Execução mantida ativa para próximas etapas.`
        );
      }

      wsManager.broadcast('STATS_UPDATE', {});
    }
  }

  /**
   * Updates campaign status based on queue progress
   */
  private async handleCampaignProgress(campaignId: number): Promise<void> {
    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    // Check if there are any remaining pending or processing messages for this campaign
    const result = await db.get(
      "SELECT COUNT(*) as count FROM fila_envio WHERE campanha_id = ? AND status IN ('pendente', 'processando')",
      [campaignId]
    );

    const pending = result?.count || 0;
    if (pending === 0) {
      // Mark campaign as completed
      await CampaignRepository.update(campaignId, { status: 'concluida' });
      const campaign = await CampaignRepository.findById(campaignId);
      if (campaign) {
        await LogRepository.create('SUCCESS', `Campanha "${campaign.nome}" finalizada (todos os disparos concluídos).`);
      }
    } else {
      // Update status to in_progress if it was pending
      const campaign = await CampaignRepository.findById(campaignId);
      if (campaign && campaign.status === 'pendente') {
        await CampaignRepository.update(campaignId, { status: 'em_progresso' });
      }
    }
  }

  /**
   * Progresses flow to the next stage
   */
  
  
  private async handleFlowProgression(execId: number, contatoId: number): Promise<void> {
    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    // Fetch flow execution details
    const exec = await FlowRepository.findExecutionById(execId);
    if (!exec || exec.status !== 'ativo' || !exec.etapa_atual_id) return;

    // Fetch details of the current stage
    const currentEtapa = await db.get('SELECT * FROM fluxo_etapas WHERE id = ?', [exec.etapa_atual_id]);
    if (!currentEtapa) return;

   // Find the next stage (order > current order)
const nextEtapa = await db.get(
  'SELECT * FROM fluxo_etapas WHERE fluxo_id = ? AND ordem > ? ORDER BY ordem ASC LIMIT 1',
  [exec.fluxo_id, currentEtapa.ordem]
);

const contact = await db.get('SELECT nome FROM contatos WHERE id = ?', [contatoId]);
const flow = await db.get('SELECT nome FROM fluxos WHERE id = ?', [exec.fluxo_id]);
    if (nextEtapa) {
      // Calculate schedule for next stage
      const scheduledFor = new Date();
      if (nextEtapa.tempo_unidade === 'minutos') {
        scheduledFor.setMinutes(scheduledFor.getMinutes() + nextEtapa.tempo_espera);
      } else if (nextEtapa.tempo_unidade === 'horas') {
        scheduledFor.setHours(scheduledFor.getHours() + nextEtapa.tempo_espera);
      } else if (nextEtapa.tempo_unidade === 'dias') {
        scheduledFor.setDate(scheduledFor.getDate() + nextEtapa.tempo_espera);
      }

      // Update flow execution with next stage ID and scheduled time
      await FlowRepository.updateExecution(execId, {
        etapa_atual_id: nextEtapa.id,
        agendado_para: scheduledFor.toISOString(),
      });

      // Queue the next message
      await QueueRepository.enqueue(
        contatoId,
        nextEtapa.mensagem,
        scheduledFor,
        null,
        execId
      );

      await LogRepository.create(
        'INFO',
        `Contato "${contact?.nome || contatoId}" avançou no fluxo "${flow?.nome || exec.fluxo_id}" para etapa ${
          nextEtapa.ordem
        }. Próximo disparo agendado para: ${scheduledFor.toLocaleString()}`
      );
    } else {
      // Completed flow
      await FlowRepository.updateExecution(execId, {
        status: 'concluido',
        etapa_atual_id: null,
      });

      await LogRepository.create(
        'SUCCESS',
        `Contato "${contact?.nome || contatoId}" concluiu com sucesso todas as etapas do fluxo "${
          flow?.nome || exec.fluxo_id
        }".`
      );
    }
  }
}
