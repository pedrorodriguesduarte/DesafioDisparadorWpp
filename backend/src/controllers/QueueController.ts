import { Request, Response } from 'express';
import { QueueRepository } from '../repositories/QueueRepository';

export class QueueController {
  public static async list(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = (page - 1) * limit;

      const status = (req.query.status as string) || undefined;
      const campanhaId = req.query.campaignId ? parseInt(req.query.campaignId as string) : undefined;
      const fluxoId = req.query.flowId ? parseInt(req.query.flowId as string) : undefined;
      const contatoId = req.query.contactId ? parseInt(req.query.contactId as string) : undefined;
      const search = (req.query.search as string) || undefined;

      const result = await QueueRepository.findAll(limit, offset, status, campanhaId, fluxoId, contatoId, search);
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async getStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await QueueRepository.countStats();
      res.json(stats);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async resend(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const success = await QueueRepository.resendFailed(id);
      if (success) {
        res.json({ message: 'Mensagem colocada de volta na fila com sucesso.' });
      } else {
        res.status(400).json({ error: 'Não foi possível reenviar. A mensagem não está em estado de erro ou já foi reenviada.' });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async resendCampaign(req: Request, res: Response): Promise<void> {
    try {
      const campaignId = parseInt(req.params.campaignId);
      if (isNaN(campaignId)) {
        res.status(400).json({ error: 'ID de campanha inválido.' });
        return;
      }

      const resentCount = await QueueRepository.resendCampaignFailed(campaignId);
      res.json({ message: `${resentCount} mensagens falhas da campanha colocadas de volta na fila.`, count: resentCount });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async cancel(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const success = await QueueRepository.cancel(id);
      if (success) {
        res.json({ message: 'Mensagem cancelada com sucesso.' });
      } else {
        res.status(400).json({ error: 'Não foi possível cancelar a mensagem (já pode ter sido enviada ou processada).' });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const success = await QueueRepository.delete(id);
      if (success) {
        res.status(204).end();
      } else {
        res.status(404).json({ error: 'Mensagem não encontrada.' });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}
