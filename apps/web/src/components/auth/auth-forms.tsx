"use client";
import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/actions/auth";
import { initialActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormNotice, Input } from "@/components/ui/field";

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-7 text-center">
      <h1 className="text-headline font-semibold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm text-text-muted">{subtitle}</p>
    </div>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, initialActionState);
  return (
    <>
      <Heading title="Welcome back" subtitle="Sign in to your LIFEOS." />
      <form action={action} className="lo-card space-y-4 p-6" noValidate>
        <input type="hidden" name="next" value={next ?? ""} />
        <FormError message={state.error} />
        <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-[13px] text-text-muted hover:text-text">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={pending}>
          Sign in
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-text-muted">
        New to LIFEOS?{" "}
        <Link href="/signup" className="font-medium text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initialActionState);
  return (
    <>
      <Heading title="Create your LIFEOS" subtitle="Private by default. Your data is only ever yours." />
      <form action={action} className="lo-card space-y-4 p-6" noValidate>
        <FormError message={state.error} />
        <FormNotice message={state.message} />
        <Field label="What should we call you?" htmlFor="displayName" error={state.fieldErrors?.displayName}>
          <Input id="displayName" name="displayName" autoComplete="given-name" required autoFocus />
        </Field>
        <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password" htmlFor="password" error={state.fieldErrors?.password} hint="At least 8 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={pending}>
          Create account
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialActionState);
  return (
    <>
      <Heading title="Reset your password" subtitle="We'll email you a secure link." />
      <form action={action} className="lo-card space-y-4 p-6" noValidate>
        <FormNotice message={state.message} />
        <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={pending}>
          Send reset link
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-text-muted">
        <Link href="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialActionState);
  return (
    <>
      <Heading title="Choose a new password" subtitle="You'll stay signed in on this device." />
      <form action={action} className="lo-card space-y-4 p-6" noValidate>
        <FormError message={state.error} />
        <Field label="New password" htmlFor="password" error={state.fieldErrors?.password} hint="At least 8 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" error={state.fieldErrors?.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={pending}>
          Update password
        </Button>
      </form>
    </>
  );
}
