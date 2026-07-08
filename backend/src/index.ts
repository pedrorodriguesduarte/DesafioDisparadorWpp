import http from 'http';
import app from './app';
import { runMigrations } from './database/migrations';
import { wsManager } from './config/websocket';
import { WhatsAppClient } from './whatsapp/WhatsAppClient';
import { MessageWorker } from './workers/MessageWorker';
import { LogRepository } from './repositories/LogRepository';

const PORT = process.env.PORT || 3001;

async function startServer() {
  try {
    // 1. Create HTTP server from Express app
    const server = http.createServer(app);

    // 2. Initialize WebSocket Server
    wsManager.initialize(server);

    // 3. Run database migrations to ensure schema is intact
    await runMigrations();

    // Start listening on port
    server.listen(PORT, async () => {
      console.log(`[Server] Backend rodando na porta ${PORT}`);
      await LogRepository.create('INFO', `Backend inicializado com sucesso na porta ${PORT}.`);

      // 4. Initialize WhatsApp Singleton Client in the background (avoid blocking port binding)
      const wpp = WhatsAppClient.getInstance();
      wpp.initialize().catch((error) => {
        console.error('[WhatsApp] Erro na inicialização inicial do cliente:', error);
      });

      // 5. Start Background message dispatcher Worker
      const worker = MessageWorker.getInstance();
      worker.start();
    });

    // Handle graceful shutdowns
    const shutdown = async () => {
      console.log('[Server] Finalizando processos do servidor...');
      const worker = MessageWorker.getInstance();
      worker.stop();

      const wpp = WhatsAppClient.getInstance();
      await wpp.disconnect();

      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

  } catch (error) {
    console.error('[Bootstrap] Erro crítico ao inicializar o servidor:', error);
    process.exit(1);
  }
}

startServer();
