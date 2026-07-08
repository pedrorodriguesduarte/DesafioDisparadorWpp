import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type WhatsAppStatus = 'disconnected' | 'connecting' | 'qrcode' | 'connected';

export interface SystemStats {
  contatos: number;
  campanhas: number;
  fluxos: number;
  enviadas: number;
  pendentes: number;
  erro: number;
  processando: number;
}

export interface LogEntry {
  id: number;
  timestamp: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  message: string;
  details?: string;
}

interface WebSocketContextType {
  wppStatus: WhatsAppStatus;
  qrCode: string | null;
  stats: SystemStats;
  logs: LogEntry[];
  connectWhatsApp: () => Promise<void>;
  disconnectWhatsApp: () => Promise<void>;
  refreshStats: () => Promise<void>;
  refreshLogs: () => Promise<void>;
  triggerAdminAction: (action: string, payload?: any) => Promise<any>;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

const API_BASE = 'http://localhost:3001/api';
const WS_BASE = 'ws://localhost:3001';

export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [wppStatus, setWppStatus] = useState<WhatsAppStatus>('disconnected');
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [stats, setStats] = useState<SystemStats>({
    contatos: 0,
    campanhas: 0,
    fluxos: 0,
    enviadas: 0,
    pendentes: 0,
    erro: 0,
    processando: 0
  });
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // Fetch stats from Express API
  const refreshStats = useCallback(async () => {
    try {
      // 1. Fetch queue stats
      const qStatsRes = await fetch(`${API_BASE}/queue/stats`);
      const qStats = await qStatsRes.json();

      // 2. Fetch resource counts
      const contactsRes = await fetch(`${API_BASE}/contacts?limit=1`);
      const contactsData = await contactsRes.json();

      const campaignsRes = await fetch(`${API_BASE}/campaigns`);
      const campaignsData = await campaignsRes.json();

      const flowsRes = await fetch(`${API_BASE}/flows`);
      const flowsData = await flowsRes.json();

      setStats({
        contatos: contactsData.total || 0,
        campanhas: campaignsData.length || 0,
        fluxos: flowsData.length || 0,
        enviadas: qStats.enviadas || 0,
        pendentes: qStats.pendentes || 0,
        erro: qStats.erro || 0,
        processando: qStats.processando || 0
      });
    } catch (error) {
      console.error('Failed to refresh stats:', error);
    }
  }, []);

  // Fetch logs from Express API
  const refreshLogs = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/logs?limit=50`);
      const data = await res.json();
      setLogs(data.logs || []);
    } catch (error) {
      console.error('Failed to refresh logs:', error);
    }
  }, []);

  // Fetch initial WhatsApp connection status
  const fetchWppStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/whatsapp/status`);
      const data = await res.json();
      setWppStatus(data.status);
      setQrCode(data.qrCode);
    } catch (error) {
      console.error('Failed to fetch WhatsApp status:', error);
    }
  }, []);

  // Connects WhatsApp
  const connectWhatsApp = async () => {
    try {
      setWppStatus('connecting');
      const res = await fetch(`${API_BASE}/whatsapp/connect`, { method: 'POST' });
      const data = await res.json();
      setWppStatus(data.status);
    } catch (error) {
      console.error('Failed to initiate WhatsApp connection:', error);
      setWppStatus('disconnected');
    }
  };

  // Disconnects WhatsApp
  const disconnectWhatsApp = async () => {
    try {
      setWppStatus('connecting');
      const res = await fetch(`${API_BASE}/whatsapp/disconnect`, { method: 'POST' });
      const data = await res.json();
      setWppStatus(data.status);
      setQrCode(null);
    } catch (error) {
      console.error('Failed to disconnect WhatsApp:', error);
    }
  };

  // Admin trigger endpoint helper
  const triggerAdminAction = async (action: string, payload?: any) => {
    try {
      const res = await fetch(`${API_BASE}/admin/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: payload ? JSON.stringify(payload) : undefined
      });
      const data = await res.json();
      await refreshStats();
      await refreshLogs();
      return data;
    } catch (error) {
      console.error(`Admin action ${action} failed:`, error);
      throw error;
    }
  };

  // Websocket Event Listener Setup
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;

    const connectWS = () => {
      ws = new WebSocket(WS_BASE);

      ws.onopen = () => {
        console.log('[WebSocket] Connected to backend events.');
      };

      ws.onmessage = (event) => {
        try {
          const { type, payload } = JSON.parse(event.data);

          switch (type) {
            case 'WELCOME':
              console.log('[WebSocket] welcome:', payload.message);
              break;

            case 'WPP_STATUS_UPDATE':
              setWppStatus(payload.status);
              setQrCode(payload.qrCode);
              break;

            case 'NEW_LOG':
              setLogs((prev) => [payload, ...prev.slice(0, 49)]);
              // Automatically trigger statistics refresh if log signifies execution updates
              refreshStats();
              break;

            case 'LOGS_CLEARED':
              setLogs([]);
              break;

            case 'QUEUE_CHANGED':
            case 'CONTACTS_CHANGED':
            case 'CAMPAIGNS_CHANGED':
            case 'FLOWS_CHANGED':
            case 'STATS_UPDATE':
              refreshStats();
              break;

            default:
              break;
          }
        } catch (err) {
          console.error('[WebSocket] Parsing message error:', err);
        }
      };

      ws.onclose = () => {
        console.log('[WebSocket] Closed. Attempting reconnect in 3s...');
        reconnectTimeout = setTimeout(connectWS, 3000);
      };

      ws.onerror = (error) => {
        console.error('[WebSocket] Error:', error);
        ws?.close();
      };
    };

    // Initial API fetches
    fetchWppStatus();
    refreshStats();
    refreshLogs();

    // Start WS Connection
    connectWS();

    return () => {
      if (ws) ws.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [fetchWppStatus, refreshStats, refreshLogs]);

  return (
    <WebSocketContext.Provider
      value={{
        wppStatus,
        qrCode,
        stats,
        logs,
        connectWhatsApp,
        disconnectWhatsApp,
        refreshStats,
        refreshLogs,
        triggerAdminAction
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
};

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};
