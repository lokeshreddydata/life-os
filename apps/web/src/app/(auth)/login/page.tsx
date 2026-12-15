import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  return (
    <>
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-center text-[13px] text-danger">
          That link is invalid or has expired. Please try again.
        </p>
      ) : null}
      <SignInForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
