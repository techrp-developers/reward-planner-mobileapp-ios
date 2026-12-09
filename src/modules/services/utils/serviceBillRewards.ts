type RewardSummary = {
  wallet_capabilities?: { earning_enabled?: boolean; earn_coins?: unknown };
  bill?: { earning_enabled?: boolean; totals?: { earn_coins?: unknown } };
  earn_coins?: unknown;
};

export function getServiceBillEarnCoins(summary: RewardSummary | null | undefined): number {
  const wallet = summary?.wallet_capabilities;
  const bill = summary?.bill;
  if ((wallet && wallet.earning_enabled !== true) || bill?.earning_enabled === false) return 0;

  const coins = Number(wallet?.earn_coins ?? bill?.totals?.earn_coins ?? summary?.earn_coins);
  return Number.isFinite(coins) && coins > 0 ? Math.floor(coins) : 0;
}
