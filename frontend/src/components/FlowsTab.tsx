import React, { useState, useEffect } from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { Plus, Play, Trash2, Copy, X, AlertCircle, Clock, Eye, Edit, ShieldAlert, ArrowUp, ArrowDown } from 'lucide-react';

interface FlowEtapa {
  id?: number;
  ordem: number;
  mensagem: string;
  tempo_espera: number;
  tempo_unidade: 'minutos' | 'horas' | 'dias';
}

interface FlowWithDetails {
  id: number;
  nome: string;
  created_at: string;
  etapas: FlowEtapa[];
}

interface FlowExecution {
  id: number;
  contato_id: number;
  contato_nome: string;
  contato_whatsapp: string;
  status: 'ativo' | 'concluido' | 'cancelado';
  etapa_atual_id: number | null;
  etapa_atual_ordem: number | null;
  updated_at: string;
}

interface MiniContact {
  id: number;
  nome: string;
  whatsapp: string;
}

export const FlowsTab: React.FC = () => {
  const { refreshStats } = useWebSocket();
  const [flows, setFlows] = useState<FlowWithDetails[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showEnrollModal, setShowEnrollModal] = useState(false);

  // Flow creator form states
  const [flowNome, setFlowNome] = useState('');
  const [etapas, setEtapas] = useState<FlowEtapa[]>([
    { ordem: 0, mensagem: '', tempo_espera: 5, tempo_unidade: 'minutos' }
  ]);

  // Selected flow for operations
  const [selectedFlowId, setSelectedFlowId] = useState<number | null>(null);
  const [editingFlowId, setEditingFlowId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Enroll contact states
  const [allContacts, setAllContacts] = useState<MiniContact[]>([]);
  const [enrollContactIds, setEnrollContactIds] = useState<number[]>([]);
  const [enrollSearch, setEnrollSearch] = useState('');

  // Flow executions monitoring states
  const [expandedExecutionsFlowId, setExpandedExecutionsFlowId] = useState<number | null>(null);
  const [executions, setExecutions] = useState<FlowExecution[]>([]);

  const API_BASE = 'http://localhost:3001/api';

  const fetchFlows = async () => {
    try {
      const res = await fetch(`${API_BASE}/flows`);
      const data = await res.json();
      setFlows(data || []);
    } catch (err) {
      console.error('Error fetching flows:', err);
    }
  };

  const fetchAllContacts = async () => {
    try {
      const res = await fetch(`${API_BASE}/contacts?limit=500`);
      const data = await res.json();
      setAllContacts(data.contacts || []);
    } catch (err) {
      console.error('Error fetching contacts:', err);
    }
  };

  useEffect(() => {
    fetchFlows();
  }, []);

  const handleDuplicateFlow = async (id: number) => {
    try {
      await fetch(`${API_BASE}/flows/${id}/duplicate`, { method: 'POST' });
      fetchFlows();
      refreshStats();
    } catch (err) {
      console.error('Error duplicating flow:', err);
    }
  };

  const handleDeleteFlow = async (id: number) => {
    if (!confirm('Deseja realmente deletar este fluxo? Todas as etapas e execuções ativas serão removidas.')) return;
    try {
      await fetch(`${API_BASE}/flows/${id}`, { method: 'DELETE' });
      fetchFlows();
      refreshStats();
      if (expandedExecutionsFlowId === id) {
        setExpandedExecutionsFlowId(null);
        setExecutions([]);
      }
    } catch (err) {
      console.error('Error deleting flow:', err);
    }
  };

  const handleEditClick = (flow: FlowWithDetails) => {
    setEditingFlowId(flow.id);
    setFlowNome(flow.nome);
    // Deep copy stages
    setEtapas(flow.etapas.map(e => ({ ...e })));
    setErrorMsg(null);
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (etapas.length === 0) {
      setErrorMsg('O fluxo deve conter pelo menos uma etapa.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/flows/${editingFlowId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: flowNome, etapas })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erro ao atualizar fluxo.');
      }
      setShowEditModal(false);
      setEditingFlowId(null);
      setFlowNome('');
      setEtapas([]);
      fetchFlows();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (etapas.length === 0) {
      setErrorMsg('O fluxo deve conter pelo menos uma etapa.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/flows`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: flowNome, etapas })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erro ao criar fluxo.');
      }
      setShowAddModal(false);
      setFlowNome('');
      setEtapas([{ ordem: 0, mensagem: '', tempo_espera: 5, tempo_unidade: 'minutos' }]);
      fetchFlows();
      refreshStats();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleEnrollClick = (flowId: number) => {
    setSelectedFlowId(flowId);
    setEnrollContactIds([]);
    setEnrollSearch('');
    setErrorMsg(null);
    fetchAllContacts();
    setShowEnrollModal(true);
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (enrollContactIds.length === 0 || !selectedFlowId) {
      setErrorMsg('Selecione pelo menos um contato para inscrever no fluxo.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/flows/${selectedFlowId}/enroll-bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contatoIds: enrollContactIds })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erro ao inscrever contatos.');
      }

      const result = await res.json();
      const currentFlowId = selectedFlowId;

      setShowEnrollModal(false);
      setSelectedFlowId(null);
      setEnrollContactIds([]);
      refreshStats();

      if (result.skipped && result.skipped.length > 0) {
        const skippedNames = result.skipped.map((s: any) => s.reason).join('\n');
        alert(`${result.enrolled} contato(s) inscritos com sucesso.\n\nPulados (${result.skipped.length}):\n${skippedNames}`);
      }

      // Refresh executions panel if open
      if (expandedExecutionsFlowId === currentFlowId) {
        fetchExecutions(currentFlowId);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Execution listings
  const fetchExecutions = async (flowId: number) => {
    try {
      const res = await fetch(`${API_BASE}/flows/${flowId}/executions`);
      const data = await res.json();
      setExecutions(data || []);
    } catch (err) {
      console.error('Error fetching executions:', err);
    }
  };

  const toggleExecutions = (flowId: number) => {
    if (expandedExecutionsFlowId === flowId) {
      setExpandedExecutionsFlowId(null);
      setExecutions([]);
    } else {
      setExpandedExecutionsFlowId(flowId);
      fetchExecutions(flowId);
    }
  };

  const handleCancelExecution = async (execId: number, flowId: number) => {
    if (!confirm('Deseja realmente cancelar este fluxo para o contato selecionado? As próximas mensagens serão suspensas.')) return;
    try {
      await fetch(`${API_BASE}/flows/executions/${execId}/cancel`, { method: 'POST' });
      fetchExecutions(flowId);
      refreshStats();
    } catch (err) {
      console.error('Error canceling execution:', err);
    }
  };

  const handleRestartExecution = async (execId: number, flowId: number) => {
    if (!confirm('Deseja reiniciar a automação deste contato do início (etapa 1)?')) return;
    try {
      await fetch(`${API_BASE}/flows/executions/${execId}/restart`, { method: 'POST' });
      fetchExecutions(flowId);
      refreshStats();
    } catch (err) {
      console.error('Error restarting execution:', err);
    }
  };

  // Stages Management Form Helpers
  const addStageRow = () => {
    setEtapas(prev => [
      ...prev,
      { ordem: prev.length, mensagem: '', tempo_espera: 1, tempo_unidade: 'horas' }
    ]);
  };

  const removeStageRow = (index: number) => {
    setEtapas(prev => {
      const filtered = prev.filter((_, i) => i !== index);
      // Re-map order indexes
      return filtered.map((e, idx) => ({ ...e, ordem: idx }));
    });
  };

  const updateStageField = (index: number, field: keyof FlowEtapa, value: any) => {
    setEtapas(prev => prev.map((e, i) => i === index ? { ...e, [field]: value } : e));
  };

  const moveStageUp = (index: number) => {
    if (index === 0) return;
    setEtapas(prev => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy.map((e, idx) => ({ ...e, ordem: idx }));
    });
  };

  const moveStageDown = (index: number) => {
    if (index === etapas.length - 1) return;
    setEtapas(prev => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy.map((e, idx) => ({ ...e, ordem: idx }));
    });
  };

  const filteredContactsEnroll = allContacts.filter(
    c => c.nome.toLowerCase().includes(enrollSearch.toLowerCase()) || c.whatsapp.includes(enrollSearch)
  );

  const handleEnrollToggle = (id: number) => {
    setEnrollContactIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleEnrollSelectAll = () => {
    const ids = filteredContactsEnroll.map(c => c.id);
    setEnrollContactIds(prev => {
      const added = [...prev];
      ids.forEach(id => { if (!added.includes(id)) added.push(id); });
      return added;
    });
  };

  const handleEnrollDeselectAll = () => {
    const ids = filteredContactsEnroll.map(c => c.id);
    setEnrollContactIds(prev => prev.filter(id => !ids.includes(id)));
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Funis de Automacão</h1>
          <p className="page-subtitle">Configure sequências de mensagens encadeadas com intervalos inteligentes.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setShowAddModal(true); setErrorMsg(null); }}>
          <Plus className="w-4 h-4" />
          Novo Funil (Fluxo)
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {flows.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
            Nenhum fluxo cadastrado. Clique no botão acima para criar o seu primeiro funil.
          </div>
        ) : (
          flows.map((flow) => (
            <div className="card" key={flow.id}>
              <div className="flex justify-between align-center" style={{ marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.2rem', color: 'var(--text-main)' }}>{flow.nome}</h3>
                  <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>Criado em {new Date(flow.created_at).toLocaleDateString()}</span>
                </div>

                <div className="flex gap-2">
                  <button className="btn btn-secondary" onClick={() => toggleExecutions(flow.id)}>
                    <Eye className="w-4 h-4 text-primary" />
                    Enrolados ({expandedExecutionsFlowId === flow.id ? 'Fechar' : 'Ver'})
                  </button>
                  <button className="btn btn-primary" onClick={() => handleEnrollClick(flow.id)}>
                    <Play className="w-4 h-4" />
                    Inscrever Contato
                  </button>
                  <button className="btn btn-secondary" style={{ padding: '0.5rem' }} title="Editar Etapas" onClick={() => handleEditClick(flow)}>
                    <Edit className="w-4 h-4 text-primary" />
                  </button>
                  <button className="btn btn-secondary" style={{ padding: '0.5rem' }} title="Duplicar" onClick={() => handleDuplicateFlow(flow.id)}>
                    <Copy className="w-4 h-4 text-info" />
                  </button>
                  <button className="btn btn-secondary" style={{ padding: '0.5rem' }} title="Excluir" onClick={() => handleDeleteFlow(flow.id)}>
                    <Trash2 className="w-4 h-4 text-error" />
                  </button>
                </div>
              </div>

              {/* Show Stage list summary */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
                <h4 style={{ fontSize: '0.85rem', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Etapas da Régua ({flow.etapas.length})</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  {flow.etapas.map((etapa, idx) => (
                    <div key={etapa.id || idx} style={{ background: 'hsl(var(--bg-sidebar))', border: '1px solid hsl(var(--border-color))', padding: '0.75rem', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'hsl(var(--primary) / 10%)', border: '1px solid hsl(var(--primary) / 20%)', color: 'hsl(var(--primary))', fontSize: '0.7rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0, marginTop: '2px' }}>
                        {idx + 1}
                      </div>
                      <div style={{ overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', color: 'hsl(var(--warning))', fontWeight: 'medium' }}>
                          <Clock className="w-3 h-3" />
                          Esperar {etapa.tempo_espera} {etapa.tempo_unidade}
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-main) / 95%)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '0.25rem' }}>
                          {etapa.mensagem}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Expanded Executions Panel */}
              {expandedExecutionsFlowId === flow.id && (
                <div style={{ borderTop: '1px solid hsl(var(--border-color))', paddingTop: '1rem', marginTop: '1rem' }}>
                  <h4 style={{ fontSize: '0.9rem', color: 'var(--text-main)', marginBottom: '0.75rem' }}>Contatos Inscritos em Andamento</h4>
                  {executions.length === 0 ? (
                    <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.85rem', padding: '1rem 0' }}>
                      Nenhum contato executando este fluxo no momento.
                    </div>
                  ) : (
                    <div className="table-container">
                      <table className="modern-table">
                        <thead>
                          <tr>
                            <th>Contato</th>
                            <th>WhatsApp</th>
                            <th>Status</th>
                            <th>Etapa Atual</th>
                            <th>Última Atualização</th>
                            <th style={{ width: '220px', textAlign: 'center' }}>Ações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {executions.map((exec) => (
                            <tr key={exec.id}>
                              <td style={{ fontWeight: 500 }}>{exec.contato_nome}</td>
                              <td style={{ fontFamily: 'monospace' }}>{exec.contato_whatsapp}</td>
                              <td>
                                <span className={`status-badge ${exec.status === 'ativo' ? 'connecting' : exec.status === 'concluido' ? 'connected' : 'disconnected'}`}>
                                  {exec.status}
                                </span>
                              </td>
                              <td>
                                {exec.etapa_atual_ordem !== null ? (
                                  <span>Etapa {exec.etapa_atual_ordem + 1} de {flow.etapas.length}</span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>Fim do Fluxo</span>
                                )}
                              </td>
                              <td>{new Date(exec.updated_at).toLocaleString()}</td>
                              <td>
                                <div className="flex gap-2 justify-between">
                                  {exec.status === 'ativo' ? (
                                    <button className="btn btn-danger" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }} onClick={() => handleCancelExecution(exec.id, flow.id)}>
                                      Cancelar
                                    </button>
                                  ) : (
                                    <button className="btn btn-secondary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }} disabled>
                                      Cancelar
                                    </button>
                                  )}
                                  <button className="btn btn-secondary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }} onClick={() => handleRestartExecution(exec.id, flow.id)}>
                                    Reiniciar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add Flow Modal */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '750px' }}>
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Criar Novo Funil de Automacão</h3>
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
              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Nome da Automacão</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Funil de Integração de Leads"
                  className="form-input"
                  value={flowNome}
                  onChange={(e) => setFlowNome(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <div className="flex justify-between align-center" style={{ marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.95rem' }}>Etapas de Mensagens</h4>
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }} onClick={addStageRow}>
                    Adicionar Etapa
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '350px', overflowY: 'auto', paddingRight: '0.25rem' }}>
                  {etapas.map((etapa, idx) => (
                    <div key={idx} style={{ background: 'hsl(var(--bg-sidebar))', border: '1px solid hsl(var(--border-color))', borderRadius: 'var(--radius-md)', padding: '1rem', display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: '1rem', alignItems: 'center' }}>
                      <div className="flex flex-column gap-2" style={{ alignItems: 'center' }}>
                        <span style={{ fontWeight: 'bold', fontSize: '1.1rem', color: 'hsl(var(--primary))' }}>#{idx + 1}</span>
                        <div className="flex flex-column gap-1">
                          <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem', borderRadius: '4px' }} disabled={idx === 0} onClick={() => moveStageUp(idx)}>
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem', borderRadius: '4px' }} disabled={idx === etapas.length - 1} onClick={() => moveStageDown(idx)}>
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {/* Waiting Configuration Row */}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Esperar:</span>
                          <input
                            type="number"
                            min={1}
                            required
                            className="form-input"
                            style={{ width: '80px', padding: '0.4rem' }}
                            value={etapa.tempo_espera}
                            onChange={(e) => updateStageField(idx, 'tempo_espera', parseInt(e.target.value) || 1)}
                          />
                          <select
                            className="form-select"
                            style={{ padding: '0.4rem', width: '110px' }}
                            value={etapa.tempo_unidade}
                            onChange={(e) => updateStageField(idx, 'tempo_unidade', e.target.value as any)}
                          >
                            <option value="minutos">Minutos</option>
                            <option value="horas">Horas</option>
                            <option value="dias">Dias</option>
                          </select>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>antes de disparar.</span>
                        </div>

                        {/* Message box */}
                        <textarea
                          required
                          rows={2}
                          placeholder="Digite a mensagem desta etapa (suporta {nome})..."
                          className="form-input form-textarea"
                          style={{ minHeight: '60px' }}
                          value={etapa.mensagem}
                          onChange={(e) => updateStageField(idx, 'mensagem', e.target.value)}
                        />
                      </div>

                      <div>
                        <button type="button" className="btn btn-secondary" style={{ padding: '0.4rem', border: '1px solid hsl(var(--error) / 25%)' }} onClick={() => removeStageRow(idx)}>
                          <Trash2 className="w-4 h-4 text-error" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Salvar Funil</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Flow Modal */}
      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '750px' }}>
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Editar Funil: {flowNome}</h3>
              <button className="btn btn-secondary" style={{ padding: '0.35rem' }} onClick={() => { setShowEditModal(false); setEditingFlowId(null); }}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div style={{ display: 'flex', gap: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '0.75rem', borderRadius: 'var(--radius-md)', color: 'hsl(var(--error))', marginBottom: '1rem', fontSize: '0.875rem' }}>
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit}>
              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Nome da Automacão</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  value={flowNome}
                  onChange={(e) => setFlowNome(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <div className="flex justify-between align-center" style={{ marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.95rem' }}>Etapas de Mensagens</h4>
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }} onClick={addStageRow}>
                    Adicionar Etapa
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '350px', overflowY: 'auto' }}>
                  {etapas.map((etapa, idx) => (
                    <div key={idx} style={{ background: 'hsl(var(--bg-sidebar))', border: '1px solid hsl(var(--border-color))', borderRadius: 'var(--radius-md)', padding: '1rem', display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: '1rem', alignItems: 'center' }}>
                      <div className="flex flex-column gap-2" style={{ alignItems: 'center' }}>
                        <span style={{ fontWeight: 'bold', fontSize: '1.1rem', color: 'hsl(var(--primary))' }}>#{idx + 1}</span>
                        <div className="flex flex-column gap-1">
                          <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem', borderRadius: '4px' }} disabled={idx === 0} onClick={() => moveStageUp(idx)}>
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem', borderRadius: '4px' }} disabled={idx === etapas.length - 1} onClick={() => moveStageDown(idx)}>
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Esperar:</span>
                          <input
                            type="number"
                            min={1}
                            required
                            className="form-input"
                            style={{ width: '80px', padding: '0.4rem' }}
                            value={etapa.tempo_espera}
                            onChange={(e) => updateStageField(idx, 'tempo_espera', parseInt(e.target.value) || 1)}
                          />
                          <select
                            className="form-select"
                            style={{ padding: '0.4rem', width: '110px' }}
                            value={etapa.tempo_unidade}
                            onChange={(e) => updateStageField(idx, 'tempo_unidade', e.target.value as any)}
                          >
                            <option value="minutos">Minutos</option>
                            <option value="horas">Horas</option>
                            <option value="dias">Dias</option>
                          </select>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>antes de disparar.</span>
                        </div>

                        <textarea
                          required
                          rows={2}
                          placeholder="Digite a mensagem desta etapa..."
                          className="form-input form-textarea"
                          style={{ minHeight: '60px' }}
                          value={etapa.mensagem}
                          onChange={(e) => updateStageField(idx, 'mensagem', e.target.value)}
                        />
                      </div>

                      <div>
                        <button type="button" className="btn btn-secondary" style={{ padding: '0.4rem', border: '1px solid hsl(var(--error) / 25%)' }} onClick={() => removeStageRow(idx)}>
                          <Trash2 className="w-4 h-4 text-error" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowEditModal(false); setEditingFlowId(null); }}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Salvar Alterações</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enroll Contact Modal */}
      {showEnrollModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Inscrever Contatos no Funil</h3>
              <button className="btn btn-secondary" style={{ padding: '0.35rem' }} onClick={() => { setShowEnrollModal(false); setSelectedFlowId(null); }}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div style={{ display: 'flex', gap: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '0.75rem', borderRadius: 'var(--radius-md)', color: 'hsl(var(--error))', marginBottom: '1rem', fontSize: '0.875rem' }}>
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleEnrollSubmit}>
              <div className="form-group">
                <label className="form-label">Selecionar Contatos ({enrollContactIds.length} selecionado{enrollContactIds.length !== 1 ? 's' : ''})</label>

                <div className="flex gap-2" style={{ marginBottom: '0.5rem' }}>
                  <input
                    type="text"
                    placeholder="Filtrar por nome ou número..."
                    className="form-input"
                    style={{ flexGrow: 1, padding: '0.5rem 0.75rem' }}
                    value={enrollSearch}
                    onChange={(e) => setEnrollSearch(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.5rem 0.75rem' }} onClick={handleEnrollSelectAll}>
                    Marcar Todos
                  </button>
                  <button type="button" className="btn btn-secondary" style={{ padding: '0.5rem 0.75rem' }} onClick={handleEnrollDeselectAll}>
                    Desmarcar
                  </button>
                </div>

                <div style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid hsl(var(--border-color))', borderRadius: 'var(--radius-md)', padding: '0.5rem', backgroundColor: 'hsl(var(--bg-sidebar))' }}>
                  {filteredContactsEnroll.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', padding: '1rem', fontStyle: 'italic' }}>
                      Nenhum contato encontrado.
                    </div>
                  ) : (
                    filteredContactsEnroll.map((c) => (
                      <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.4rem 0.5rem', cursor: 'pointer', borderRadius: '4px', transition: 'background-color 0.15s' }} className="contact-selection-item">
                        <input
                          type="checkbox"
                          className="checkbox-custom"
                          checked={enrollContactIds.includes(c.id)}
                          onChange={() => handleEnrollToggle(c.id)}
                        />
                        <span style={{ fontSize: '0.875rem' }}>
                          <strong>{c.nome}</strong> ({c.whatsapp})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowEnrollModal(false); setSelectedFlowId(null); }}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Iniciar Automação</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
