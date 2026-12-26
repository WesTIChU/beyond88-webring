import { verifyApprovedMembers } from '../lib/verification';

export interface Env {
  DB: D1Database;
  GITHUB_TOKEN: string;
  GITHUB_REPOSITORY: string;
  GITHUB_BRANCH: string;
}

export default {
  async fetch() {
    return new Response('Beyond 88 verification worker');
  },

  async scheduled(_controller: ScheduledController, env: Env) {
    await verifyApprovedMembers(env.DB, env);
  }
};
