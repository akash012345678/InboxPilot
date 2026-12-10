/**
 * Return API health and environment readiness metadata.
 */
export function getHealth(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'inboxpilot-backend',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
}
