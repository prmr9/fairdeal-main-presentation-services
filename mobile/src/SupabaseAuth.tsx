import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { T, Input, Button, C } from "./ui";
import {
  authRedirect,
  friendlyAuthError,
  passwordProblem,
  supabase,
} from "./supabase";

type Mode = "login" | "signup" | "forgot" | "reset";

/** Sign in · Sign up · Forgot password · Set new password (Supabase Auth). */
export function SupabaseAuth({
  initialMode = "login",
  onSignedIn,
  onPasswordReset,
}: {
  initialMode?: Mode;
  onSignedIn: () => Promise<void>;
  onPasswordReset?: () => void;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const switchTo = (m: Mode) => {
    setMode(m);
    setError("");
    setNotice("");
    setPassword("");
    setConfirm("");
  };
  async function submit() {
    const sb = supabase();
    if (!sb || busy) return;
    setError("");
    setNotice("");
    const mail = email.trim().toLowerCase();
    if (mode !== "reset" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail))
      return setError("Enter a valid email address.");
    if (mode === "signup" || mode === "reset") {
      const problem = passwordProblem(password);
      if (problem) return setError(problem);
      if (password !== confirm) return setError("The passwords do not match.");
    }
    if (mode === "signup") {
      if (!name.trim()) return setError("Enter your name.");
      if (!/^[6-9][0-9]{9}$/.test(phone))
        return setError("Enter a valid 10-digit Indian mobile number.");
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email: mail, password });
        if (error) throw error;
        setPassword("");
        await onSignedIn();
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({
          email: mail,
          password,
          options: {
            emailRedirectTo: authRedirect(),
            data: { name: name.trim(), businessName: businessName.trim(), phone },
          },
        });
        if (error) throw error;
        if (data.session) await onSignedIn();
        else {
          switchTo("login");
          setNotice(
            `We sent a confirmation link to ${mail}. Open it to activate your account, then sign in.`,
          );
        }
      } else if (mode === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(mail, {
          redirectTo: authRedirect(),
        });
        if (error) throw error;
        setNotice("If that email has an account, a password-reset link is on its way.");
      } else {
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setConfirm("");
        onPasswordReset?.();
      }
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  }
  const pw = {
    secureTextEntry: true,
    autoCapitalize: "none",
    autoCorrect: false,
    maxLength: 200,
  } as const;
  return (
    <View>
      {mode === "signup" && (
        <>
          <Input label="Your name" value={name} onChangeText={setName} maxLength={120} autoComplete="name" />
          <Input
            label="Shop / business name (optional)"
            value={businessName}
            onChangeText={setBusinessName}
            maxLength={240}
          />
          <Input
            label="Mobile number (for deliveries)"
            value={phone}
            onChangeText={setPhone}
            maxLength={10}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
        </>
      )}
      {mode !== "reset" && (
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          maxLength={254}
        />
      )}
      {mode !== "forgot" && (
        <Input
          label={mode === "login" ? "Password" : "New password (12+ chars, Aa1)"}
          value={password}
          onChangeText={setPassword}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          {...pw}
        />
      )}
      {(mode === "signup" || mode === "reset") && (
        <Input
          label="Confirm password"
          value={confirm}
          onChangeText={setConfirm}
          autoComplete="new-password"
          {...pw}
        />
      )}
      {!!error && (
        <T style={{ color: "#b84c54", marginBottom: 12 }} accessibilityRole="alert">
          {error}
        </T>
      )}
      {!!notice && <T style={{ color: C.green, marginBottom: 12 }}>{notice}</T>}
      <Button
        title={
          busy
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : mode === "forgot"
                  ? "Send reset link"
                  : "Save new password"
        }
        disabled={busy}
        onPress={() => void submit()}
      />
      {mode !== "reset" && (
        <View style={{ alignItems: "center", marginTop: 14, gap: 4 }}>
          {mode === "login" ? (
            <>
              <Link text="New here? Create an account" onPress={() => switchTo("signup")} />
              <Link text="Forgot password?" onPress={() => switchTo("forgot")} />
            </>
          ) : (
            <Link text="Already have an account? Sign in" onPress={() => switchTo("login")} />
          )}
        </View>
      )}
      <T style={{ color: C.muted, fontSize: 11, textAlign: "center", marginTop: 14, lineHeight: 17 }}>
        Secured by Supabase Auth · email verification · encrypted session storage
      </T>
    </View>
  );
}

function Link({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ padding: 8 }} accessibilityRole="button">
      <T style={{ color: C.blue, fontSize: 13 }}>{text}</T>
    </Pressable>
  );
}

/** Profile → Change password. Re-verifies the current password first. */
export function SupabaseChangePassword({ email, onDone }: { email: string; onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pw = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false, maxLength: 200 } as const;
  return (
    <View style={{ padding: 18 }}>
      <Input label="Current password" value={current} onChangeText={setCurrent} autoComplete="current-password" {...pw} />
      <Input label="New password (12+ chars, Aa1)" value={password} onChangeText={setPassword} autoComplete="new-password" {...pw} />
      <Input label="Confirm new password" value={confirm} onChangeText={setConfirm} autoComplete="new-password" {...pw} />
      {!!error && <T style={{ color: "#b84c54", marginBottom: 12 }}>{error}</T>}
      <Button
        title={busy ? "Saving…" : "Change password"}
        disabled={busy}
        onPress={async () => {
          const sb = supabase();
          if (!sb) return;
          setError("");
          const problem = passwordProblem(password);
          if (problem) return setError(problem);
          if (password !== confirm) return setError("The new passwords do not match.");
          setBusy(true);
          try {
            const check = await sb.auth.signInWithPassword({ email, password: current });
            if (check.error) throw Error("Your current password is incorrect.");
            const { error } = await sb.auth.updateUser({ password });
            if (error) throw error;
            await sb.auth.signOut({ scope: "others" });
            onDone();
          } catch (e) {
            setError(friendlyAuthError(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </View>
  );
}
