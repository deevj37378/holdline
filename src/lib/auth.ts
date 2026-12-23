import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous } from "better-auth/plugins/anonymous";
import { nextCookies } from "better-auth/next-js";
import { passkey } from "@better-auth/passkey";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { transferGuestData } from "@/lib/guest";

const baseURL = process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.authRateLimit,
      passkey: schema.passkey,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
  },
  session: {
    // A year, renewed each day it's used: people who joined by link and rarely open HoldLine mustn't lose their people.
    expiresIn: 60 * 60 * 24 * 365,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 60, max: process.env.NODE_ENV === "production" ? 5 : 100 },
      // Higher outside production so local test runs from one IP don't trip it.
      "/sign-in/anonymous": { window: 60, max: process.env.NODE_ENV === "production" ? 10 : 200 },
    },
  },
  trustedOrigins: [baseURL, ...(process.env.VERCEL_BRANCH_URL ? [`https://${process.env.VERCEL_BRANCH_URL}`] : [])],
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { sameSite: "lax", httpOnly: true },
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },
  plugins: [
    anonymous({
      emailDomainName: "guest.holdline.invalid",
      // Deleting a guest would orphan their cases; cases are deleted explicitly or by the 90-day job.
      disableDeleteAnonymousUser: true,
      generateName: () => "Guest",
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await transferGuestData(anonymousUser.user.id, newUser.user.id);
      },
    }),
    // A passkey is the easy way back in: no password to remember, synced by the phone's own account.
    passkey({ rpName: "HoldLine", rpID: new URL(baseURL).hostname }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

/** Server-side session lookup. Returns null when signed out. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Throws a 401-style error object when there is no session. */
export async function requireUser() {
  const s = await getSession();
  if (!s) throw new AuthError("Sign in or continue as a guest first.");
  return s.user;
}

export class AuthError extends Error {
  status = 401 as const;
}
