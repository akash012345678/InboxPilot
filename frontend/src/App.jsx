import { useCallback, useEffect, useState } from 'react';
import Sidebar, { NAV_ITEMS } from './components/Sidebar';
import Header from './components/Header';
import DashboardView from './components/DashboardView';
import { fetchAuthStatus, fetchHealth } from './api/aiClient';

/**
 * Root application shell managing navigation state, Gmail OAuth status, and backend health.
 */
export default function App() {
  const [activeSection, setActiveSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [healthStatus, setHealthStatus] = useState('checking');
  const [healthData, setHealthData] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [authStatus, setAuthStatus] = useState({ connected: false, account: null });
  const [oauthNotice, setOauthNotice] = useState(null);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  const refreshStatus = useCallback(async () => {
    setHealthError(null);
    try {
      const [health, auth] = await Promise.all([fetchHealth(), fetchAuthStatus()]);
      setHealthData(health);
      setHealthStatus('online');
      setAuthStatus(auth);
    } catch (err) {
      setHealthData(null);
      setHealthStatus('offline');
      setHealthError(err instanceof Error ? err.message : 'Unable to reach backend API');
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailState = params.get('gmail');
    if (gmailState === 'connected') {
      const email = params.get('email') || '';
      setOauthNotice({
        type: 'success',
        message: email
          ? `Connected Gmail account: ${email}`
          : 'Gmail account connected successfully.',
      });
      setActiveSection('smart-inbox');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (gmailState === 'error') {
      setOauthNotice({
        type: 'error',
        message: params.get('message') || 'Google OAuth authorization failed.',
      });
      setActiveSection('smart-inbox');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (activeSection === 'overview' || activeSection === 'smart-inbox' || healthData === null) {
      refreshStatus();
    }
  }, [activeSection, refreshStatus]);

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
              onSelectSection={setActiveSection}
              healthData={healthData}
              healthStatus={healthStatus}
              healthError={healthError}
              authStatus={authStatus}
              oauthNotice={oauthNotice}
              onClearOauthNotice={() => setOauthNotice(null)}
              onRefreshStatus={refreshStatus}
              emailSubject={emailSubject}
              emailBody={emailBody}
              onSubjectChange={setEmailSubject}
              onBodyChange={setEmailBody}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
