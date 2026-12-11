import OverviewView from './OverviewView';
import SmartInboxView from './SmartInboxView';
import ActionCenterView from './ActionCenterView';
import ApprovalsView from './ApprovalsView';
import FollowupsView from './FollowupsView';
import AgentActivityView from './AgentActivityView';
import SettingsView from './SettingsView';

/**
 * Route container rendering the active InboxPilot AI Agent section.
 */
export default function DashboardView({
  activeSection,
  onSelectSection,
  onOpenEmail,
  selectedEmailId,
  approvalTarget,
  onClearApprovalTarget,
  healthData,
  healthStatus,
  healthError,
  authStatus,
  overviewData,
  overviewLoading,
  overviewError,
  oauthNotice,
  onClearOauthNotice,
  onRefreshStatus,
  onSync,
  syncing,
  emailSubject,
  emailBody,
  onSubjectChange,
  onBodyChange,
}) {
  const isConnected = Boolean(authStatus?.connected || healthData?.gmailConnected);

  if (activeSection === 'overview') {
    return (
      <OverviewView
        healthStatus={healthStatus}
        healthData={healthData}
        healthError={healthError}
        authStatus={authStatus}
        overviewData={overviewData}
        overviewLoading={overviewLoading}
        overviewError={overviewError}
        onSync={onSync}
        syncing={syncing}
        onNavigate={onSelectSection}
        onOpenEmail={onOpenEmail}
      />
    );
  }

  if (activeSection === 'my-inbox') {
    return (
      <SmartInboxView
        authStatus={authStatus}
        oauthNotice={oauthNotice}
        onClearOauthNotice={onClearOauthNotice}
        onRefreshStatus={onRefreshStatus}
        initialSelectedEmailId={selectedEmailId}
      />
    );
  }

  if (activeSection === 'action-center') {
    return (
      <ActionCenterView
        isConnected={isConnected}
        onOpenEmail={onOpenEmail}
        onNavigate={onSelectSection}
        onRefreshStatus={onRefreshStatus}
      />
    );
  }

  if (activeSection === 'approvals') {
    return (
      <ApprovalsView
        isConnected={isConnected}
        authStatus={authStatus}
        onRefreshStatus={onRefreshStatus}
        approvalTarget={approvalTarget}
        onClearApprovalTarget={onClearApprovalTarget}
      />
    );
  }

  if (activeSection === 'follow-ups') {
    return (
      <FollowupsView
        isConnected={isConnected}
        onOpenEmail={onOpenEmail}
      />
    );
  }

  if (activeSection === 'agent-activity') {
    return <AgentActivityView isConnected={isConnected} />;
  }

  return (
    <SettingsView
      authStatus={authStatus}
      healthData={healthData}
      onRefreshStatus={onRefreshStatus}
      emailSubject={emailSubject}
      emailBody={emailBody}
      onSubjectChange={onSubjectChange}
      onBodyChange={onBodyChange}
    />
  );
}
