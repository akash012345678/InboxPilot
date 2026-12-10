const ACTION_POLICY = {
  // LOW RISK: internal analysis, follow-ups, drafts
  create_followup: {
    riskLevel: 'low',
    requiresApproval: false,
    autoExecuteAllowed: true,
    implemented: true,
  },
  create_reply_draft: {
    riskLevel: 'low',
    requiresApproval: false,
    autoExecuteAllowed: true,
    implemented: true,
  },
  mark_for_review: {
    riskLevel: 'low',
    requiresApproval: false,
    autoExecuteAllowed: true,
    implemented: true,
  },
  record_information: {
    riskLevel: 'low',
    requiresApproval: false,
    autoExecuteAllowed: true,
    implemented: true,
  },
  no_action: {
    riskLevel: 'low',
    requiresApproval: false,
    autoExecuteAllowed: true,
    implemented: true,
  },

  // MEDIUM RISK: organization changes (not implemented with read-only Gmail scope)
  change_labels: {
    riskLevel: 'medium',
    requiresApproval: true,
    autoExecuteAllowed: false,
    implemented: false,
  },
  archive_email: {
    riskLevel: 'medium',
    requiresApproval: true,
    autoExecuteAllowed: false,
    implemented: false,
  },

  // HIGH RISK: external or destructive actions (never auto-executed)
  send_email: {
    riskLevel: 'high',
    requiresApproval: true,
    autoExecuteAllowed: false,
    implemented: false,
  },
  forward_email: {
    riskLevel: 'high',
    requiresApproval: true,
    autoExecuteAllowed: false,
    implemented: false,
  },
  delete_email: {
    riskLevel: 'high',
    requiresApproval: true,
    autoExecuteAllowed: false,
    implemented: false,
  },
};

/**
 * Evaluate risk level, approval requirement, and implementation support for an action type.
 */
export function evaluateActionRisk(actionType) {
  const policy = ACTION_POLICY[actionType];
  if (!policy) {
    return {
      actionType,
      riskLevel: 'high',
      requiresApproval: true,
      autoExecuteAllowed: false,
      implemented: false,
    };
  }
  return { actionType, ...policy };
}

/**
 * Validate whether a proposed or approved AgentAction is permitted to execute.
 */
export function validateActionExecution(action, decision = null) {
  if (!action) {
    return { allowed: false, status: 'failed', reason: 'Action record is missing.' };
  }

  if (action.approvalStatus === 'rejected' || action.executionStatus === 'rejected') {
    return {
      allowed: false,
      status: 'rejected',
      reason: 'Rejected actions cannot be executed.',
    };
  }

  const policy = evaluateActionRisk(action.actionType);

  if (decision?.status === 'needs_review' && action.approvalStatus !== 'approved') {
    return {
      allowed: false,
      status: 'needs_review',
      reason: 'Decision has low confidence and requires human review before execution.',
    };
  }

  if (policy.requiresApproval && action.approvalStatus !== 'approved') {
    return {
      allowed: false,
      status: 'pending_approval',
      reason: `Action "${action.actionType}" (${policy.riskLevel} risk) requires explicit user approval.`,
    };
  }

  if (!policy.implemented) {
    return {
      allowed: false,
      status: 'not_implemented',
      reason: `Action "${action.actionType}" is not implemented (Gmail read-only scope; external/modifying actions disabled).`,
    };
  }

  return { allowed: true, status: 'executing', reason: 'Permitted' };
}
