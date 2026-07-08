import React, { useState } from 'react';
import { WebSocketProvider, useWebSocket } from './context/WebSocketContext';
import { DashboardTab } from './components/DashboardTab';
import { ContactsTab } from './components/ContactsTab';
import { CampaignsTab } from './components/CampaignsTab';
import { FlowsTab } from './components/FlowsTab';
import { QueueTab } from './components/QueueTab';
import { AdminTab } from './components/AdminTab';
import { LayoutDashboard, Users, Send, GitFork, ListOrdered, Settings, Smartphone } from 'lucide-react';

type Tab = 'dashboard' | 'contacts' | 'campaigns' | 'flows' | 'queue' | 'admin';

const DashboardLayout: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const { wppStatus } = useWebSocket();

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'dashboard': return <DashboardTab />;
      case 'contacts': return <ContactsTab />;
      case 'campaigns': return <CampaignsTab />;
      case 'flows': return <FlowsTab />;
      case 'queue': return <QueueTab />;
      case 'admin': return <AdminTab />;
      default: return <DashboardTab />;
    }
  };

  const getWppIndicatorClass = () => {
    switch (wppStatus) {
      case 'connected': return 'bg-emerald-500 shadow-emerald-500/50';
      case 'connecting': return 'bg-amber-500 animate-pulse shadow-amber-500/50';
      case 'qrcode': return 'bg-cyan-500 shadow-cyan-500/50';
      case 'disconnected': return 'bg-rose-500 shadow-rose-500/50';
      default: return 'bg-rose-500';
    }
  };

  const getWppIndicatorText = () => {
    switch (wppStatus) {
      case 'connected': return 'Conectado';
      case 'connecting': return 'Conectando';
      case 'qrcode': return 'QR Code Pendente';
      case 'disconnected': return 'Desconectado';
      default: return wppStatus;
    }
  };

  return (
    <div className="app-container">
      {/* logo gradient helper for svg */}
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <linearGradient id="logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#a5f3fc" />
          </linearGradient>
        </defs>
      </svg>

      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <Smartphone className="w-6 h-6" style={{ stroke: 'url(#logo-grad)' }} />
          <span>WppDisparador</span>
        </div>

        <nav className="sidebar-menu">
          <button
            className={`sidebar-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard />
            <span>Painel</span>
          </button>

          <button
            className={`sidebar-item ${activeTab === 'contacts' ? 'active' : ''}`}
            onClick={() => setActiveTab('contacts')}
          >
            <Users />
            <span>Contatos</span>
          </button>

          <button
            className={`sidebar-item ${activeTab === 'campaigns' ? 'active' : ''}`}
            onClick={() => setActiveTab('campaigns')}
          >
            <Send />
            <span>Campanhas</span>
          </button>

          <button
            className={`sidebar-item ${activeTab === 'flows' ? 'active' : ''}`}
            onClick={() => setActiveTab('flows')}
          >
            <GitFork />
            <span>Funis / Automação</span>
          </button>

          <button
            className={`sidebar-item ${activeTab === 'queue' ? 'active' : ''}`}
            onClick={() => setActiveTab('queue')}
          >
            <ListOrdered />
            <span>Fila de Disparos</span>
          </button>

          <button
            className={`sidebar-item ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => setActiveTab('admin')}
          >
            <Settings />
            <span>Administração</span>
          </button>
        </nav>

        {/* Global Connection Badge Status Footer */}
        <div style={{ marginTop: 'auto', borderTop: '1px solid hsl(var(--border-color))', paddingTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem' }}>
          <div style={{ position: 'relative', display: 'flex', height: '10px', width: '10px' }}>
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              wppStatus === 'connected' ? 'bg-emerald-400' : wppStatus === 'connecting' ? 'bg-amber-400' : wppStatus === 'qrcode' ? 'bg-cyan-400' : 'bg-rose-400'
            }`} />
            <span className={`relative inline-flex rounded-full h-10px w-10px style-status-dot ${getWppIndicatorClass()}`} style={{ width: '10px', height: '10px', borderRadius: '50%' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.75rem', color: 'hsl(var(--text-muted))' }}>Sessão WhatsApp:</span>
            <span style={{ fontWeight: 600, color: 'var(--text-main)', textTransform: 'capitalize' }}>{getWppIndicatorText()}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        {renderActiveTab()}
      </main>
    </div>
  );
};

function App() {
  return (
    <WebSocketProvider>
      <DashboardLayout />
    </WebSocketProvider>
  );
}

export default App;
