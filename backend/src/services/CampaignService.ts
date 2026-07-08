import { CampaignRepository, Campaign, CampaignWithProgress } from '../repositories/CampaignRepository';
import { QueueRepository } from '../repositories/QueueRepository';
import { LogRepository } from '../repositories/LogRepository';

export class CampaignService {
  public static async createCampaign(
    nome: string,
    mensagem: string,
    contatoIds: number[],
    delayMinSec: number = 0,
    delayMaxSec: number = 0
  ): Promise<CampaignWithProgress> {
    if (contatoIds.length === 0) {
      throw new Error('Uma campanha deve ter pelo menos 1 contato selecionado.');
    }

    const minDelay = Math.max(0, delayMinSec);
    const maxDelay = Math.max(minDelay, delayMaxSec);
    const hasDelay = maxDelay > 0;

    // 1. Create campaign row
    const campaign = await CampaignRepository.create(nome, mensagem);

    // 2. Enqueue message for each contact with accumulated random delay
    const now = new Date();
    let accumulatedMs = 0;

    for (const contatoId of contatoIds) {
      const scheduledAt = new Date(now.getTime() + accumulatedMs);
      await QueueRepository.enqueue(contatoId, mensagem, scheduledAt, campaign.id, null);

      if (hasDelay) {
        const randomDelaySec = minDelay + Math.random() * (maxDelay - minDelay);
        accumulatedMs += Math.round(randomDelaySec * 1000);
      }
    }

    // 3. Mark status as em_progresso immediately
    await CampaignRepository.update(campaign.id, { status: 'em_progresso' });

    const delayInfo = hasDelay
      ? ` Delay aleatório de ${minDelay}s–${maxDelay}s por contato.`
      : '';

    await LogRepository.create(
      'INFO',
      `Campanha "${nome}" criada e ${contatoIds.length} mensagens foram adicionadas à fila.${delayInfo}`
    );

    const updated = await CampaignRepository.findByIdWithProgress(campaign.id);
    return updated!;
  }

  public static async pauseCampaign(id: number): Promise<CampaignWithProgress> {
    const campaign = await CampaignRepository.findById(id);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }

    if (campaign.status !== 'em_progresso' && campaign.status !== 'pendente') {
      throw new Error(`Não é possível pausar uma campanha com status: ${campaign.status}`);
    }

    await CampaignRepository.update(id, { status: 'pausada' });
    await LogRepository.create('WARNING', `Campanha "${campaign.nome}" foi pausada pelo usuário.`);

    const updated = await CampaignRepository.findByIdWithProgress(id);
    return updated!;
  }

  public static async resumeCampaign(id: number): Promise<CampaignWithProgress> {
    const campaign = await CampaignRepository.findById(id);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }

    if (campaign.status !== 'pausada') {
      throw new Error('Apenas campanhas pausadas podem ser retomadas.');
    }

    await CampaignRepository.update(id, { status: 'em_progresso' });
    await LogRepository.create('INFO', `Campanha "${campaign.nome}" foi retomada e continuará os disparos.`);

    const updated = await CampaignRepository.findByIdWithProgress(id);
    return updated!;
  }

  public static async cancelCampaign(id: number): Promise<CampaignWithProgress> {
    const campaign = await CampaignRepository.findById(id);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }

    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    // 1. Update campaign status
    await CampaignRepository.update(id, { status: 'cancelada' });

    // 2. Set all pending messages of this campaign to canceled
    await db.run(
      "UPDATE fila_envio SET status = 'cancelado' WHERE campanha_id = ? AND status = 'pendente'",
      [id]
    );

    await LogRepository.create('WARNING', `Campanha "${campaign.nome}" foi cancelada pelo usuário. Envios pendentes abortados.`);

    const updated = await CampaignRepository.findByIdWithProgress(id);
    return updated!;
  }

  public static async rescheduleCampaign(id: number, newDate: Date): Promise<CampaignWithProgress> {
    const campaign = await CampaignRepository.findById(id);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }

    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    const newDateStr = newDate.toISOString();

    // 1. Reschedule campaign in DB if needed (or just its pending dispatches)
    await db.run(
      "UPDATE fila_envio SET agendado_para = ? WHERE campanha_id = ? AND status = 'pendente'",
      [newDateStr, id]
    );

    await LogRepository.create(
      'INFO',
      `Campanha "${campaign.nome}" reagendada. Próximos disparos pendentes movidos para ${newDate.toLocaleString()}.`
    );

    const updated = await CampaignRepository.findByIdWithProgress(id);
    return updated!;
  }

  public static async duplicateCampaign(id: number): Promise<CampaignWithProgress> {
    const campaign = await CampaignRepository.findByIdWithProgress(id);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }

    const { getDatabase } = require('../database/connection');
    const db = await getDatabase();

    // Find all distinct contacts that were targeted in this campaign
    const contacts = await db.all<{ contato_id: number }>(
      'SELECT DISTINCT contato_id FROM fila_envio WHERE campanha_id = ?',
      [id]
    );

    const contactIds = contacts.map((c) => c.contato_id);
    const newCampName = `${campaign.nome} (Cópia)`;

    if (contactIds.length === 0) {
      // Just create the campaign details, no queue
      const newCamp = await CampaignRepository.create(newCampName, campaign.mensagem);
      return (await CampaignRepository.findByIdWithProgress(newCamp.id))!;
    }

    return this.createCampaign(newCampName, campaign.mensagem, contactIds, 0, 0);
  }

  public static async deleteCampaign(id: number): Promise<void> {
    const campaign = await CampaignRepository.findById(id);
    if (!campaign) {
      throw new Error('Campanha não encontrada.');
    }

    await CampaignRepository.delete(id);
    await LogRepository.create('INFO', `Campanha deletada do sistema: "${campaign.nome}"`);
  }

  public static async listCampaigns(): Promise<CampaignWithProgress[]> {
    return CampaignRepository.findAll();
  }
}
