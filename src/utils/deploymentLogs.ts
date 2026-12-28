export type LogLevelFilter = 'all' | 'error' | 'warn' | 'command' | 'info';

export interface DeploymentLogLine {
  timestamp: number;
  type: string;
  text: string;
}

export interface DeploymentSummary {
  uid: string;
  state: string;
  target: string | null;
  createdAt: number;
}

export function classifyLogLevel(line: DeploymentLogLine): Exclude<LogLevelFilter, 'all'> {
  const type = (line.type || '').toLowerCase();
  const text = (line.text || '').toLowerCase();

  if (type === 'stderr' || type === 'error' || type === 'fatal') return 'error';
  if (/\b(error|failed|exception|syntaxerror|typeerror|enoent|err!)\b/.test(text)) return 'error';
  if (type === 'warning' || type === 'warn' || /\b(warn|warning|deprecated)\b/.test(text)) return 'warn';
  if (type === 'command' || text.startsWith('$ ') || text.startsWith('> ')) return 'command';
  return 'info';
}

export function filterDeploymentLogs(
  logs: DeploymentLogLine[],
  options: { query?: string; level?: LogLevelFilter }
): DeploymentLogLine[] {
  const q = (options.query || '').trim().toLowerCase();
  const level = options.level ?? 'all';

  return logs.filter((line) => {
    if (level !== 'all' && classifyLogLevel(line) !== level) return false;
    if (!q) return true;
    return (
      (line.text || '').toLowerCase().includes(q) ||
      (line.type || '').toLowerCase().includes(q)
    );
  });
}

export function countLogsByLevel(logs: DeploymentLogLine[]): Record<LogLevelFilter, number> {
  const counts: Record<LogLevelFilter, number> = {
    all: logs.length,
    error: 0,
    warn: 0,
    command: 0,
    info: 0,
  };
  for (const line of logs) {
    counts[classifyLogLevel(line)] += 1;
  }
  return counts;
}

export function formatLogsAsText(logs: DeploymentLogLine[]): string {
  return logs
    .map((line) => {
      const ts = new Date(line.timestamp).toISOString();
      const level = classifyLogLevel(line).toUpperCase();
      return `[${ts}] [${level}] ${line.text || `[${line.type}]`}`;
    })
    .join('\n');
}

/**
 * Returns UIDs of production deployments eligible for Instant Rollback:
 * any READY production deployment that is older than the newest READY production deployment.
 */
export function getEligibleRollbackIds(deployments: DeploymentSummary[]): Set<string> {
  const readyProd = deployments
    .filter((d) => d.target === 'production' && d.state.toUpperCase() === 'READY')
    .sort((a, b) => b.createdAt - a.createdAt);

  const eligible = new Set<string>();
  for (let i = 1; i < readyProd.length; i++) {
    eligible.add(readyProd[i].uid);
  }
  return eligible;
}
