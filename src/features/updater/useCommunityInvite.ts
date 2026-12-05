import { saveCommunityInviteSeen } from "./storage.ts";

/**
 * Whether the community group still waits to be opened (a red dot on the island's settings button
 * and on About). Vibe Island fork: that group is fly-island's, and About no longer shows it
 * (ProjectCreditSection), so nothing waits and no dot leads there.
 */
export function useCommunityInvite() {
  return { pending: false, markSeen: saveCommunityInviteSeen };
}
