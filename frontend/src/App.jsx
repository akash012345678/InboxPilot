import { useEffect, useState } from 'react';
import Sidebar, { NAV_ITEMS } from './components/Sidebar';
import Header from './components/Header';
import DashboardView from './components/DashboardView';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * Root application shell managing navigation state and backend health polling.
 */
export default function App() {
  const [activeSection, setActiveSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [healthStatus, setHealthStatus] = useState('checking');
  const [healthData, setHealthData] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function checkHealth() {
      try {
        const response = await fetch(`${API_BASE_URL}/health`);
        if (!response.ok) {
          throw new Error('Health check failed');
        }
        const data = await response.json();
        if (!cancelled) {
          setHealthData(data);
          setHealthStatus('online');
        }
      } catch {
        if (!cancelled) {
          setHealthData(null);
          setHealthStatus('offline');
        }
      }
    }

    checkHealth();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeNav = NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title={activeNav.label}
          onOpenSidebar={() => setSidebarOpen(true)}
          healthStatus={healthStatus}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <DashboardView
              activeSection={activeSection}
              healthData={healthData}
              healthStatus={healthStatus}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
