import React, { useState, useEffect } from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { Plus, Pause, Play, Ban, RefreshCw, Copy, Trash2, X, AlertCircle } from 'lucide-react';

interface CampaignProgress {
  enviadas: number;
  pendentes: number;
  falhas: number;
  total: number;
}

interface CampaignWithProgress {
  id: number;
  nome: string;
  mensagem: string;
  status: 'pendente' | 'em_progresso' | 'pausada' | 'cancelada' | 'concluida';
  created_at: string;
  progress: CampaignProgress;
}

interface MiniContact {
  id: number;
  nome: string;
  whatsapp: string;
}

export const CampaignsTab: React.FC = () => {
  const { refreshStats } = useWebSocket();
  const [campaigns, setCampaigns] = useState<CampaignWithProgress[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);

  // Form states
  const [nome, setNome] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [allContacts, setAllContacts] = useState<MiniContact[]>([]);
  const [selectedContactIds, setSelectedContactIds] = useState<number[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [delayMin, setDelayMin] = useState(0);
  const [delayMax, setDelayMax] = useState(0);

  const API_BASE = 'http://localhost:3001/api';

  const fetchCampaigns = async () => {
    try {
      const res = await fetch(`${API_BASE}/campaigns`);
      const data = await res.json();
      setCampaigns(data || []);
    } catch (err) {
      console.error('Error fetching campaigns:', err);
    }
  };

  const fetchAllContacts = async () => {
    try {
      // Fetch up to 1000 contacts for selection
      const res = await fetch(`${API_BASE}/contacts?limit=1000`);
      const data = await res.json();
      setAllContacts(data.contacts || []);
    } catch (err) {
      console.error('Error fetching selection contacts:', err);
    }
  };

  useEffect(() => {
    fetchCampaigns();
    fetchAllContacts();
  }, []);

  const handlePause = async (id: number) => {
    try {
      await fetch(`${API_BASE}/campaigns/${id}/pause`, { method: 'POST' });
      fetchCampaigns();
      refreshStats();
    } catch (err) {
      console.error('Error pausing campaign:', err);
    }
  };

  const handleResume = async (id: number) => {
    try {
      await fetch(`${API_BASE}/campaigns/${id}/resume`, { method: 'POST' });
      fetchCampaigns();
      refreshStats();
    } catch (err) {
      console.error('Error resuming campaign:', err);
    }
  };

  const handleCancel = async (id: number) => {
    if (!confirm('Deseja realmente cancelar esta campanha? Mensagens pendentes não serão enviadas.')) return;
    try {
      await fetch(`${API_BASE}/campaigns/${id}/cancel`, { method: 'POST' });
      fetchCampaigns();
      refreshStats();
    } catch (err) {
      console.error('Error canceling campaign:', err);
    }
  };

  const handleDuplicate = async (id: number) => {
    try {
      await fetch(`${API_BASE}/campaigns/${id}/duplicate`, { method: 'POST' });
      fetchCampaigns();
      refreshStats();
    } catch (err) {
      console.error('Error duplicating campaign:', err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Deseja realmente deletar esta campanha do histórico?')) return;
    try {
      await fetch(`${API_BASE}/campaigns/${id}`, { method: 'DELETE' });
      fetchCampaigns();
      refreshStats();
    } catch (err) {
      console.error('Error deleting campaign:', err);
    }
  };

  const handleContactSelectAll = () => {
    const filtered = allContacts
      .filter(c => c.nome.toLowerCase().includes(contactSearch.toLowerCase()) || c.whatsapp.includes(contactSearch))
      .map(c => c.id);

    setSelectedContactIds(prev => {
      // Add missing ones from filtered
      const added = [...prev];
      filtered.forEach(id => {
        if (!added.includes(id)) added.push(id);
      });
      return added;
    });
  };

  const handleContactDeselectAll = () => {
    const filtered = allContacts
      .filter(c => c.nome.toLowerCase().includes(contactSearch.toLowerCase()) || c.whatsapp.includes(contactSearch))
      .map(c => c.id);

    setSelectedContactIds(prev => prev.filter(id => !filtered.includes(id)));
  };

  const handleCheckboxToggle = (id: number) => {
    setSelectedContactIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (selectedContactIds.length === 0) {
      setErrorMsg('Selecione pelo menos um contato para enviar a campanha.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/campaigns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome,
          mensagem,
          contatoIds: selectedContactIds,
          delayMinSec: delayMin,
          delayMaxSec: delayMax,
        })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erro ao criar campanha.');
      }
      setShowAddModal(false);
      setNome('');
      setMensagem('');
      setSelectedContactIds([]);
      setDelayMin(0);
      setDelayMax(0);
      fetchCampaigns();
      refreshStats();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Filter contacts inside modal list based on search
  const filteredContactsModal = allContacts.filter(
    (c) =>
      c.nome.toLowerCase().includes(contactSearch.toLowerCase()) ||
      c.whatsapp.includes(contactSearch)
  );

  const getCampaignStatusLabel = (status: string) => {
    switch (status) {
      case 'pendente': return 'Pendente';
      case 'em_progresso': return 'Em Progresso';
      case 'pausada': return 'Pausada';
      case 'cancelada': return 'Cancelada';
      case 'concluida': return 'Concluída';
      default: return status;
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Campanhas (Disparos)</h1>
          <p className="page-subtitle">Crie envios em massa e acompanhe a taxa de entrega em tempo real.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={fetchCampaigns}>
            <RefreshCw className="w-4 h-4" />
            Atualizar
          </button>
          <button className="btn btn-primary" onClick={() => { setShowAddModal(true); setErrorMsg(null); fetchAllContacts(); }}>
            <Plus className="w-4 h-4" />
            Nova Campanha
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {campaigns.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
            Nenhuma campanha cadastrada. Clique em "Nova Campanha" para começar.
          </div>
        ) : (
          campaigns.map((camp) => {
            const { enviadas = 0, falhas = 0, total = 0 } = camp.progress || {};
            const pct = total > 0 ? Math.round((enviadas / total) * 100) : 0;
            return (
              <div className="card" key={camp.id} style={{ borderLeft: `4px solid ${camp.status === 'em_progresso' ? 'hsl(var(--primary))' : camp.status === 'concluida' ? 'hsl(var(--success))' : camp.status === 'pausada' ? 'hsl(var(--warning))' : 'hsl(var(--text-muted))'}` }}>
                <div className="flex justify-between align-center" style={{ marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.15rem' }}>{camp.nome}</h3>
                    <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>Criada em {new Date(camp.created_at).toLocaleString()}</span>
                  </div>

                  <div className="flex gap-2 align-center">
                    <span className={`status-badge ${camp.status === 'concluida' ? 'connected' : camp.status === 'em_progresso' ? 'connecting' : camp.status === 'pausada' ? 'connecting' : camp.status === 'cancelada' ? 'disconnected' : 'disconnected'}`}>
                      {getCampaignStatusLabel(camp.status)}
                    </span>
                  </div>
                </div>

                <div style={{ backgroundColor: 'hsl(var(--bg-sidebar))', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.875rem', marginBottom: '1.25rem', border: '1px solid hsl(var(--border-color))', whiteSpace: 'pre-wrap' }}>
                  {camp.mensagem}
                </div>

                {/* Progress bar info */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.5rem', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'hsl(var(--text-muted))' }}>
                    Entregas: <strong>{enviadas}</strong> enviadas / <strong>{total}</strong> total
                    {falhas > 0 && <span style={{ color: 'hsl(var(--error))', marginLeft: '0.75rem' }}>({falhas} falhas)</span>}
                  </span>
                  <span style={{ fontWeight: 'bold', color: camp.status === 'concluida' ? 'hsl(var(--success))' : 'hsl(var(--primary))' }}>{pct}%</span>
                </div>

                <div className="progress-bar-container" style={{ marginBottom: '1.25rem' }}>
                  <div className="progress-bar-fill" style={{ width: `${pct}%`, backgroundColor: camp.status === 'concluida' ? 'hsl(var(--success))' : 'hsl(var(--primary))' }} />
                </div>

                {/* Action Buttons */}
                <div className="flex justify-between align-center" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div className="flex gap-2">
                    {camp.status === 'em_progresso' && (
                      <button className="btn btn-secondary" onClick={() => handlePause(camp.id)}>
                        <Pause className="w-4 h-4 text-warning" />
                        Pausar
                      </button>
                    )}
                    {camp.status === 'pausada' && (
                      <button className="btn btn-secondary" onClick={() => handleResume(camp.id)}>
                        <Play className="w-4 h-4 text-success" />
                        Retomar
                      </button>
                    )}
                    {(camp.status === 'em_progresso' || camp.status === 'pausada') && (
                      <button className="btn btn-danger" onClick={() => handleCancel(camp.id)}>
                        <Ban className="w-4 h-4" />
                        Cancelar
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button className="btn btn-secondary" style={{ padding: '0.55rem' }} title="Duplicar" onClick={() => handleDuplicate(camp.id)}>
                      <Copy className="w-4 h-4 text-primary" />
                    </button>
                    <button className="btn btn-secondary" style={{ padding: '0.55rem' }} title="Excluir" onClick={() => handleDelete(camp.id)}>
                      <Trash2 className="w-4 h-4 text-error" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Campaign Modal */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '700px' }}>
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Criar Nova Campanha</h3>
              <button className="btn btn-secondary" style={{ padding: '0.35rem' }} onClick={() => setShowAddModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div style={{ display: 'flex', gap: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '0.75rem', borderRadius: 'var(--radius-md)', color: 'hsl(var(--error))', marginBottom: '1rem', fontSize: '0.875rem' }}>
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit}>
              <div className="form-group">
                <label className="form-label">Nome da Campanha</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Campanha de Vendas de Julho"
                  className="form-input"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mensagem do Disparo</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Olá {nome}! Tudo bem? Veja nossa oferta especial..."
                  className="form-input form-textarea"
                  value={mensagem}
                  onChange={(e) => setMensagem(e.target.value)}
                />
                <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>
                  Use o placeholder <strong>{"{nome}"}</strong> para personalizar a mensagem com o nome de cada contato.
                </span>
              </div>

              {/* Contact Selection list inside Modal */}
              <div className="form-group">
                <label className="form-label">Selecionar Destinatários ({selectedContactIds.length} selecionados)</label>

                <div className="flex gap-2" style={{ marginBottom: '0.5rem' }}>
                  <input
                    type="text"
                    placeholder="Filtrar contatos..."
                    className="form-input"
                    style={{ flexGrow: 1, padding: '0.5rem 0.75rem' }}
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.5rem 0.75rem' }} onClick={handleContactSelectAll}>
                    Marcar Todos
                  </button>
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.5rem 0.75rem' }} onClick={handleContactDeselectAll}>
                    Desmarcar
                  </button>
                </div>

                <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid hsl(var(--border-color))', borderRadius: 'var(--radius-md)', padding: '0.5rem', backgroundColor: 'hsl(var(--bg-sidebar))' }}>
                  {filteredContactsModal.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', padding: '1rem', fontStyle: 'italic' }}>
                      Nenhum contato coincide com a busca.
                    </div>
                  ) : (
                    filteredContactsModal.map((c) => (
                      <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.4rem 0.5rem', cursor: 'pointer', borderRadius: '4px', transition: 'background-color 0.15s' }} className="contact-selection-item">
                        <input
                          type="checkbox"
                          className="checkbox-custom"
                          checked={selectedContactIds.includes(c.id)}
                          onChange={() => handleCheckboxToggle(c.id)}
                        />
                        <span style={{ fontSize: '0.875rem' }}>
                          <strong>{c.nome}</strong> ({c.whatsapp})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Delay Settings */}
              <div className="form-group">
                <label className="form-label">Delay entre Envios (Anti-Spam)</label>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>Mín:</span>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      style={{ width: '90px', padding: '0.45rem 0.6rem' }}
                      value={delayMin}
                      onChange={(e) => {
                        const v = Math.max(0, parseInt(e.target.value) || 0);
                        setDelayMin(v);
                        if (delayMax < v) setDelayMax(v);
                      }}
                    />
                    <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>s</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>Máx:</span>
                    <input
                      type="number"
                      min={delayMin}
                      className="form-input"
                      style={{ width: '90px', padding: '0.45rem 0.6rem' }}
                      value={delayMax}
                      onChange={(e) => setDelayMax(Math.max(delayMin, parseInt(e.target.value) || 0))}
                    />
                    <span style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))' }}>s</span>
                  </div>
                  {delayMax > 0 && (
                    <span style={{ fontSize: '0.78rem', color: 'hsl(var(--primary))', background: 'hsl(var(--primary) / 10%)', padding: '0.25rem 0.6rem', borderRadius: 'var(--radius-sm)' }}>
                      ⏱ Cada envio será espaçado {delayMin}s–{delayMax}s aleatoriamente
                    </span>
                  )}
                  {delayMax === 0 && (
                    <span style={{ fontSize: '0.78rem', color: 'hsl(var(--text-muted))' }}>0 = sem delay (todos imediatamente)</span>
                  )}
                </div>
              </div>

              <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Iniciar Disparos</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
