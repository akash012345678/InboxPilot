import { useCallback, useEffect, useState } from 'react';
import Sidebar, { NAV_ITEMS } from './components/Sidebar';
import Header from './components/Header';
import DashboardView from './components/DashboardView';
import {
  fetchAgentOverview,
  fetchAuthStatus,
  fetchHealth,
  syncGmailApi,
} from './api/aiClient';

/**
 * Root application shell for the InboxPilot autonomous AI email management agent.
 */
export default function App() {
  const [activeSection, setActiveSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedEmailId, setSelectedEmailId] = useState(null);
  const [approvalTarget, setApprovalTarget] = useState(null);

  const [healthStatus, setHealthStatus] = useState('checking');
  const [healthData, setHealthData] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [authStatus, setAuthStatus] = useState({ connected: false, account: null });

  const [overviewData, setOverviewData] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');

  const [oauthNotice, setOauthNotice] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  const refreshStatus = useCallback(async () => {
    setHealthError(null);
    try {
      const [health, auth] = await Promise.all([fetchHealth(), fetchAuthStatus()]);
      setHealthData(health);
      setHealthStatus('online');
      setAuthStatus(auth);

      if (auth?.connected) {
        setOverviewLoading(true);
        setOverviewError('');
        try {
          const overview = await fetchAgentOverview();
          setOverviewData(overview);
        } catch (ovErr) {
          setOverviewError(
            ovErr instanceof Error ? ovErr.message : 'Failed to load agent overview metrics'
          );
        } finally {
          setOverviewLoading(false);
        }
      } else {
        setOverviewData(null);
      }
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
      setActiveSection('my-inbox');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (gmailState === 'error') {
      setOauthNotice({
        type: 'error',
        message: params.get('message') || 'Google OAuth authorization failed.',
      });
      setActiveSection('my-inbox');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [activeSection, refreshStatus]);

  async function handleGlobalSync() {
    setSyncing(true);
    setOverviewError('');
    try {
      await syncGmailApi({ maxResults: 15 });
      await refreshStatus();
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Gmail synchronization failed');
    } finally {
      setSyncing(false);
    }
  }

  function handleOpenEmail(emailId) {
    setSelectedEmailId(emailId);
    setActiveSection('my-inbox');
  }

  function handleNavigateSection(section, target = null) {
    if (section === 'approvals') {
      setApprovalTarget(target);
    }
    setActiveSection(section);
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];
  const badges = {
    'action-center': overviewData?.metrics?.attentionRequiredCount || 0,
    approvals: overviewData?.metrics?.draftsAwaitingApprovalCount || 0,
    'follow-ups': overviewData?.metrics?.upcomingFollowupsCount || 0,
  };

  return (
    <div className="flex min-h-screen bg-[#F5ECDD] text-[#333333]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        badges={badges}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title={activeNav.label}
          onOpenSidebar={() => setSidebarOpen(true)}
          healthStatus={healthStatus}
          gmailEmail={authStatus?.account?.emailAddress || healthData?.gmailEmail}
          onSync={authStatus?.connected ? handleGlobalSync : null}
          syncing={syncing}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <DashboardView
              activeSection={activeSection}
              onSelectSection={handleNavigateSection}
              onOpenEmail={handleOpenEmail}
              selectedEmailId={selectedEmailId}
              approvalTarget={approvalTarget}
              onClearApprovalTarget={() => setApprovalTarget(null)}
              healthData={healthData}
              healthStatus={healthStatus}
              healthError={healthError}
              authStatus={authStatus}
              overviewData={overviewData}
              overviewLoading={overviewLoading}
              overviewError={overviewError}
              oauthNotice={oauthNotice}
              onClearOauthNotice={() => setOauthNotice(null)}
              onRefreshStatus={refreshStatus}
              onSync={handleGlobalSync}
              syncing={syncing}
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
