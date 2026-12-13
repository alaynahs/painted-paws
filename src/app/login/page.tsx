import Link from "next/link";
import { login, checkPasswordStatus } from "@/app/auth/actions";
import GoogleSignInButton from "@/components/google-signin-button";
import FirstTimePasswordPrompt from "@/components/first-time-password-prompt";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; next?: string }>;
}) {
  const { error, message, next } = await searchParams;
  // Where to continue after logging in (e.g. a booking started as a guest).
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  return (
    <div className="mx-auto max-w-md px-6 py-20">
      <p className="text-center text-sm font-medium tracking-wide text-accent-dark uppercase">
        Welcome back
      </p>
      <h1 className="mt-3 text-center font-serif text-3xl text-foreground">
        Log In
      </h1>

      {message && (
        <p className="mt-6 rounded-xl border border-accent/40 bg-accent-tint px-4 py-3 text-sm text-foreground">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-6 rounded-xl border border-border bg-accent-tint px-4 py-3 text-sm text-foreground">
          {error}
        </p>
      )}

      <div className="mt-8">
        <GoogleSignInButton next={safeNext} />
      </div>

      <div className="mt-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-border" />
        or log in with email or phone
        <span className="h-px flex-1 bg-border" />
      </div>

      <form action={login} className="mt-6 space-y-4">
        {safeNext && <input type="hidden" name="next" value={safeNext} />}
        <div>
          <label className="text-sm font-medium text-foreground" htmlFor="email">
            Email or phone number
          </label>
          <input
            id="email"
            name="email"
            type="text"
            autoComplete="username"
            required
            className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-foreground" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark"
          />
        </div>
        <button
          type="submit"
          className="w-full rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark"
        >
          Log In
        </button>
      </form>

      <p className="mt-4 text-center text-sm">
        <Link href="/forgot-password" className="text-accent-dark hover:underline">
          Forgot your password?
        </Link>
      </p>

      <p className="mt-4 text-center text-xs text-muted">
        Booked with us by phone or text? Use the same phone number or email
        you gave us, then create a password below.
      </p>
      <div className="mt-2 flex justify-center text-center">
        <FirstTimePasswordPrompt action={checkPasswordStatus} />
      </div>

      <p className="mt-4 text-center text-sm text-muted">
        New here?{" "}
        <Link href="/signup" className="text-accent-dark hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
