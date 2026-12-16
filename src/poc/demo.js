import DeviceInfo from "react-native-device-info";
import { DEMO } from "./demoConfig";

export { DEMO };

/** Estados que bloquean la app de inmediato. "exhausted" deja cerrar la ronda pendiente. */
export const BLOCKING = new Set(["expired", "revoked", "other_device", "invalid"]);

export const MESSAGES = {
  invalid: "El código no es válido. Revísalo e inténtalo de nuevo.",
  other_device: "Este código ya está activado en otro teléfono.",
  expired: "La demo venció.",
  revoked: "Este código fue desactivado.",
  exhausted: "Ya usaste los equipos incluidos en la demo.",
};

async function rpc(fn, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`${DEMO.url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: DEMO.key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const deviceId = () => DeviceInfo.getUniqueId();

/** Normaliza lo que se escribe: mayúsculas, sin espacios, con guion en medio. */
export const normalizeCode = (raw) => {
  const s = String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : s;
};

export async function activateCode(code) {
  return rpc("demo_activate", { p_code: normalizeCode(code), p_device: await deviceId() });
}

export async function consumeEquipment(code, equipmentKey) {
  return rpc("demo_consume", { p_code: code, p_device: await deviceId(), p_equipment_key: equipmentKey });
}

export const isExpired = (demo, now = Date.now()) => Boolean(demo?.expiresAt && now >= Date.parse(demo.expiresAt));

/** Hay una ronda abierta con equipos terminados: se deja cerrar para entregar la hoja. */
export const hasPendingSheet = (state) =>
  Object.values(state.rounds).some(
    (r) => !r.closedAt && Object.values(state.inspections).some((i) => i.roundId === r.id && i.completedAt),
  );

/** "code" | "blocked" | "open" */
export function demoGate(state, now = Date.now()) {
  if (!DEMO.enabled) return "open";
  const demo = state.demo;
  if (!demo?.code) return "code";
  if (BLOCKING.has(demo.status) || isExpired(demo, now)) return "blocked";
  if (demo.status === "exhausted" && !hasPendingSheet(state)) return "blocked";
  return "open";
}
