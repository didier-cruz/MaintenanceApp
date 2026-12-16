import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { Button, C, PhotoBackground, Shade, fmtDate } from "../ui";
import HolcimLogo from "../HolcimLogo";
import { HERO } from "../images";
import { MESSAGES, activateCode, isExpired, normalizeCode } from "../demo";

/** Primera pantalla de la versión demo: pide el código y lo liga a este teléfono. */
export function DemoCodeScreen() {
  const dispatch = useDispatch();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = normalizeCode(code).length === 9;

  const activate = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await activateCode(code);
      if (res.status === "invalid" || res.status === "other_device") {
        setError(MESSAGES[res.status]);
      } else {
        dispatch({ type: "SET_DEMO", code: normalizeCode(code), result: res });
      }
    } catch (e) {
      setError("No hay conexión. Activa los datos móviles e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PhotoBackground source={HERO} style={st.flex}>
      <Shade from={0.35} to={0.95} />
      <SafeAreaView style={st.flex}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={st.flex}>
          <View style={st.body}>
            <Text style={st.kicker}>Versión demo</Text>
            <Text style={st.title}>Inspección VOSOA{"\n"}sin papel</Text>
            <View style={st.card}>
              <View style={st.logoRow}>
                <HolcimLogo width={150} />
              </View>
              <Text style={st.label}>Código de demo</Text>
              <TextInput
                value={code}
                onChangeText={(t) => {
                  setCode(t);
                  setError("");
                }}
                placeholder="XXXX-XXXX"
                placeholderTextColor={C.muted}
                style={st.input}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
                returnKeyType="done"
                onSubmitEditing={activate}
              />
              {error ? <Text style={st.error}>{error}</Text> : null}
              <Button title="Activar" disabled={!ok} loading={busy} onPress={activate} style={st.mt16} />
              <Text style={st.footnote}>
                El código funciona en un solo teléfono. Incluye 5 equipos y vence 7 días después de activarlo.
              </Text>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </PhotoBackground>
  );
}

/** Se muestra al vencer, al agotar los equipos o si el código se desactiva. */
export function DemoBlockedScreen() {
  const dispatch = useDispatch();
  const demo = useSelector((s) => s.demo);
  const status = isExpired(demo) ? "expired" : demo?.status;
  return (
    <PhotoBackground source={HERO} style={st.flex}>
      <Shade from={0.5} to={0.97} />
      <SafeAreaView style={st.flex}>
        <View style={st.body}>
          <Text style={st.kicker}>Versión demo</Text>
          <Text style={st.title}>Gracias por{"\n"}probar la app</Text>
          <View style={st.card}>
            <View style={st.logoRow}>
              <HolcimLogo width={150} />
            </View>
            <Text style={st.blockTitle}>{MESSAGES[status] ?? "La demo terminó."}</Text>
            <Text style={st.blockText}>
              Para seguir usando la app de inspección VOSOA, contacta a tu proveedor y solicita la versión completa.
            </Text>
            <Button
              title="Usar otro código"
              variant="ghost"
              style={st.mt16}
              onPress={() => dispatch({ type: "SET_DEMO", clear: true })}
            />
          </View>
        </View>
      </SafeAreaView>
    </PhotoBackground>
  );
}

/** Franja con lo que queda de la demo, sobre las pestañas Preventivo / Correctivo. */
export function DemoBanner() {
  const demo = useSelector((s) => s.demo);
  if (!demo?.code) return null;
  const exhausted = demo.status === "exhausted";
  return (
    <View style={[st.banner, exhausted && st.bannerWarn]}>
      <Text style={st.bannerText}>
        {exhausted
          ? "Demo: usaste tus 5 equipos. Cierra la ronda para obtener tu hoja VOSOA."
          : `Demo · quedan ${demo.remaining ?? "—"} de ${demo.max ?? 5} equipos${
              demo.expiresAt ? ` · vence el ${fmtDate(Date.parse(demo.expiresAt))}` : ""
            }`}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, justifyContent: "flex-end", padding: 20, paddingBottom: 28 },
  kicker: { color: C.sky, fontWeight: "800", letterSpacing: 1, textTransform: "uppercase", fontSize: 13 },
  title: { color: "#fff", fontSize: 34, fontWeight: "800", lineHeight: 40, marginTop: 4, marginBottom: 20 },
  card: { backgroundColor: "#fff", borderRadius: 20, padding: 20 },
  logoRow: { alignItems: "center", marginBottom: 18 },
  label: { fontSize: 14, fontWeight: "700", color: C.inkSoft, marginBottom: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 52,
    fontSize: 22,
    letterSpacing: 3,
    textAlign: "center",
    color: C.ink,
    backgroundColor: "#F7F9FB",
  },
  error: { color: C.bad, marginTop: 10, fontWeight: "600" },
  mt16: { marginTop: 16 },
  footnote: { marginTop: 14, color: C.muted, fontSize: 12, textAlign: "center" },
  blockTitle: { fontSize: 20, fontWeight: "800", color: C.ink, textAlign: "center" },
  blockText: { marginTop: 10, fontSize: 15, color: C.inkSoft, textAlign: "center", lineHeight: 21 },
  banner: { backgroundColor: C.sky, paddingVertical: 6, paddingHorizontal: 14 },
  bannerWarn: { backgroundColor: C.warn },
  bannerText: { color: "#fff", fontWeight: "800", fontSize: 13, textAlign: "center" },
});
