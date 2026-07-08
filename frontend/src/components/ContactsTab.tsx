import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { Search, Plus, Upload, Trash2, Edit, ChevronLeft, ChevronRight, X, AlertCircle, FileText, ClipboardList, CheckCircle2 } from 'lucide-react';

interface Contact {
  id: number;
  nome: string;
  whatsapp: string;
  created_at: string;
}

type ImportTab = 'file' | 'paste';

export const ContactsTab: React.FC = () => {
  const { refreshStats } = useWebSocket();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(15);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const [formNome, setFormNome] = useState('');
  const [formWpp, setFormWpp] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);

  // Import state
  const [importTab, setImportTab] = useState<ImportTab>('file');
  const [csvPasteData, setCsvPasteData] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importStats, setImportStats] = useState<{ imported: number; skipped: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const API_BASE = 'http://localhost:3001/api';

  const fetchContacts = useCallback(async () => {
    try {
      const q = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        search
      });
      const res = await fetch(`${API_BASE}/contacts?${q}`);
      const data = await res.json();
      setContacts(data.contacts || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Error fetching contacts:', err);
    }
  }, [page, limit, search]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
    setSelectedIds([]);
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(contacts.map((c) => c.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: formNome, whatsapp: formWpp })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erro desconhecido ao adicionar contato.');
      }
      setShowAddModal(false);
      setFormNome('');
      setFormWpp('');
      fetchContacts();
      refreshStats();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleEditClick = (c: Contact) => {
    setEditingId(c.id);
    setFormNome(c.nome);
    setFormWpp(c.whatsapp);
    setErrorMsg(null);
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/contacts/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: formNome, whatsapp: formWpp })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Erro ao editar contato.');
      }
      setShowEditModal(false);
      setEditingId(null);
      setFormNome('');
      setFormWpp('');
      fetchContacts();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteOne = async (id: number) => {
    if (!confirm('Deseja realmente excluir este contato?')) return;
    try {
      await fetch(`${API_BASE}/contacts/${id}`, { method: 'DELETE' });
      setSelectedIds((prev) => prev.filter((item) => item !== id));
      fetchContacts();
      refreshStats();
    } catch (err) {
      console.error('Error deleting contact:', err);
    }
  };

  const handleDeleteMany = async () => {
    if (!confirm(`Deseja realmente excluir os ${selectedIds.length} contatos selecionados?`)) return;
    try {
      const res = await fetch(`${API_BASE}/contacts/delete-many`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds })
      });
      if (res.ok) {
        setSelectedIds([]);
        fetchContacts();
        refreshStats();
      }
    } catch (err) {
      console.error('Error bulk deleting:', err);
    }
  };

  // --- CSV File helpers ---
  const readFileAsText = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = () => reject(new Error('Falha ao ler o arquivo.'));
      reader.readAsText(file, 'UTF-8');
    });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.endsWith('.csv') && file.type !== 'text/csv') {
        setErrorMsg('Por favor, selecione um arquivo .csv válido.');
        return;
      }
      setCsvFile(file);
      setErrorMsg(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (!file.name.endsWith('.csv') && file.type !== 'text/csv') {
        setErrorMsg('Por favor, solte um arquivo .csv válido.');
        return;
      }
      setCsvFile(file);
      setErrorMsg(null);
    }
  };

  const sendCsvText = async (csvText: string) => {
    const res = await fetch(`${API_BASE}/contacts/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao importar contatos.');
    return data;
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setImportStats(null);
    setIsImporting(true);

    try {
      let csvText = '';

      if (importTab === 'file') {
        if (!csvFile) throw new Error('Selecione um arquivo CSV antes de importar.');
        csvText = await readFileAsText(csvFile);
      } else {
        if (!csvPasteData.trim()) throw new Error('Cole o conteúdo CSV antes de importar.');
        csvText = csvPasteData;
      }

      const data = await sendCsvText(csvText);
      setImportStats(data);
      setCsvPasteData('');
      setCsvFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      fetchContacts();
      refreshStats();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsImporting(false);
    }
  };

  const resetImportModal = () => {
    setShowImportModal(false);
    setImportStats(null);
    setErrorMsg(null);
    setCsvPasteData('');
    setCsvFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Gestão de Contatos</h1>
          <p className="page-subtitle">Adicione, edite ou importe bases de números para seus disparos.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={() => { setShowImportModal(true); setImportStats(null); setErrorMsg(null); setImportTab('file'); }}>
            <Upload className="w-4 h-4" />
            Importar CSV
          </button>
          <button className="btn btn-primary" onClick={() => { setShowAddModal(true); setErrorMsg(null); }}>
            <Plus className="w-4 h-4" />
            Novo Contato
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {/* Table Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem 1.5rem', borderBottom: '1px solid hsl(var(--border-color))' }}>
          <div style={{ position: 'relative', width: '300px' }}>
            <Search style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'hsl(var(--text-muted))', width: '16px', height: '16px' }} />
            <input
              type="text"
              placeholder="Buscar contato..."
              className="form-input"
              style={{ width: '100%', paddingLeft: '36px' }}
              value={search}
              onChange={handleSearchChange}
            />
          </div>

          <div>
            {selectedIds.length > 0 && (
              <button className="btn btn-danger" onClick={handleDeleteMany}>
                <Trash2 className="w-4 h-4" />
                Excluir Selecionados ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Contacts Table */}
        <div className="table-container" style={{ border: 'none', borderRadius: 0, marginTop: 0 }}>
          <table className="modern-table">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>
                  <input
                    type="checkbox"
                    className="checkbox-custom"
                    checked={contacts.length > 0 && selectedIds.length === contacts.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th>Nome</th>
                <th>WhatsApp (Número)</th>
                <th>Data de Cadastro</th>
                <th style={{ width: '120px', textAlign: 'center' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {contacts.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic', padding: '2rem' }}>
                    Nenhum contato encontrado.
                  </td>
                </tr>
              ) : (
                contacts.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <input
                        type="checkbox"
                        className="checkbox-custom"
                        checked={selectedIds.includes(c.id)}
                        onChange={() => handleSelectOne(c.id)}
                      />
                    </td>
                    <td style={{ fontWeight: 500 }}>{c.nome}</td>
                    <td style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }}>{c.whatsapp}</td>
                    <td>{new Date(c.created_at).toLocaleString()}</td>
                    <td>
                      <div className="flex gap-2 justify-between">
                        <button className="btn btn-secondary" style={{ padding: '0.4rem' }} onClick={() => handleEditClick(c)}>
                          <Edit className="w-4 h-4 text-primary" />
                        </button>
                        <button className="btn btn-secondary" style={{ padding: '0.4rem' }} onClick={() => handleDeleteOne(c.id)}>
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

        {/* Table Pagination */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem 1.5rem', borderTop: '1px solid hsl(var(--border-color))', fontSize: '0.875rem', color: 'hsl(var(--text-muted))' }}>
          <div>
            Mostrando {contacts.length} de {total} contatos.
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

      {/* Add Modal */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Cadastrar Novo Contato</h3>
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
            <form onSubmit={handleAddSubmit}>
              <div className="form-group">
                <label className="form-label">Nome Completo</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: João Silva"
                  className="form-input"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">WhatsApp (DDI + DDD + Número)</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 5511999999999"
                  className="form-input"
                  value={formWpp}
                  onChange={(e) => setFormWpp(e.target.value)}
                />
                <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>Certifique-se de incluir o DDI (55 para Brasil) e DDD sem espaços ou caracteres especiais.</span>
              </div>
              <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Adicionar Contato</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Editar Informações do Contato</h3>
              <button className="btn btn-secondary" style={{ padding: '0.35rem' }} onClick={() => setShowEditModal(false)}>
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
              <div className="form-group">
                <label className="form-label">Nome Completo</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">WhatsApp</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  value={formWpp}
                  onChange={(e) => setFormWpp(e.target.value)}
                />
              </div>
              <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowEditModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Salvar Alterações</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {showImportModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '680px' }}>
            <div className="flex justify-between align-center" style={{ marginBottom: '1.5rem' }}>
              <h3>Importar Contatos via CSV</h3>
              <button className="btn btn-secondary" style={{ padding: '0.35rem' }} onClick={resetImportModal}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tab switcher */}
            {!importStats && (
              <div style={{ display: 'flex', gap: '0', marginBottom: '1.5rem', background: 'hsl(var(--bg-sidebar))', borderRadius: 'var(--radius-md)', padding: '4px', border: '1px solid hsl(var(--border-color))' }}>
                <button
                  type="button"
                  onClick={() => { setImportTab('file'); setErrorMsg(null); }}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.6rem 1rem',
                    borderRadius: 'calc(var(--radius-md) - 2px)',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 500,
                    fontSize: '0.875rem',
                    transition: 'all 0.15s ease',
                    background: importTab === 'file' ? 'hsl(var(--primary))' : 'transparent',
                    color: importTab === 'file' ? '#fff' : 'hsl(var(--text-muted))',
                  }}
                >
                  <FileText style={{ width: '16px', height: '16px' }} />
                  Upload de Arquivo
                </button>
                <button
                  type="button"
                  onClick={() => { setImportTab('paste'); setErrorMsg(null); }}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.6rem 1rem',
                    borderRadius: 'calc(var(--radius-md) - 2px)',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 500,
                    fontSize: '0.875rem',
                    transition: 'all 0.15s ease',
                    background: importTab === 'paste' ? 'hsl(var(--primary))' : 'transparent',
                    color: importTab === 'paste' ? '#fff' : 'hsl(var(--text-muted))',
                  }}
                >
                  <ClipboardList style={{ width: '16px', height: '16px' }} />
                  Colar Texto
                </button>
              </div>
            )}

            {/* Error message */}
            {errorMsg && (
              <div style={{ display: 'flex', gap: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '0.75rem', borderRadius: 'var(--radius-md)', color: 'hsl(var(--error))', marginBottom: '1rem', fontSize: '0.875rem' }}>
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Success stats */}
            {importStats ? (
              <div>
                <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                  <CheckCircle2 style={{ width: '52px', height: '52px', color: '#10b981', margin: '0 auto 0.75rem' }} />
                  <h4 style={{ color: '#10b981', marginBottom: '0.25rem' }}>Importação Concluída!</h4>
                  <p style={{ color: 'hsl(var(--text-muted))', fontSize: '0.875rem' }}>Os contatos foram processados com sucesso.</p>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div style={{ padding: '1.25rem', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    <div style={{ color: '#10b981', fontSize: '2rem', fontWeight: 'bold', lineHeight: 1 }}>{importStats.imported}</div>
                    <div style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', marginTop: '0.4rem' }}>Importados / Atualizados</div>
                  </div>
                  <div style={{ padding: '1.25rem', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    <div style={{ color: 'hsl(var(--error))', fontSize: '2rem', fontWeight: 'bold', lineHeight: 1 }}>{importStats.skipped}</div>
                    <div style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))', marginTop: '0.4rem' }}>Ignorados / Inválidos</div>
                  </div>
                </div>
                <button className="btn btn-primary w-full" onClick={resetImportModal}>Fechar</button>
              </div>
            ) : (
              <form onSubmit={handleImportSubmit}>
                {/* FILE upload tab */}
                {importTab === 'file' && (
                  <div className="form-group">
                    {/* Drag and drop zone */}
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${isDragging ? 'hsl(var(--primary))' : csvFile ? '#10b981' : 'hsl(var(--border-color))'}`,
                        borderRadius: 'var(--radius-md)',
                        padding: '2.5rem 1.5rem',
                        textAlign: 'center',
                        cursor: 'pointer',
                        background: isDragging
                          ? 'rgba(var(--primary-raw, 99,102,241), 0.06)'
                          : csvFile
                          ? 'rgba(16, 185, 129, 0.05)'
                          : 'hsl(var(--bg-sidebar))',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {csvFile ? (
                        <>
                          <FileText style={{ width: '40px', height: '40px', color: '#10b981', margin: '0 auto 0.75rem' }} />
                          <p style={{ fontWeight: 600, color: '#10b981', marginBottom: '0.25rem' }}>{csvFile.name}</p>
                          <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
                            {(csvFile.size / 1024).toFixed(1)} KB — clique para trocar o arquivo
                          </p>
                        </>
                      ) : (
                        <>
                          <Upload style={{ width: '40px', height: '40px', color: 'hsl(var(--text-muted))', margin: '0 auto 0.75rem' }} />
                          <p style={{ fontWeight: 600, color: 'hsl(var(--text-primary))', marginBottom: '0.25rem' }}>
                            Arraste seu arquivo CSV aqui
                          </p>
                          <p style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
                            ou clique para selecionar do computador
                          </p>
                        </>
                      )}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      style={{ display: 'none' }}
                      onChange={handleFileChange}
                    />

                    {/* Format hint */}
                    <div style={{ marginTop: '1rem', padding: '0.75rem 1rem', background: 'hsl(var(--bg-sidebar))', border: '1px solid hsl(var(--border-color))', borderRadius: 'var(--radius-md)', fontSize: '0.8rem' }}>
                      <p style={{ color: 'hsl(var(--text-muted))', marginBottom: '0.35rem', fontWeight: 500 }}>📋 Formato esperado do CSV:</p>
                      <code style={{ color: 'hsl(var(--text-primary))', fontFamily: 'monospace', display: 'block' }}>
                        Nome,WhatsApp<br />
                        João Silva,5511999999999<br />
                        Maria Santos,5521988888888
                      </code>
                      <p style={{ color: 'hsl(var(--text-muted))', marginTop: '0.5rem' }}>
                        Separadores aceitos: <strong>vírgula</strong> ou <strong>ponto e vírgula</strong>. Telefone deve conter apenas dígitos com DDI.
                      </p>
                    </div>
                  </div>
                )}

                {/* PASTE tab */}
                {importTab === 'paste' && (
                  <div className="form-group">
                    <label className="form-label">Cole os dados CSV abaixo</label>
                    <textarea
                      rows={10}
                      placeholder={"Nome,WhatsApp\nJoão Silva,5511999999999\nMaria Santos,5521988888888"}
                      className="form-input form-textarea"
                      style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}
                      value={csvPasteData}
                      onChange={(e) => setCsvPasteData(e.target.value)}
                    />
                    <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>
                      O CSV deve conter o cabeçalho <strong>Nome,WhatsApp</strong> na primeira linha. Telefones devem conter apenas dígitos com DDI.
                    </span>
                  </div>
                )}

                <div className="flex gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={resetImportModal}>Cancelar</button>
                  <button type="submit" className="btn btn-primary" disabled={isImporting}>
                    {isImporting ? 'Processando...' : 'Processar Importação'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
