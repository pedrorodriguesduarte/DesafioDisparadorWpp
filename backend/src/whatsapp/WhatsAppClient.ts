import * as wppconnect from '@wppconnect-team/wppconnect';
import { wsManager } from '../config/websocket';
import { LogRepository } from '../repositories/LogRepository';

export type WhatsAppStatus = 'disconnected' | 'connecting' | 'qrcode' | 'connected';

export class WhatsAppClient {
  private static instance: WhatsAppClient | null = null;
  private client: wppconnect.Whatsapp | null = null;
  private status: WhatsAppStatus = 'disconnected';
  private qrCode: string | null = null;
  private isInitializing = false;

  private constructor() {}

  public static getInstance(): WhatsAppClient {
    if (!WhatsAppClient.instance) {
      WhatsAppClient.instance = new WhatsAppClient();
    }
    return WhatsAppClient.instance;
  }

  public getStatus(): WhatsAppStatus {
    return this.status;
  }

  public getQrCode(): string | null {
    return this.qrCode;
  }

  public isClientConnected(): boolean {
    return this.status === 'connected' && this.client !== null;
  }

  /**
   * Initializes WPPConnect client
   */
  public async initialize(): Promise<void> {
    if (this.isInitializing) {
      return;
    }

    if (this.client) {
      // Already connected
      if (this.status === 'connected') {
        return;
      }
      // Re-connect
      await this.disconnect();
    }

    this.isInitializing = true;
    this.updateStatus('connecting');
    await LogRepository.create('INFO', 'Iniciando cliente WPPConnect...');

    try {
      this.client = await wppconnect.create({
        session: 'session-default',
        catchQR: (base64Qr, asciiQR, attempts, urlCode) => {
          this.qrCode = base64Qr; // "data:image/png;base64,..."
          this.updateStatus('qrcode');
          LogRepository.create('INFO', `QR Code gerado para conexão (Tentativa ${attempts})`);
        },
        statusFind: (statusSession, session) => {
          LogRepository.create('INFO', `Estado do WPPConnect alterado: ${statusSession}`);
          if (statusSession === 'isLogged' || statusSession === 'chatsAvailable') {
            this.updateStatus('connected');
            this.qrCode = null;
          } else if (statusSession === 'notLogged' || statusSession === 'desconnectedMobile') {
            this.updateStatus('disconnected');
          }
        },
        headless: 'new', // Modern chrome headless mode
        devtools: false,
        useChrome: false,
        debug: false,
        logQR: false,
        updatesLog: false,
        autoClose: 0,
        disableWelcome: true,
      });

      this.isInitializing = false;
      this.updateStatus('connected');
      this.qrCode = null;
      await LogRepository.create('SUCCESS', 'WhatsApp conectado com sucesso!');

      // Hook disconnect and state change events
      this.client.onStateChange((state) => {
        LogRepository.create('WARNING', `Estado do WhatsApp alterado: ${state}`);
        if (state === 'UNPAIRED' || state === 'CONFLICT' || state === 'UNLAUNCHED') {
          this.disconnect();
        }
      });
    } catch (error: any) {
      this.isInitializing = false;
      this.client = null;
      this.updateStatus('disconnected');
      await LogRepository.create(
        'ERROR',
        'Erro ao inicializar o cliente do WhatsApp',
        error.stack || error.message
      );
      throw error;
    }
  }

  private normalizePhone(whatsapp: string): string {
    const target = whatsapp.trim();
    if (target.includes('@')) {
      return target;
    }

    const digits = target.replace(/\D/g, '');
    if (!digits) {
      throw new Error('Número de WhatsApp inválido.');
    }

    return `${digits}@c.us`;
  }

  /**
   * Resolve o chatId correto (@c.us ou @lid).
   * WhatsApp migrou parte das contas para LID — enviar só com @c.us falha com "No LID for user".
   */
  private async resolveChatId(phoneTarget: string): Promise<string> {
    if (!this.client) {
      throw new Error('WhatsApp não está conectado.');
    }

    try {
      const entry = await this.client.getPnLidEntry(phoneTarget);
      if (entry.lid?._serialized) {
        return entry.lid._serialized;
      }
      if (entry.phoneNumber?._serialized) {
        return entry.phoneNumber._serialized;
      }
    } catch {
      // segue para fallback
    }

    try {
      const status = await this.client.checkNumberStatus(phoneTarget);
      if (!status.numberExists) {
        throw new Error(`O número ${phoneTarget.replace('@c.us', '')} não possui WhatsApp.`);
      }
      if (status.id?._serialized) {
        return status.id._serialized;
      }
    } catch (error: any) {
      if (error.message?.includes('não possui WhatsApp')) {
        throw error;
      }
    }

    return phoneTarget;
  }

  /**
/**
 * Sends text message to a contact
 */
public async sendMessage(whatsapp: string, message: string): Promise<void> {
  if (!this.client || this.status !== 'connected') {
    throw new Error('WhatsApp não está conectado.');
  }

  const phoneTarget = this.normalizePhone(whatsapp);
  const chatId = await this.resolveChatId(phoneTarget);

  const result = await this.client.sendText(chatId, message, {
    createChat: true,
  });

  if (!result) {
    throw new Error('WPPConnect retornou resposta vazia.');
  }
}

  /**
   * Disconnects session and closes Chromium instance
   */
  public async disconnect(): Promise<void> {
    await LogRepository.create('INFO', 'Desconectando sessão do WhatsApp...');
    const prevStatus = this.status;
    this.updateStatus('connecting');

    if (this.client) {
      try {
        await this.client.logout();
        await this.client.close();
      } catch (err) {
        // Swallow close issues
      }
      this.client = null;
    }

    this.qrCode = null;
    this.updateStatus('disconnected');
    await LogRepository.create('WARNING', 'Sessão do WhatsApp encerrada.');
  }

  /**
   * Updates state status and broadcasts to frontend
   */
  private updateStatus(newStatus: WhatsAppStatus): void {
    this.status = newStatus;
    wsManager.broadcast('WPP_STATUS_UPDATE', {
      status: this.status,
      qrCode: this.qrCode,
    });
  }
}
