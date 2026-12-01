/**
 * Random id of this browser, saved with every game. When an account is created
 * here, the guest games of this device with the same name become its own
 * (RPC claim_device_scores).
 */
const KEY = "lexio-device-id";

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}
