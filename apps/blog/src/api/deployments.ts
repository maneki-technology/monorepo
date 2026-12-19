/**
 * Deployment rows. POST /api/deploy inserts one as 'building' when the admin starts a
 * deploy; scripts/record-deploy.ts writes the result when the workflow run ends.
 */

import type { InStatement } from "@libsql/client";

export type DeployResult = "success" | "failure";

/**
 * Records a finished run. Its own row gets the result, and so does every deploy still
 * waiting that was requested before this build started: the build read those edits, and
 * the run that request started may have been replaced while queued and never record.
 * buildStartedAt is UTC "YYYY-MM-DD HH:MM:SS"; without it only the run's own row changes.
 */
export function finishDeployStatements(deployId: string, status: DeployResult, buildStartedAt: string): InStatement[] {
  return [
    {
      sql: "INSERT INTO deployments (id, triggered_by, status) VALUES (?, 'github', ?) ON CONFLICT(id) DO UPDATE SET status = excluded.status",
      args: [deployId, status],
    },
    ...(buildStartedAt
      ? [
          {
            sql: "UPDATE deployments SET status = ? WHERE status IN ('building', 'deploying') AND created_at <= datetime(?)",
            args: [status, buildStartedAt],
          },
        ]
      : []),
  ];
}
