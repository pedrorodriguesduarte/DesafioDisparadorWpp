import React, { useState } from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { ShieldAlert, Download, RefreshCw, AlertTriangle, Trash2, Unlink } from 'lucide-react';

export const AdminTab: React.FC = () => {
  const { triggerAdminAction } = useWebSocket();
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const API_BASE = 'http://localhost:3001/api';

  const runAction = async (action: string, confirmMessage: string) => {
    if (!confirm(confirmMessage)) return;
    setLoadingAction(action);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const data = await triggerAdminAction(action);
      setSuccessMsg(data.message || 'Operação realizada com sucesso.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao executar ação administrativa.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleExport = (endpoint: string, filename: string) => {
    // Plain window open or a temporary download link to trigger browser download
    const link = document.createElement('a');
    link.href = `${API_BASE}/admin/${endpoint}`;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Painel de Administração</h1>
          <p className="page-subtitle">Ações administrativas avançadas para limpeza de dados, auditoria e reinicialização.</p>
        </div>
      </div>

      {successMsg && (
        <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '1rem', borderRadius: 'var(--radius-md)', color: '#10b981', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          <strong>Sucesso:</strong> {successMsg}
        </div>
      )}

      {errorMsg && (
        <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '1rem', borderRadius: 'var(--radius-md)', color: 'hsl(var(--error))', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          <strong>Erro:</strong> {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
        {/* Connection & System Panel */}
        <div className="card">
          <h3 className="flex align-center gap-2" style={{ color: 'var(--text-main)', marginBottom: '1.25rem', fontSize: '1.1rem' }}>
            <RefreshCw className="w-5 h-5 text-primary" />
            Conexão e Integridade
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Ações de diagnóstico para forçar a reconexão da API do WhatsApp ou reiniciar o despachador de mensagens em segundo plano.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <button
              className="btn btn-secondary w-full"
              style={{ justifyContent: 'flex-start' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('restart-system', 'Deseja realmente reiniciar todo o sistema? O worker de mensagens e o cliente do WhatsApp serão desativados e reativados.')}
            >
              <RefreshCw className={`w-4 h-4 text-primary ${loadingAction === 'restart-system' ? 'animate-spin' : ''}`} />
              Reiniciar Sistema (Worker e WhatsApp)
            </button>

            <button
              className="btn btn-secondary w-full"
              style={{ justifyContent: 'flex-start' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('generate-qr', 'Forçar a re-inicialização gerará um novo QR Code. Continuar?')}
            >
              <ShieldAlert className="w-4 h-4 text-warning" />
              Forçar Geração de Novo QR Code
            </button>

            <button
              className="btn btn-secondary w-full"
              style={{ justifyContent: 'flex-start', color: 'hsl(var(--error))', borderColor: 'hsl(var(--error) / 15%)' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('disconnect-whatsapp', 'Tem certeza que deseja desconectar e desautenticar a sessão do WhatsApp?')}
            >
              <Unlink className="w-4 h-4" />
              Desconectar WhatsApp
            </button>
          </div>
        </div>

        {/* Exports & Reports */}
        <div className="card">
          <h3 className="flex align-center gap-2" style={{ color: 'var(--text-main)', marginBottom: '1.25rem', fontSize: '1.1rem' }}>
            <Download className="w-5 h-5 text-success" />
            Exportações e Relatórios
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Baixe relatórios estruturados de auditoria do banco de dados no formato de planilhas CSV prontas para Excel.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <button className="btn btn-secondary w-full" style={{ justifyContent: 'flex-start' }} onClick={() => handleExport('export-contacts', 'contatos.csv')}>
              <Download className="w-4 h-4 text-success" />
              Exportar Cadastro de Contatos (CSV)
            </button>

            <button className="btn btn-secondary w-full" style={{ justifyContent: 'flex-start' }} onClick={() => handleExport('export-logs', 'logs.csv')}>
              <Download className="w-4 h-4 text-info" />
              Exportar Histórico de Logs (CSV)
            </button>
          </div>
        </div>

        {/* Danger Zone / Data Wipe */}
        <div className="card" style={{ gridColumn: '1 / span 2', border: '1px solid hsl(var(--error) / 25%)', backgroundColor: 'hsl(var(--error) / 2%)' }}>
          <h3 className="flex align-center gap-2" style={{ color: 'hsl(var(--error))', marginBottom: '0.75rem', fontSize: '1.1rem' }}>
            <AlertTriangle className="w-5 h-5" />
            Zona de Perigo - Limpeza e Redefinição de Tabelas
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Estas operações apagam dados permanentemente. As operações de cascata do SQLite garantirão a consistência relacional. <strong>Não é possível reverter estas ações.</strong>
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
            <button
              className="btn btn-danger"
              style={{ padding: '0.75rem' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('clear-queue', 'AVISO: Isto removerá absolutamente todas as mensagens na fila de envio (tanto pendentes quanto prontas). Deseja continuar?')}
            >
              <Trash2 className="w-4 h-4" />
              Limpar Fila de Envio
            </button>

            <button
              className="btn btn-danger"
              style={{ padding: '0.75rem' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('clear-history', 'Isto limpará o histórico de mensagens já enviadas, canceladas ou falhas. Deseja continuar?')}
            >
              <Trash2 className="w-4 h-4" />
              Limpar Histórico de Envios
            </button>

            <button
              className="btn btn-danger"
              style={{ padding: '0.75rem' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('clear-logs', 'Isto limpará todos os logs do terminal de eventos. Deseja continuar?')}
            >
              <Trash2 className="w-4 h-4" />
              Limpar Logs do Sistema
            </button>

            <button
              className="btn btn-danger"
              style={{ padding: '0.75rem' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('delete-contacts', 'AVISO CRÍTICO: Excluir todos os contatos interromperá todas as campanhas e automações ativas imediatamente. Prosseguir?')}
            >
              <Trash2 className="w-4 h-4" />
              Excluir Todos os Contatos
            </button>

            <button
              className="btn btn-danger"
              style={{ padding: '0.75rem' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('delete-campaigns', 'Isto excluirá todas as campanhas do histórico e suas mensagens da fila. Deseja continuar?')}
            >
              <Trash2 className="w-4 h-4" />
              Excluir Todas as Campanhas
            </button>

            <button
              className="btn btn-danger"
              style={{ padding: '0.75rem' }}
              disabled={loadingAction !== null}
              onClick={() => runAction('delete-flows', 'Isto excluirá todos os funis de automação e cancelará todos os contatos em andamento. Deseja continuar?')}
            >
              <Trash2 className="w-4 h-4" />
              Excluir Todos os Fluxos
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
