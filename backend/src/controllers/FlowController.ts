import { Request, Response } from 'express';
import { FlowService } from '../services/FlowService';
import { FlowRepository } from '../repositories/FlowRepository';

export class FlowController {
  public static async list(req: Request, res: Response): Promise<void> {
    try {
      const flows = await FlowService.listFlows();
      res.json(flows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async getById(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const flow = await FlowRepository.findFlowById(id);
      if (!flow) {
        res.status(404).json({ error: 'Fluxo não encontrado.' });
        return;
      }

      res.json(flow);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async create(req: Request, res: Response): Promise<void> {
    try {
      const { nome, etapas } = req.body;
      if (!nome || !Array.isArray(etapas)) {
        res.status(400).json({ error: 'Nome e etapas são obrigatórios.' });
        return;
      }

      const flow = await FlowService.createFlow(nome, etapas);
      res.status(201).json(flow);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async update(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const { nome, etapas } = req.body;

      if (isNaN(id) || !nome || !Array.isArray(etapas)) {
        res.status(400).json({ error: 'ID, Nome e etapas são obrigatórios.' });
        return;
      }

      const flow = await FlowService.updateFlow(id, nome, etapas);
      res.json(flow);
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

      const flow = await FlowService.duplicateFlow(id);
      res.json(flow);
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

      await FlowService.deleteFlow(id);
      res.status(204).end();
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  // Execution controllers
  public static async listExecutions(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      const executions = await FlowService.getExecutionsForFlow(id);
      res.json(executions);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async enrollContact(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const { contatoId } = req.body;

      if (isNaN(id) || !contatoId) {
        res.status(400).json({ error: 'ID do fluxo e contatoId são obrigatórios.' });
        return;
      }

      await FlowService.enrollContactInFlow(contatoId, id);
      res.json({ message: 'Contato inscrito no fluxo com sucesso.' });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async enrollContactsBulk(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const { contatoIds } = req.body;

      if (isNaN(id) || !Array.isArray(contatoIds) || contatoIds.length === 0) {
        res.status(400).json({ error: 'ID do fluxo e contatoIds (array) são obrigatórios.' });
        return;
      }

      const result = await FlowService.enrollContactsInFlowBulk(contatoIds, id);
      res.json({
        message: `${result.enrolled.length} contato(s) inscritos com sucesso.`,
        enrolled: result.enrolled.length,
        skipped: result.skipped,
      });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async cancelExecution(req: Request, res: Response): Promise<void> {
    try {
      const execId = parseInt(req.params.id);
      if (isNaN(execId)) {
        res.status(400).json({ error: 'ID da execução inválido.' });
        return;
      }

      await FlowService.cancelExecution(execId);
      res.json({ message: 'Execução do fluxo cancelada com sucesso.' });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async restartExecution(req: Request, res: Response): Promise<void> {
    try {
      const execId = parseInt(req.params.id);
      if (isNaN(execId)) {
        res.status(400).json({ error: 'ID da execução inválido.' });
        return;
      }

      await FlowService.restartExecution(execId);
      res.json({ message: 'Execução do fluxo reiniciada com sucesso.' });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }
}
