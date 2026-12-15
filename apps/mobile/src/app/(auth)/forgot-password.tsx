import { Link } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { forgotPasswordSchema } from "@lifeos/validation";
import { Banner, Button, Field, H1, Input, Muted, Screen } from "@/components/ui";
import { siteUrl, supabase } from "@/lib/supabase";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) return setError("Enter a valid email address.");
    setError(null);
    setLoading(true);
    // The emailed link opens the web app, where the new password is set.
    await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${siteUrl}/auth/callback?next=/reset-password` });
    setLoading(false);
    setNotice("If an account exists for that email, a reset link is on its way.");
  }

  return (
    <Screen>
      <View className="gap-6 pt-10">
        <View className="gap-1">
          <H1>Reset your password</H1>
          <Muted>We'll email you a secure link.</Muted>
        </View>
        <Banner message={error} />
        <Banner message={notice} tone="success" />
        <Field label="Email">
          <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        </Field>
        <Button title="Send reset link" onPress={submit} loading={loading} />
        <Link href="/sign-in" className="self-center">
          <Text className="text-[14px] font-semibold text-accent">Back to sign in</Text>
        </Link>
      </View>
    </Screen>
  );
}
