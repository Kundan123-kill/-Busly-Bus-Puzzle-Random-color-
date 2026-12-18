/**
 * Placeholder AdService stub for future integration.
 * Keep ADS_ENABLED = false; no ad UI or network calls are performed.
 */
export const ADS_ENABLED = false;

export const AdService = {
  isEnabled(): boolean {
    return ADS_ENABLED;
  },
  async preload(): Promise<void> {
    if (!ADS_ENABLED) return;
  },
  async showInterstitial(): Promise<boolean> {
    if (!ADS_ENABLED) return false;
    return false;
  },
  async showRewarded(): Promise<boolean> {
    if (!ADS_ENABLED) return false;
    return false;
  },
};
