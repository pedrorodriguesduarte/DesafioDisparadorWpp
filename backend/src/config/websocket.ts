import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';

class WebSocketManager {
  private wss: WebSocketServer | null = null;

  public initialize(server: Server): void {
    this.wss = new WebSocketServer({ server });

    this.wss.on('connection', (ws: WebSocket) => {
      // Send immediate connection confirmation
      ws.send(
        JSON.stringify({
          type: 'WELCOME',
          payload: { message: 'Connected to WebSocket server' },
        })
      );
    });
  }

  /**
   * Broadcasts a JSON message to all currently connected WebSocket clients
   */
  public broadcast(type: string, payload: any): void {
    if (!this.wss) return;

    const data = JSON.stringify({ type, payload });
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(data);
        } catch (error) {
          console.error('Failed to send WebSocket message:', error);
        }
      }
    });
  }
}

export const wsManager = new WebSocketManager();
