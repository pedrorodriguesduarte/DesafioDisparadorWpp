import { Request, Response } from 'express';
import { AdminService } from '../services/AdminService';

export class AdminController {
  public static async clearQueue(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.clearQueue();
      res.json({ message: 'Fila de envio limpa com sucesso.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async clearHistory(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.clearMessageHistory();
      res.json({ message: 'Histórico de envios limpo com sucesso.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async deleteContacts(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.deleteAllContacts();
      res.json({ message: 'Todos os contatos foram excluídos.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async deleteCampaigns(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.deleteAllCampaigns();
      res.json({ message: 'Todas as campanhas foram excluídas.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async deleteFlows(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.deleteAllFlows();
      res.json({ message: 'Todos os fluxos foram excluídos.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async clearLogs(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.clearLogs();
      res.json({ message: 'Todos os logs foram excluídos.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async disconnectWhatsApp(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.disconnectWhatsApp();
      res.json({ message: 'WhatsApp desconectado com sucesso.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async generateQr(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.generateNewQrCode();
      res.json({ message: 'Conexão reiniciada para geração de novo QR Code.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async restartSystem(req: Request, res: Response): Promise<void> {
    try {
      await AdminService.restartSystem();
      res.json({ message: 'Sistema reiniciado com sucesso.' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async exportContacts(req: Request, res: Response): Promise<void> {
    try {
      const csv = await AdminService.exportContactsCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="contatos_exportados.csv"');
      res.status(200).send(csv);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async exportLogs(req: Request, res: Response): Promise<void> {
    try {
      const csv = await AdminService.exportLogsCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="logs_sistema.csv"');
      res.status(200).send(csv);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}
