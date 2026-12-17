import React, { useState } from "react";
import { View } from "react-native";
import { api } from "./api";
import { T, Input, Button, C } from "./ui";

export function InviteLogin({
  onSession,
}: {
  onSession: (token: string) => Promise<void>;
}) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [redeem, setRedeem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api(
        redeem ? "/auth/redeem-invite" : "/auth/password-login",
        "POST",
        {
          phone,
          password,
          ...(redeem ? { code: code.trim() } : {}),
        },
      );
      setPassword("");
      setConfirmPassword("");
      setCode("");
      await onSession(result.token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <T>
        {redeem
          ? "Use a private invite or recovery code from the shop owner, then choose your own password."
          : "Invited customers can sign in with their mobile number and password."}
      </T>
      <Input
        label="Mobile number"
        value={phone}
        onChangeText={setPhone}
        maxLength={10}
        keyboardType="phone-pad"
      />
      {redeem && (
        <Input
          label="Private invite / recovery code"
          value={code}
          onChangeText={setCode}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={64}
        />
      )}
      <Input
        label={redeem ? "New password (at least 16 characters)" : "Password"}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
        autoComplete={redeem ? "new-password" : "current-password"}
      />
      {redeem && (
        <Input
          label="Confirm new password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
        />
      )}
      {!!error && (
        <T accessibilityRole="alert" style={{ color: "#a02020" }}>
          {error}
        </T>
      )}
      <Button
        title={
          busy
            ? "Please wait…"
            : redeem
              ? "Set password and sign in"
              : "Sign in"
        }
        disabled={
          busy ||
          !/^[6-9][0-9]{9}$/.test(phone) ||
          !password ||
          (redeem &&
            (password.length < 16 ||
              password !== confirmPassword ||
              !/^[a-f0-9]{64}$/.test(code.trim())))
        }
        onPress={() => void submit()}
      />
      <Button
        outline
        title={
          redeem
            ? "I already have a password"
            : "Use an invite / recover password"
        }
        disabled={busy}
        onPress={() => {
          setRedeem(!redeem);
          setPassword("");
          setConfirmPassword("");
          setCode("");
          setError("");
        }}
      />
      <T style={{ color: C.muted, fontSize: 12 }}>
        Forgot your password? Contact the shop owner privately. They must verify
        your identity before issuing a one-time recovery code. No SMS is sent.
      </T>
    </View>
  );
}

export function ChangeCustomerPassword({
  onSession,
}: {
  onSession: (token: string) => Promise<void>;
}) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <View style={{ padding: 20, gap: 12 }}>
      <T>Changing your password signs out your other sessions.</T>
      <Input
        label="Current password"
        value={currentPassword}
        onChangeText={setCurrent}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
      />
      <Input
        label="New password (at least 16 characters)"
        value={newPassword}
        onChangeText={setNew}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
      />
      <Input
        label="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
      />
      {!!message && <T accessibilityRole="alert">{message}</T>}
      <Button
        title="Change password"
        disabled={
          busy ||
          !currentPassword ||
          newPassword.length < 16 ||
          newPassword !== confirm
        }
        onPress={() => {
          if (busy) return;
          setBusy(true);
          setMessage("");
          void (async () => {
            try {
              const result = await api("/auth/change-password", "POST", {
                currentPassword,
                newPassword,
              });
              await onSession(result.token);
              setCurrent("");
              setNew("");
              setConfirm("");
              setMessage("Password changed. Other sessions are signed out.");
            } catch (e) {
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          })();
        }}
      />
    </View>
  );
}
