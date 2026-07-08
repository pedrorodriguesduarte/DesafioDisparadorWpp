import React from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { Phone, Users, Send, AlertTriangle, Clock, RefreshCw, Terminal } from 'lucide-react';

export const DashboardTab: React.FC = () => {
  const { wppStatus, qrCode, stats, logs, connectWhatsApp, disconnectWhatsApp, refreshStats, refreshLogs } = useWebSocket();

  const getStatusLabel = () => {
    switch (wppStatus) {
      case 'connected': return 'Conectado';
      case 'connecting': return 'Conectando...';
      case 'qrcode': return 'Aguardando QR Code';
      case 'disconnected': return 'Desconectado';
      default: return wppStatus;
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Painel de Controle</h1>
          <p className="page-subtitle">Monitore a conexão do WhatsApp, estatísticas e fila em tempo real.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => { refreshStats(); refreshLogs(); }}>
          <RefreshCw className="w-4 h-4" />
          Atualizar Dados
        </button>
      </div>

      <div className="dashboard-grid">
        <div className="card">
          <div className="card-title">
            <Users className="w-5 h-5 text-primary" />
            Contatos
          </div>
          <div className="stat-value">{stats.contatos}</div>
        </div>

        <div className="card">
          <div className="card-title">
            <Send className="w-5 h-5 text-success" />
            Mensagens Enviadas
          </div>
          <div className="stat-value">{stats.enviadas}</div>
        </div>

        <div className="card">
          <div className="card-title">
            <Clock className="w-5 h-5 text-warning" />
            Aguardando Fila
          </div>
          <div className="stat-value">{stats.pendentes + stats.processando}</div>
        </div>

        <div className="card">
          <div className="card-title">
            <AlertTriangle className="w-5 h-5 text-error" />
            Falhas / Erros
          </div>
          <div className="stat-value">{stats.erro}</div>
        </div>
      </div>

      <div className="dashboard-sections">
        {/* WhatsApp Connection Box */}
        <div className="wpp-connection-box">
          <div className="flex justify-between align-center">
            <h3 className="flex align-center gap-2">
              <Phone className="w-5 h-5" />
              Sessão WhatsApp
            </h3>
            <span className={`status-badge ${wppStatus}`}>
              {getStatusLabel()}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexGrow: 1, minHeight: '260px' }}>
            {wppStatus === 'disconnected' && (
              <div style={{ textAlign: 'center' }}>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                  Nenhuma sessão ativa. Clique no botão abaixo para inicializar o WhatsApp e escanear o QR Code.
                </p>
                <button className="btn btn-primary" onClick={connectWhatsApp}>
                  Conectar WhatsApp
                </button>
              </div>
            )}

            {wppStatus === 'connecting' && (
              <div style={{ textAlign: 'center' }}>
                <div style={{ border: '3px solid transparent', borderTopColor: 'var(--primary)', borderRadius: '50%', width: '40px', height: '40px', margin: '0 auto 1.5rem', animation: 'spin 1s linear infinite' }} />
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Iniciando navegador Chromium e instanciando o WPPConnect...
                </p>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.5rem', fontStyle: 'italic' }}>
                  Este processo pode demorar até 1 minuto no primeiro início.
                </p>
              </div>
            )}

            {wppStatus === 'qrcode' && (
              <div style={{ textAlign: 'center', width: '100%' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                  Abra o WhatsApp no seu celular, vá em <strong>Aparelhos Conectados &gt; Conectar um Aparelho</strong> e escaneie o código abaixo.
                </p>
                {qrCode ? (
                  <div className="qr-container">
                    <img src={qrCode} alt="WhatsApp QR Code" />
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '220px' }}>
                    <p style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Carregando QR Code...</p>
                  </div>
                )}
                <button className="btn btn-danger" style={{ marginTop: '1rem' }} onClick={disconnectWhatsApp}>
                  Cancelar Conexão
                </button>
              </div>
            )}

            {wppStatus === 'connected' && (
              <div style={{ textAlign: 'center' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                  <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#10b981', animation: 'pulse 2s infinite' }} />
                </div>
                <h4 style={{ color: '#10b981', marginBottom: '0.5rem' }}>Conectado com Sucesso!</h4>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
                  Seu WhatsApp está autenticado. O sistema está pronto para realizar envios em segundo plano de forma contínua.
                </p>
                <button className="btn btn-danger" onClick={disconnectWhatsApp}>
                  Desconectar Sessão
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Real-time Logs Console */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card-title flex justify-between align-center" style={{ marginBottom: '1rem' }}>
            <span className="flex align-center gap-2">
              <Terminal className="w-5 h-5 text-primary" />
              Terminal de Eventos (Real-time)
            </span>
          </div>

          <div className="logs-console">
            {logs.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '1rem', textAlign: 'center' }}>
                Nenhum log registrado ainda.
              </div>
            ) : (
              logs.map((log) => (
                <div className="log-line" key={log.id}>
                  <span className="log-time">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                  <span className={`log-type ${log.type.toLowerCase()}`}>{log.type}</span>
                  <span className="log-text">
                    {log.message}
                    {log.details && (
                      <span style={{ display: 'block', color: 'hsl(var(--text-muted))', fontSize: '0.75rem', marginTop: '0.15rem', paddingLeft: '0.5rem', borderLeft: '1px solid var(--border-color)' }}>
                        {log.details}
                      </span>
                    )}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Embedded CSS animations for loading spinners */}
      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        @keyframes pulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
      `}</style>
    </div>
  );
};
