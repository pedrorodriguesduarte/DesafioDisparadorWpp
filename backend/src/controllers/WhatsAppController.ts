import { Request, Response } from 'express';
import { WhatsAppClient } from '../whatsapp/WhatsAppClient';

export class WhatsAppController {
  public static getStatus(req: Request, res: Response): void {
    try {
      const wpp = WhatsAppClient.getInstance();
      res.json({
        status: wpp.getStatus(),
        qrCode: wpp.getQrCode(),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async connect(req: Request, res: Response): Promise<void> {
    try {
      const wpp = WhatsAppClient.getInstance();
      const currentStatus = wpp.getStatus();

      if (currentStatus === 'connected') {
        res.json({ message: 'WhatsApp já está conectado.', status: currentStatus });
        return;
      }

      if (currentStatus === 'connecting') {
        res.json({ message: 'WhatsApp já está em processo de inicialização.', status: currentStatus });
        return;
      }

      // Initialize client in background, do not await so API responds instantly
      wpp.initialize().catch((err) => console.error('Erro ao inicializar WhatsApp em background:', err));

      res.json({ message: 'Inicializando conexão do WhatsApp...', status: 'connecting' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async disconnect(req: Request, res: Response): Promise<void> {
    try {
      const wpp = WhatsAppClient.getInstance();
      await wpp.disconnect();
      res.json({ message: 'WhatsApp desconectado com sucesso.', status: 'disconnected' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}
