import { Link } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { fieldErrors, signUpSchema } from "@lifeos/validation";
import { Banner, Button, Field, H1, Input, Logo, Muted, Screen } from "@/components/ui";
import { siteUrl, supabase } from "@/lib/supabase";

export default function SignUp() {
  const [displayName, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = signUpSchema.safeParse({ displayName, email, password });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setError(null);
    setLoading(true);
    const { data, error: e } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { data: { display_name: parsed.data.displayName }, emailRedirectTo: `${siteUrl}/auth/callback?next=/onboarding` },
    });
    setLoading(false);
    if (e) return setError(e.code === "user_already_exists" ? "An account with this email already exists." : e.message);
    if (!data.session) setNotice("Check your email to confirm your account, then sign in.");
  }

  return (
    <Screen>
      <View className="gap-6 pt-6">
        <Logo />
        <View className="gap-1">
          <H1>Create your LIFEOS</H1>
          <Muted>Private by default. Your data is only ever yours.</Muted>
        </View>
        <Banner message={error} />
        <Banner message={notice} tone="success" />
        <Field label="What should we call you?" error={errors.displayName}>
          <Input value={displayName} onChangeText={setName} autoComplete="name" />
        </Field>
        <Field label="Email" error={errors.email}>
          <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        </Field>
        <Field label="Password" error={errors.password} hint="At least 8 characters.">
          <Input value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
        </Field>
        <Button title="Create account" onPress={submit} loading={loading} />
        <Link href="/sign-in" className="self-center">
          <Text className="text-[14px] text-text-muted">
            Already have an account? <Text className="font-semibold text-accent">Sign in</Text>
          </Text>
        </Link>
      </View>
    </Screen>
  );
}
