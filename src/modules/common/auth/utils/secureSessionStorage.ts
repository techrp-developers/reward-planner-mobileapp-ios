import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Keychain from "react-native-keychain";
import { Platform } from "react-native";

const reportKeychainFailure = (operation: "read" | "write" | "delete", error: unknown) => {
  if (__DEV__ && Platform.OS === "ios") {
    const code = (error as { code?: unknown })?.code;
    const safeCode = typeof code === "string" && /^-?\d+$/.test(code) ? code : "unavailable";
    console.warn("[Auth] Keychain operation failed", { operation, nativeCode: safeCode });
  }
};


const options = (key: string) => ({
  service: `com.rewardsplanners.session.${key}`,
  accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
});

export async function secureSetItem(key: string, value: string): Promise<void> {
  const stored = await Keychain.setGenericPassword(key, value, options(key)).catch(error => {
    reportKeychainFailure("write", error);
    throw error;
  });
  if (!stored) throw new Error("Unable to securely save your session. Please try again.");
  // Remove a previous plaintext value only after secure persistence succeeds.
  await AsyncStorage.removeItem(key);
}

export async function secureGetItem(key: string): Promise<string | null> {
  const stored = await Keychain.getGenericPassword(options(key)).catch(error => {
    reportKeychainFailure("read", error);
    throw error;
  });
  if (stored) return stored.password;
  // Preserve existing sessions and device IDs when upgrading the app.
  const legacyValue = await AsyncStorage.getItem(key);
  if (!legacyValue) return null;
  await secureSetItem(key, legacyValue);
  return legacyValue;
}

export async function secureDeleteItem(key: string): Promise<void> {
  await Promise.all([
    Keychain.resetGenericPassword(options(key)).catch(error => {
      reportKeychainFailure("delete", error);
      throw error;
    }),
    AsyncStorage.removeItem(key),
  ]);
}
