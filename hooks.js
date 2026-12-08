/**
 * Native Android / Hybrid Integration Hooks for Chek-yar
 * Expose clean no-op stubs on window.NativeHooks for later Android WebView bridge integration.
 */
(function (global) {
  'use strict';

  const NativeHooks = {
    /**
     * Trigger a rewarded video ad for unlocking an extra item slot.
     * @param {string} type - Reward context identifier (e.g. "add_item")
     * @returns {Promise<{ rewarded: boolean }>}
     */
    showRewardedAd(type) {
      console.log('[NativeHooks] showRewardedAd called with type:', type);
      return Promise.resolve({ rewarded: false });
    },

    /**
     * Trigger in-app purchase flow for upgrading to Premium.
     * @param {string} productId - SKU identifier (e.g. "premium_unlimited")
     * @returns {Promise<{ success: boolean }>}
     */
    purchasePremium(productId) {
      console.log('[NativeHooks] purchasePremium called with productId:', productId);
      return Promise.resolve({ success: false });
    },

    /**
     * Indicates whether the app is running inside a native Android shell.
     * @returns {boolean}
     */
    isNativePlatform() {
      return false;
    },
  };

  global.NativeHooks = NativeHooks;
})(window);
