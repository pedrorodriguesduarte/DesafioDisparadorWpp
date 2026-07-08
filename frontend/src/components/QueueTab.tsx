import React, { useState, useEffect, useCallback } from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { RefreshCw, Search, ShieldAlert, Ban, Trash2, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';

interface QueueItem {
  id: number;
  contato_id: number;
  contato_nome: string;
  contato_whatsapp: string;
  mensagem: string;
  agendado_para: string;
  status: 'pendente' | 'processando' | 'enviado' | 'erro' | 'cancelado';
  tentativas: number;
  erro?: string;
  campanha_id?: number;
  campanha_nome?: string;
  fluxo_id?: number;
  fluxo_nome?: string;
}

export const QueueTab: React.FC = () => {
  const { refreshStats } = useWebSocket();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const API_BASE = 'http://localhost:3001/api';

  const fetchQueue = useCallback(async () => {
    try {
      const q = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString()
      });

      if (statusFilter !== 'ALL') {
        q.append('status', statusFilter.toLowerCase());
      }
      if (search) {
        q.append('search', search);
      }

      const res = await fetch(`${API_BASE}/queue?${q}`);
      const data = await res.json();
      setQueue(data.queue || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Error fetching queue:', err);
    }
  }, [page, limit, statusFilter, search]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleResend = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/queue/${id}/resend`, { method: 'POST' });
      if (res.ok) {
        fetchQueue();
        refreshStats();
      }
    } catch (err) {
      console.error('Error resending message:', err);
    }
  };

  const handleCancel = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/queue/${id}/cancel`, { method: 'POST' });
      if (res.ok) {
        fetchQueue();
        refreshStats();
      }
    } catch (err) {
      console.error('Error canceling message:', err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Deseja realmente remover esta mensagem da fila permanentemente?')) return;
    try {
      const res = await fetch(`${API_BASE}/queue/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchQueue();
        refreshStats();
      }
    } catch (err) {
      console.error('Error deleting queue item:', err);
    }
  };

  const handleFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setStatusFilter(e.target.value);
    setPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const getSourceLabel = (item: QueueItem) => {
    if (item.campanha_id) {
      return (
        <span style={{ color: 'hsl(var(--primary))', fontSize: '0.8rem' }} title={`Campanha: ${item.campanha_nome}`}>
          Campanha: {item.campanha_nome}
        </span>
      );
    }
    if (item.fluxo_id) {
      return (
        <span style={{ color: 'hsl(var(--warning))', fontSize: '0.8rem' }} title={`Fluxo: ${item.fluxo_nome}`}>
          Fluxo: {item.fluxo_nome}
        </span>
      );
    }
    return <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Avulso</span>;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pendente': return <span className="status-badge connecting">Pendente</span>;
      case 'processando': return <span className="status-badge connecting" style={{ borderColor: 'hsl(var(--info))', color: 'hsl(var(--info))', background: 'rgba(59, 130, 246, 0.1)' }}>Enviando</span>;
      case 'enviado': return <span className="status-badge connected">Enviado</span>;
      case 'erro': return <span className="status-badge disconnected">Erro</span>;
      case 'cancelado': return <span className="status-badge disconnected" style={{ borderColor: 'var(--text-muted)', color: 'var(--text-muted)', background: 'rgba(255, 255, 255, 0.05)' }}>Cancelado</span>;
      default: return <span className="status-badge">{status}</span>;
    }
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Fila de Disparos</h1>
          <p className="page-subtitle">Acompanhe todas as mensagens enviadas, agendadas e falhas no sistema.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => { fetchQueue(); refreshStats(); }}>
          <RefreshCw className="w-4 h-4" />
          Recarregar Fila
        </button>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {/* Toolbar */}
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', padding: '1.25rem 1.5rem', borderBottom: '1px solid hsl(var(--border-color))', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="flex gap-3" style={{ flexGrow: 1, maxWidth: '500px' }}>
            <div style={{ position: 'relative', flexGrow: 1 }}>
              <Search style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'hsl(var(--text-muted))', width: '16px', height: '16px' }} />
              <input
                type="text"
                placeholder="Buscar por contato ou mensagem..."
                className="form-input"
                style={{ width: '100%', paddingLeft: '36px' }}
                value={search}
                onChange={handleSearchChange}
              />
            </div>

            <select className="form-select" style={{ width: '160px' }} value={statusFilter} onChange={handleFilterChange}>
              <option value="ALL">Todos os Status</option>
              <option value="PENDENTE">Pendentes</option>
              <option value="PROCESSANDO">Processando</option>
              <option value="ENVIADO">Enviados</option>
              <option value="ERRO">Erros</option>
              <option value="CANCELADO">Cancelados</option>
            </select>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>Total na Fila: <strong>{total}</strong></span>
        </div>

        {/* Table */}
        <div className="table-container" style={{ border: 'none', borderRadius: 0, marginTop: 0 }}>
          <table className="modern-table">
            <thead>
              <tr>
                <th>Contato</th>
                <th>Origem</th>
                <th style={{ width: '30%' }}>Mensagem</th>
                <th>Agendado Para</th>
                <th>Status</th>
                <th>Tentativas</th>
                <th style={{ width: '150px', textAlign: 'center' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic', padding: '2rem' }}>
                    Nenhuma mensagem registrada na fila com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{item.contato_nome}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{item.contato_whatsapp}</div>
                    </td>
                    <td>{getSourceLabel(item)}</td>
                    <td>
                      <div style={{ fontSize: '0.85rem', maxHeight: '4.5em', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', whiteSpace: 'pre-wrap' }}>
                        {item.mensagem}
                      </div>
                    </td>
                    <td>{new Date(item.agendado_para).toLocaleString()}</td>
                    <td>
                      {getStatusBadge(item.status)}
                      {item.status === 'erro' && item.erro && (
                        <div style={{ fontSize: '0.7rem', color: 'hsl(var(--error))', marginTop: '0.25rem', fontFamily: 'monospace', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.erro}>
                          {item.erro}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{item.tentativas}</td>
                    <td>
                      <div className="flex gap-2 justify-center">
                        {item.status === 'erro' && (
                          <button className="btn btn-secondary" style={{ padding: '0.4rem' }} title="Reenviar Mensagem" onClick={() => handleResend(item.id)}>
                            <ArrowUpRight className="w-4 h-4 text-success" />
                          </button>
                        )}
                        {item.status === 'pendente' && (
                          <button className="btn btn-secondary" style={{ padding: '0.4rem' }} title="Cancelar Envio" onClick={() => handleCancel(item.id)}>
                            <Ban className="w-4 h-4 text-warning" />
                          </button>
                        )}
                        <button className="btn btn-secondary" style={{ padding: '0.4rem' }} title="Remover da Fila" onClick={() => handleDelete(item.id)}>
                          <Trash2 className="w-4 h-4 text-error" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem 1.5rem', borderTop: '1px solid hsl(var(--border-color))', fontSize: '0.875rem', color: 'hsl(var(--text-muted))' }}>
          <div>
            Mostrando {queue.length} de {total} registros.
          </div>
          <div className="flex gap-3 align-center">
            <button
              className="btn btn-secondary"
              style={{ padding: '0.5rem' }}
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>Página {page} de {totalPages}</span>
            <button
              className="btn btn-secondary"
              style={{ padding: '0.5rem' }}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
