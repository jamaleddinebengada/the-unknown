import { Linking, Platform } from 'react-native';
import Purchases, { PACKAGE_TYPE, type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

/**
 * WhoIsFree Plus / Elite via RevenueCat → Google Play Billing.
 * Store setup: subscriptions plus_monthly, plus_yearly, elite_monthly, elite_yearly; RevenueCat entitlements "plus"
 * (plus + elite products) and "elite" (elite products); one current offering with the four packages.
 * Only the public SDK key is in the app. Prices always come from Google Play. The tier the app trusts is the one the
 * server writes from the RevenueCat webhook (wif_profiles.tier).
 */
export type PaidTier = 'plus' | 'elite';
export type Billing = 'monthly' | 'yearly';
const KEY = Platform.select({ android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY, ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY, default: undefined }) ?? '';
export const subscriptionsAvailable = Platform.OS !== 'web' && KEY.length > 10;
let configuredFor: string | null = null;

export async function initPurchases(userId: string) {
  if (!subscriptionsAvailable) return;
  if (!configuredFor) { Purchases.configure({ apiKey: KEY, appUserID: userId }); configuredFor = userId; }
  else if (configuredFor !== userId) { await Purchases.logIn(userId); configuredFor = userId; }
}
export interface StorePlan { tier: PaidTier; billing: Billing; price: string; perMonth: string | null; trial: string | null; productId: string; pkg: PurchasesPackage }
export function classify(id: string, annual: boolean): { tier: PaidTier; billing: Billing } | null {
  const s = id.toLowerCase();
  const tier: PaidTier | null = s.includes('elite') ? 'elite' : s.includes('plus') ? 'plus' : null;
  return tier ? { tier, billing: annual || /year|annual/.test(s) ? 'yearly' : 'monthly' } : null;
}
export async function getStorePlans(): Promise<StorePlan[]> {
  if (!subscriptionsAvailable) return [];
  const o = await Purchases.getOfferings();
  return (o.current?.availablePackages ?? []).flatMap((pkg) => {
    const c = classify(`${pkg.identifier} ${pkg.product.identifier}`, pkg.packageType === PACKAGE_TYPE.ANNUAL);
    if (!c) return [];
    const p = pkg.product;
    return [{ ...c, pkg, productId: p.identifier, price: p.priceString,
      perMonth: c.billing === 'yearly' && p.price > 0 ? `${(p.price / 12).toFixed(2)} ${p.currencyCode}` : null,
      trial: p.introPrice && p.introPrice.price === 0 ? `${p.introPrice.periodNumberOfUnits} ${p.introPrice.periodUnit.toLowerCase()}` : null }];
  });
}
export const tierOf = (info: CustomerInfo | null | undefined): 'free' | PaidTier =>
  info?.entitlements.active.elite ? 'elite' : info?.entitlements.active.plus ? 'plus' : 'free';
/** Buy / upgrade / downgrade. false = user cancelled. */
export async function buyPlan(plan: StorePlan): Promise<boolean> {
  try {
    let change: { oldProductIdentifier: string } | null = null;
    if (Platform.OS === 'android') {
      const cur = (await Purchases.getCustomerInfo()).activeSubscriptions.find((id) => id.split(':')[0] !== plan.productId.split(':')[0]);
      if (cur) change = { oldProductIdentifier: cur.split(':')[0] };
    }
    const { customerInfo } = await Purchases.purchasePackage(plan.pkg, null, change);
    return tierOf(customerInfo) !== 'free';
  } catch (e) {
    const err = e as { userCancelled?: boolean; code?: string };
    if (err.userCancelled || err.code === Purchases.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return false;
    throw e;
  }
}
export async function restorePurchases() { return subscriptionsAvailable ? tierOf(await Purchases.restorePurchases()) : 'free'; }
export async function manageSubscription() {
  if (subscriptionsAvailable) { try { await Purchases.showManageSubscriptions(); return; } catch { /* fall back */ } }
  await Linking.openURL('https://play.google.com/store/account/subscriptions?package=com.whoisfree.app');
}
