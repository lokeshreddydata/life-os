import { Link } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { fieldErrors, signInSchema } from "@lifeos/validation";
import { Banner, Button, Field, H1, Input, Logo, Muted, Screen } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setError(null);
    setLoading(true);
    const { error: e } = await supabase.auth.signInWithPassword(parsed.data);
    setLoading(false);
    if (e) setError(e.code === "email_not_confirmed" ? "Please confirm your email first." : "Email or password is incorrect.");
    // On success the auth listener updates the session and the auth layout redirects.
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="gap-6 pt-6">
        <Logo />
        <View className="gap-1">
          <H1>Welcome back</H1>
          <Muted>Sign in to your LIFEOS.</Muted>
        </View>
        <Banner message={error} />
        <Field label="Email" error={errors.email}>
          <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        </Field>
        <Field label="Password" error={errors.password}>
          <Input value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={submit} />
        </Field>
        <Button title="Sign in" onPress={submit} loading={loading} />
        <View className="flex-row justify-between">
          <Link href="/forgot-password">
            <Text className="text-[14px] text-text-muted">Forgot password?</Text>
          </Link>
          <Link href="/sign-up">
            <Text className="text-[14px] font-semibold text-accent">Create account</Text>
          </Link>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
