import { Request, Response } from 'express';
import { CampaignService } from '../services/CampaignService';

export class CampaignController {
  public static async list(req: Request, res: Response): Promise<void> {
    try {
      const campaigns = await CampaignService.listCampaigns();
      res.json(campaigns);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async create(req: Request, res: Response): Promise<void> {
    try {
      const { nome, mensagem, contatoIds, delayMinSec, delayMaxSec } = req.body;
      if (!nome || !mensagem || !Array.isArray(contatoIds) || contatoIds.length === 0) {
        res.status(400).json({ error: 'Nome, mensagem e contatoIds são obrigatórios.' });
        return;
      }

      const minDelay = typeof delayMinSec === 'number' ? delayMinSec : 0;
      const maxDelay = typeof delayMaxSec === 'number' ? delayMaxSec : 0;

      const campaign = await CampaignService.createCampaign(nome, mensagem, contatoIds, minDelay, maxDelay);
      res.status(201).json(campaign);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async pause(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const campaign = await CampaignService.pauseCampaign(id);
      res.json(campaign);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async resume(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const campaign = await CampaignService.resumeCampaign(id);
      res.json(campaign);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async cancel(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const campaign = await CampaignService.cancelCampaign(id);
      res.json(campaign);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async reschedule(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const { date } = req.body;

      if (isNaN(id) || !date) {
        res.status(400).json({ error: 'ID e data de reagendamento são obrigatórios.' });
        return;
      }

      const newDate = new Date(date);
      if (isNaN(newDate.getTime())) {
        res.status(400).json({ error: 'Data de reagendamento inválida.' });
        return;
      }

      const campaign = await CampaignService.rescheduleCampaign(id, newDate);
      res.json(campaign);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async duplicate(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const campaign = await CampaignService.duplicateCampaign(id);
      res.json(campaign);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      await CampaignService.deleteCampaign(id);
      res.status(204).end();
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }
}
