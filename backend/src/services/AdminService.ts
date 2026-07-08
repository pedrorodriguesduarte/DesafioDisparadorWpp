import { ContactRepository } from '../repositories/ContactRepository';
import { CampaignRepository } from '../repositories/CampaignRepository';
import { FlowRepository } from '../repositories/FlowRepository';
import { QueueRepository } from '../repositories/QueueRepository';
import { LogRepository } from '../repositories/LogRepository';
import { WhatsAppClient } from '../whatsapp/WhatsAppClient';
import { MessageWorker } from '../workers/MessageWorker';

export class AdminService {
  public static async clearQueue(): Promise<void> {
    await QueueRepository.clearAll();
    await LogRepository.create('WARNING', 'Fila de envio foi completamente limpa pelo administrador.');
  }

  public static async clearMessageHistory(): Promise<void> {
    await QueueRepository.clearHistory();
    await LogRepository.create('INFO', 'Histórico de mensagens enviadas, canceladas e com erro foi removido.');
  }

  public static async deleteAllContacts(): Promise<void> {
    await ContactRepository.clearAll();
    await LogRepository.create('WARNING', 'Todos os contatos do sistema foram excluídos.');
  }

  public static async deleteAllCampaigns(): Promise<void> {
    await CampaignRepository.clearAll();
    await LogRepository.create('WARNING', 'Todas as campanhas do sistema foram excluídas.');
  }

  public static async deleteAllFlows(): Promise<void> {
    await FlowRepository.clearAll();
    await LogRepository.create('WARNING', 'Todos os fluxos de automação do sistema foram excluídos.');
  }

  public static async clearLogs(): Promise<void> {
    await LogRepository.clear();
    // Re-create initial log so database is not blank
    await LogRepository.create('INFO', 'Histórico de logs limpo pelo administrador.');
  }

  public static async disconnectWhatsApp(): Promise<void> {
    const wpp = WhatsAppClient.getInstance();
    await wpp.disconnect();
  }

  public static async generateNewQrCode(): Promise<void> {
    const wpp = WhatsAppClient.getInstance();
    await wpp.disconnect();
    // Run initialization asynchronously so it doesn't block the API response
    wpp.initialize().catch((err) => console.error('Error re-initializing WhatsApp client:', err));
    await LogRepository.create('INFO', 'Forçado reinício da conexão para geração de novo QR Code.');
  }

  public static async restartSystem(): Promise<void> {
    await LogRepository.create('WARNING', 'Iniciando reinicialização do sistema...');

    // 1. Stop background worker
    const worker = MessageWorker.getInstance();
    worker.stop();

    // 2. Disconnect WhatsApp
    const wpp = WhatsAppClient.getInstance();
    await wpp.disconnect();

    // 3. Re-initialize WhatsApp client asynchronously
    wpp.initialize().catch((err) => console.error('Error re-initializing WhatsApp after system restart:', err));

    // 4. Re-start worker
    worker.start();

    await LogRepository.create('SUCCESS', 'Sistema reiniciado com sucesso. Conexão do WhatsApp e Worker recarregados.');
  }

  public static async exportContactsCsv(): Promise<string> {
    const contacts = await ContactRepository.getAllRaw();
    let csv = '\uFEFFNome,WhatsApp,Data de Cadastro\n'; // Include BOM for proper Excel encoding

    contacts.forEach((c) => {
      const safeNome = c.nome.replace(/"/g, '""');
      csv += `"${safeNome}","${c.whatsapp}","${c.created_at}"\n`;
    });

    return csv;
  }

  public static async exportLogsCsv(): Promise<string> {
    // Fetch last 5000 logs for export
    const { logs } = await LogRepository.findAll(5000, 0, 'ALL');
    let csv = '\uFEFFData/Hora,Tipo,Mensagem,Detalhes\n';

    // Reverse logs to export chronological order (oldest first)
    [...logs].reverse().forEach((l) => {
      const safeMsg = l.message.replace(/"/g, '""');
      const safeDet = (l.details || '').replace(/"/g, '""');
      csv += `"${l.timestamp}","${l.type}","${safeMsg}","${safeDet}"\n`;
    });

    return csv;
  }
}
