import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins";
import {
    createAuthMiddleware,
    createEmailVerificationToken,
    getOAuthState,
    getSessionFromCtx,
} from "better-auth/api";
import { kyselyAdapter } from "@better-auth/kysely-adapter";
import { Kysely, sql } from "kysely";
import { D1Dialect } from "kysely-d1";
import { Resend } from "resend";
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET } from "$env/static/private";
import { PUBLIC_APP_URL } from "$env/static/public";
import { env } from "$env/dynamic/private";
import { getPostHogClient } from "$lib/server/posthog";
import { syncContactFromProfile, needsContactBackstop } from "$lib/server/resendContacts";
import { setUseCase } from "$lib/server/useCase";
import {
    deviceIdFromCookies,
    limitExtraDeviceAccount,
    recordDevice,
} from "$lib/server/deviceAccounts";
import { isUseCase } from "$lib/useCases";
import { startOnboarding } from "$lib/server/emails/onboarding";
import { claimPendingDayPass, DAY_PASS_MAX_OPS, DAY_PASS_OPS, DAY_PASS_PLUS_OPS } from "$lib/server/dayPassGrant";
import { dayPassActivation } from "$lib/server/dayPassActivation";
import { setMarketingPreference } from "$lib/server/unsubscribe";
import { purgeSessions } from "$lib/server/sessionCache";
import { dev } from "$app/environment";

// Which flow created the account, derived from the Better Auth endpoint that ran.
// Mirrors better-auth's own last-login-method resolver, so the path shapes below
// track what the library actually routes.
// ctx.path is the route pattern ("/callback/:id"), not the URL, so the OAuth
// provider comes from the route params rather than the path's last segment.
function signupMethod(
    path: string | undefined,
    params: Record<string, string | undefined> | undefined
): string {
    if (!path) return "unknown";
    if (path.startsWith("/callback/") || path.startsWith("/oauth2/callback/"))
        return params?.id ?? params?.providerId ?? "oauth";
    if (path === "/sign-up/email" || path === "/sign-in/email") return "email";
    if (path.startsWith("/magic-link/verify")) return "magic-link";
    if (path === "/day-pass/activate") return "day-pass";
    return "unknown";
}

export function microsoftLoginEnabled(): boolean {
    return !!(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET);
}

export function createAuth(db: D1Database, resendKey: string | undefined, sessionKv?: KVNamespace) {
    if (!resendKey) console.warn("[auth] RESEND_API_KEY is not set — emails will not be sent");
    const resend = resendKey ? new Resend(resendKey) : null;

    // 24 hours rather than Better Auth's default of 1. Signups often check their
    // inbox later, or find the email in spam the next day, and an expired link
    // could only be replaced by signing in again.
    const VERIFY_EXPIRES_IN = 60 * 60 * 24;

    // One body for both senders below (Better Auth's own, and the repeat-signup
    // hook), so an existing unverified user gets the same email a new one does.
    // A real button, the URL in plain text for clients that strip or block
    // links, and a text part. The old body was one HTML-only "click here" line,
    // which spam filters score badly, and email signups are the only accounts
    // that depend on this message arriving.
    async function sendVerifyEmail(to: string, url: string) {
        if (!resend) return;
        try {
            await resend.emails.send({
                from: "Mochify <hello@mochify.app>",
                to,
                subject: "Verify your email",
                html: `
                    <p style="font-family:sans-serif;color:#4A2C2C">Thanks for signing up to Mochify. Confirm your email address to finish setting up your account.</p>
                    <p><a href="${url}" style="display:inline-block;padding:12px 28px;background:#F06292;color:white;border-radius:10px;text-decoration:none;font-family:sans-serif;font-weight:bold">Verify email</a></p>
                    <p style="font-family:sans-serif;font-size:12px;color:#875F42">Or paste this link into your browser:<br><span style="word-break:break-all">${url}</span></p>
                    <p style="font-family:sans-serif;font-size:12px;color:#875F42">This link expires in 24 hours. If you didn't create a Mochify account, you can ignore this email.</p>
                `,
                text: `Thanks for signing up to Mochify. Confirm your email address to finish setting up your account:\n\n${url}\n\nThis link expires in 24 hours. If you didn't create a Mochify account, you can ignore this email.`,
            });
        } catch (e) {
            console.error("[auth] sendVerificationEmail failed:", e);
        }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) });

    // hooks.server.ts caches each session under `sc:<token>` in KV for five
    // minutes, so deleting session rows in D1 is not enough on its own: a
    // revoked session would keep loading pages until its entry lapsed. Called
    // BEFORE the rows go, since the tokens are only knowable while they exist.
    async function purgeSessionCache(userId: string) {
        if (!sessionKv) return;
        try {
            const rows = await kysely
                .selectFrom("session")
                .select("token")
                .where("userId", "=", userId)
                .execute();
            await purgeSessions(sessionKv, rows.map((r) => r.token as string));
        } catch (e) {
            console.error("[auth] session cache purge failed:", e);
        }
    }

    return betterAuth({
        baseURL: PUBLIC_APP_URL,
        secret: BETTER_AUTH_SECRET,
        advanced: {
            ipAddress: {
                ipAddressHeaders: ['CF-Connecting-IP', 'X-Forwarded-For'],
            },
        },
        // Better Auth switches this on by itself only when NODE_ENV is
        // "production", which the Workers runtime never sets, so it has to be
        // said. Counts are per isolate; authRateLimit.ts holds the shared ones.
        rateLimit: { enabled: !dev },
        // The only sender is sendDayPassLink, on the server, which this does not
        // affect. Left open, anyone could mail a "Day Pass is ready" link to any
        // address.
        disabledPaths: ["/sign-in/magic-link"],
        database: kyselyAdapter(kysely, { type: "sqlite" }),
        databaseHooks: {
            user: {
                create: {
                    // The ONLY reliable place to count a signup. Every flow that
                    // creates an account funnels through here — email/password,
                    // Google OAuth, and Day Pass magic links — whereas the client
                    // can only fire on the email form: OAuth and magic link both
                    // redirect off-page, so there is no moment on the register page
                    // at which they could capture. Firing server-side also survives
                    // ad blockers and users who close the tab mid-redirect.
                    //
                    // distinctId is the email to match the identify() calls in
                    // +layout.svelte and the auth pages, so the signup lands on the
                    // same person as the rest of that user's client-side funnel.
                    after: async (user, ctx) => {
                        // One free allowance per browser (see deviceAccounts.ts).
                        // First, so the Day Pass claim further down can still
                        // replace the zeroed allowance with the one they bought.
                        let extraDeviceAccount = false;
                        const deviceId = deviceIdFromCookies(
                            ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie")
                        );
                        if (deviceId) {
                            try {
                                extraDeviceAccount = await limitExtraDeviceAccount(db, deviceId, user.id);
                            } catch (e) {
                                // A missing table or a D1 blip must never cost a signup.
                                console.error("[auth] device allowance check failed:", e);
                            }
                        }

                        try {
                            const posthog = getPostHogClient();
                            posthog.capture({
                                distinctId: user.email,
                                event: "user_signed_up",
                                properties: {
                                    method: signupMethod(ctx?.path, ctx?.params),
                                    extra_device_account: extraDeviceAccount,
                                    // $set, not a plain property: the answer is a
                                    // fact about the person, so cohorts can filter
                                    // on it long after this event. Left off entirely
                                    // when skipped, so "unanswered" stays visible
                                    // rather than becoming an empty-string cohort.
                                    $set: {
                                        email: user.email,
                                        name: user.name,
                                        ...(isUseCase(ctx?.body?.useCase)
                                            ? { use_case: ctx.body.useCase }
                                            : {}),
                                    },
                                },
                            });
                            await posthog.flush();
                        } catch (e) {
                            // Analytics must never block account creation.
                            console.error("[auth] signup capture failed:", e);
                        }

                        // The refusal checkbox on the register form. UK PECR
                        // reg 22 soft opt-in wants the chance to refuse offered
                        // at the point the address is collected, not only after
                        // the fact, so the choice rides along on the signup
                        // request and is recorded in the same round trip.
                        //
                        // Read off ctx.body rather than declared as a Better Auth
                        // additionalField: sign-up destructures `...rest` off the
                        // body, so undeclared keys survive the trip, and the flag
                        // then lives only in profile, which is the one place every
                        // send already gates on. A second copy on `user` would be
                        // a column that nothing reads and that can drift.
                        //
                        // Only written when they refused. Writing a 0 would create
                        // a profile row for every signup, and the rest of the code
                        // treats a missing row as an ordinary free user on purpose.
                        // A Google signup carries the same refusal through the
                        // OAuth state instead (signIn.social's additionalData,
                        // from the register page or the inline button on the
                        // upload limit cards), since the callback has no body.
                        let oauthOptOut = false;
                        try {
                            oauthOptOut = (await getOAuthState())?.marketingOptOut === true;
                        } catch {
                            // No OAuth state outside a callback; nothing to read.
                        }
                        if (ctx?.body?.marketingOptOut === true || oauthOptOut) {
                            try {
                                await setMarketingPreference(db, user.id, true);
                            } catch (e) {
                                // Never fail a signup over a preference write. The
                                // dashboard toggle and the in-email unsubscribe are
                                // both still there if this one drops.
                                console.error("[auth] signup marketing opt-out failed:", e);
                            }
                        }

                        // "What will you mainly use Mochify for?", the optional
                        // select on the register form. Rides along on the signup
                        // body for the same reason marketingOptOut does, and lands
                        // on `profile` rather than `user` for the same reason too.
                        //
                        // Only written when they actually chose something. Skipping
                        // is the default and must not create a profile row, which
                        // the rest of the code reads as "ordinary free user".
                        //
                        // setUseCase validates the slug: the column carries no CHECK
                        // constraint, so this is where a junk value is refused.
                        if (ctx?.body?.useCase) {
                            try {
                                await setUseCase(db, user.id, ctx.body.useCase);
                            } catch (e) {
                                // Research data, never worth failing a signup over.
                                console.error("[auth] signup use case failed:", e);
                            }
                        }

                        // Marketing list. Gated on emailVerified because the
                        // email/password flow creates this row BEFORE the address
                        // is proven, and pushing typo'd or disposable addresses
                        // onto a list we later broadcast to buys bounces on the
                        // same domain the magic links go out on. Google OAuth and
                        // magic-link users arrive here already verified; the
                        // password flow is picked up by afterEmailVerification.
                        if (user.emailVerified) {
                            await syncContactFromProfile(db, resendKey, user.id);
                            // Strictly after the sync: the onboarding event
                            // addresses the contact by email, so the contact has
                            // to exist in Resend before it fires.
                            //
                            // Only the already-verified flows reach this. The
                            // email/password flow starts its sequence from
                            // afterEmailVerification instead, for the same reason
                            // the sync is gated here — an unverified address may
                            // be a typo or disposable, and this domain also sends
                            // the magic links.
                            await startOnboarding(db, resendKey, {
                                userId: user.id,
                                email: user.email,
                            });
                            // A first-time Day Pass buyer's account is created
                            // right here, by the activation link; the webhook
                            // parked their order because no user existed yet.
                            // After the contact sync, so the grant's mirrorPlan
                            // finds the contact to set its tier on.
                            await claimPendingDayPass(db, resendKey, {
                                id: user.id,
                                email: user.email,
                            });
                        }
                    },
                },
            },
            session: {
                create: {
                    // Any successful sign-in (password, magic link, Google)
                    // cancels a pending account deletion — the account keeps
                    // its userId, so usage counters carry over untouched.
                    after: async (session, ctx) => {
                        // Link the account to this browser, so accounts made
                        // before the device check shipped still count as the
                        // browser's first. One idempotent write.
                        const deviceId = deviceIdFromCookies(
                            ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie")
                        );
                        if (deviceId) {
                            try {
                                await recordDevice(db, deviceId, session.userId);
                            } catch (e) {
                                console.error("[auth] device record failed:", e);
                            }
                        }
                        // Magic links are only ever sent for the Day Pass (see the
                        // plugin's sendMagicLink below), so a magic-link sign-in is
                        // a clicked activation link. distinctId is the email, like
                        // day_pass_pending and day_pass_email_sent.
                        if (ctx?.path?.startsWith("/magic-link/verify")) {
                            try {
                                const row = await kysely
                                    .selectFrom("user")
                                    .select("email")
                                    .where("id", "=", session.userId)
                                    .executeTakeFirst();
                                if (row?.email) {
                                    const posthog = getPostHogClient();
                                    posthog.capture({
                                        distinctId: row.email,
                                        event: "day_pass_link_clicked",
                                    });
                                    await posthog.flush();
                                }
                            } catch (e) {
                                console.error("[auth] link-click capture failed:", e);
                            }
                        }
                        // Everything below used to be four sequential D1 round
                        // trips on every sign-in (clear deleted_at, backstop
                        // check, user read, pending Day Pass read), awaited
                        // inside the OAuth callback while a new signup looks at
                        // a blank tab. One read answers all four; writes and
                        // Resend calls only happen for the rare user who needs
                        // them.
                        //
                        // pending_day_pass is keyed by JS toLowerCase(); SQLite
                        // lower() is ASCII-only, so a non-ASCII address can miss
                        // here. The user-create hook and afterEmailVerification
                        // still claim for those, so only a Google link onto a
                        // non-ASCII Day Pass account is left uncovered.
                        let state: {
                            email: string;
                            email_verified: number | null;
                            deleted_at: number | null;
                            synced_at: number | null;
                            pending: number;
                        } | null = null;
                        try {
                            state = await db
                                .prepare(
                                    `SELECT u.email AS email,
                                            u.emailVerified AS email_verified,
                                            u.deleted_at AS deleted_at,
                                            p.contact_synced_at AS synced_at,
                                            EXISTS (SELECT 1 FROM pending_day_pass d
                                                    WHERE d.email = lower(u.email)) AS pending
                                     FROM user u LEFT JOIN profile p ON p.user_id = u.id
                                     WHERE u.id = ? LIMIT 1`
                                )
                                .bind(session.userId)
                                .first();
                        } catch (e) {
                            console.error("[auth] sign-in state read failed:", e);
                        }
                        if (!state) return;

                        // Cancel a pending account deletion. deleteAccount removed
                        // the Resend contact; restore it at whatever consent D1
                        // holds, which may well be opted out.
                        let synced = false;
                        if (state.deleted_at !== null) {
                            try {
                                await kysely
                                    .updateTable("user")
                                    .set({ deleted_at: null })
                                    .where("id", "=", session.userId)
                                    .execute();
                                await syncContactFromProfile(db, resendKey, session.userId);
                                synced = true;
                            } catch (e) {
                                console.error("[auth] clearing deleted_at failed:", e);
                            }
                        }

                        // Backstop for the Resend contact mirror.
                        //
                        // afterEmailVerification is the ONLY path that puts an
                        // email/password signup on the list, and every function
                        // in resendContacts swallows its errors so a Resend
                        // outage cannot fail a signup. That made the sync a
                        // single un-retried attempt: one blip and the contact
                        // was missing for good, silently. Signing in is the
                        // natural retry, because it is the one thing a user who
                        // slipped through will do again. In its own try/catch
                        // because a mirror must never be able to break a sign-in.
                        if (!synced && resendKey && state.email_verified && state.synced_at === null) {
                            try {
                                await syncContactFromProfile(db, resendKey, session.userId);
                            } catch (e) {
                                console.error("[auth] contact backstop failed:", e);
                            }
                        }

                        // A parked Day Pass for an address this sign-in has now
                        // proven. The create hook and afterEmailVerification cover
                        // the activation link and the password flow; this covers
                        // Google linked onto a Day Pass account, which Better Auth
                        // marks verified without running either.
                        // claimPendingDayPass swallows its own errors.
                        if (state.pending && state.email_verified) {
                            await claimPendingDayPass(db, resendKey, {
                                id: session.userId,
                                email: state.email,
                            });
                        }
                    },
                },
            },
            account: {
                create: {
                    // Google linked onto an account whose address nobody has
                    // proven (a Day Pass buyer's, or a password sign-up never
                    // verified). Linking is allowed for those (see
                    // accountLinking below), so close the known hole: anyone
                    // could have registered this address with a password and
                    // waited for the owner to sign in with Google. Drop that
                    // password and every session made before the owner proved
                    // the address. Runs before Better Auth marks the user
                    // verified, which is how the link is told apart.
                    after: async (account) => {
                        if (account.providerId === "credential") return;
                        try {
                            const row = await kysely
                                .selectFrom("user")
                                .select("emailVerified")
                                .where("id", "=", account.userId)
                                .executeTakeFirst();
                            if (!row || row.emailVerified) return;
                            await kysely
                                .deleteFrom("account")
                                .where("userId", "=", account.userId)
                                .where("providerId", "=", "credential")
                                .execute();
                            await kysely
                                .deleteFrom("session")
                                .where("userId", "=", account.userId)
                                .execute();
                        } catch (e) {
                            console.error("[auth] unverified link cleanup failed:", e);
                        }
                    },
                },
            },
        },
        account: {
            accountLinking: {
                // Better Auth refuses to link Google onto an account whose own
                // email is unverified, and every Day Pass buyer's account is
                // created unverified by the paying tab. Buyers then chose
                // "Sign in with Google" and got account_not_linked
                // (2026-11-19, twice, before buying a second pass). Google
                // must still report the address verified for a link to
                // happen; the account create hook above removes what an
                // unproven address could have planted.
                requireLocalEmailVerified: false,
            },
        },
        emailAndPassword: {
            enabled: true,
            requireEmailVerification: true,
            // A reset ends every session. Without it, someone who reset their
            // password because the account was compromised left the intruder
            // signed in (security report 2026-12-11). onPasswordReset runs just
            // before Better Auth deletes the rows (api/routes/password.mjs).
            revokeSessionsOnPasswordReset: true,
            onPasswordReset: async ({ user }) => {
                await purgeSessionCache(user.id);
            },
            // requireEmailVerification makes sign-up answer a repeat address
            // with the same "check your email" as a new one (so the form cannot
            // be used to test which addresses have accounts), and by default
            // send NOTHING. Someone who missed their first email and registered
            // again was told to check an inbox that would never get anything.
            // This answers by email instead, which keeps the enumeration
            // protection: only the address owner learns the account exists.
            onExistingUserSignUp: async ({ user }) => {
                if (!user.emailVerified) {
                    const token = await createEmailVerificationToken(
                        BETTER_AUTH_SECRET,
                        user.email,
                        undefined,
                        VERIFY_EXPIRES_IN
                    );
                    const callbackURL = encodeURIComponent("/auth/verified");
                    await sendVerifyEmail(
                        user.email,
                        `${PUBLIC_APP_URL}/api/auth/verify-email?token=${token}&callbackURL=${callbackURL}`
                    );
                    return;
                }
                if (!resend) return;
                try {
                    await resend.emails.send({
                        from: "Mochify <hello@mochify.app>",
                        to: user.email,
                        subject: "You already have a Mochify account",
                        html: `
                            <p style="font-family:sans-serif;color:#4A2C2C">Someone, hopefully you, tried to create a Mochify account with this address. You already have one, so nothing has changed.</p>
                            <p><a href="${PUBLIC_APP_URL}/auth/login" style="display:inline-block;padding:12px 28px;background:#F06292;color:white;border-radius:10px;text-decoration:none;font-family:sans-serif;font-weight:bold">Sign in</a></p>
                            <p style="font-family:sans-serif;font-size:12px;color:#875F42">If you signed up with Google, use "Continue with Google". Forgot your password? <a href="${PUBLIC_APP_URL}/auth/forgot-password" style="color:#F06292">Reset it here</a>.</p>
                        `,
                        text: `Someone, hopefully you, tried to create a Mochify account with this address. You already have one, so nothing has changed.\n\nSign in: ${PUBLIC_APP_URL}/auth/login\nIf you signed up with Google, use "Continue with Google".\nForgot your password? ${PUBLIC_APP_URL}/auth/forgot-password`,
                    });
                } catch (e) {
                    console.error("[auth] existing-account email failed:", e);
                }
            },
            sendResetPassword: async ({ user, url }) => {
                if (!resend) return;
                try {
                    await resend.emails.send({
                        from: "Mochify <hello@mochify.app>",
                        to: user.email,
                        subject: "Reset your password",
                        html: `<p>Click <a href="${url}">here</a> to reset your password. This link expires in 1 hour.</p>`,
                    });
                } catch (e) {
                    console.error("[auth] sendResetPassword failed:", e);
                }
            },
        },
        emailVerification: {
            sendOnSignUp: true,
            // A user who missed the signup email and comes back later to sign
            // in was previously stuck: requireEmailVerification blocks the
            // sign-in with no way to get a fresh link, and the only other
            // control on that page is "Forgot password" — which changes the
            // password but never touches emailVerified or creates a session,
            // so it dead-ends too. This makes the blocked sign-in itself
            // resend a verification email (better-auth's built-in behavior
            // for this exact case; see sign-in.mjs's requireEmailVerification
            // branch), closing the loop without a separate resend endpoint.
            sendOnSignIn: true,
            autoSignInAfterVerification: true,
            expiresIn: VERIFY_EXPIRES_IN,
            // Counterpart to the create hook: for email/password signups this is
            // the first moment the address is known to deliver. Syncing from the
            // profile rather than forcing unsubscribed:false matters here, since
            // this also fires when an existing user verifies a changed address.
            afterEmailVerification: async (user) => {
                await syncContactFromProfile(db, resendKey, user.id);
                // The email/password half of the split above. OAuth and
                // magic-link users never land here — they arrive verified and
                // are started from the create hook — so between the two every
                // signup starts the sequence exactly once.
                await startOnboarding(db, resendKey, {
                    userId: user.id,
                    email: user.email,
                });
                // A Day Pass buyer who signs up with a password instead of
                // clicking the activation link. Only now, once the address is
                // proven, or anyone could claim a pass by typing its email.
                await claimPendingDayPass(db, resendKey, {
                    id: user.id,
                    email: user.email,
                });
            },
            sendVerificationEmail: async ({ user, url }) => {
                await sendVerifyEmail(user.email, url);
            },
        },
        socialProviders: {
            google: {
                clientId: GOOGLE_CLIENT_ID,
                clientSecret: GOOGLE_CLIENT_SECRET,
            },
            // Work and personal Microsoft accounts ("common" tenant). Runtime
            // secrets rather than build vars, so the provider (and its button,
            // see microsoftLoginEnabled) stays off until both are set. The photo
            // fetch is off: it stores the Graph avatar as a data URL on user.image.
            // emailVerified comes from the verified_primary_email /
            // verified_secondary_email optional claims on the Entra app; without
            // them every Microsoft signup counts as unverified (no auto-linking to
            // an existing account, no Resend contact).
            ...(microsoftLoginEnabled()
                ? {
                      microsoft: {
                          clientId: env.MICROSOFT_CLIENT_ID!,
                          clientSecret: env.MICROSOFT_CLIENT_SECRET!,
                          tenantId: "common",
                          prompt: "select_account" as const,
                          disableProfilePhoto: true,
                      },
                  }
                : {}),
        },
        hooks: {
            // There is no change-password UI, but Better Auth serves the route,
            // and it only signs out other devices when the caller asks to
            // (revokeOtherSessions). A password change always does here, for the
            // same reason a reset does.
            before: createAuthMiddleware(async (ctx) => {
                if (ctx.path !== "/change-password") return;
                const current = await getSessionFromCtx(ctx).catch(() => null);
                if (current) await purgeSessionCache(current.user.id);
                return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
            }),
        },
        plugins: [
            dayPassActivation(db, resendKey),
            magicLink({
                // An hour, not ten minutes: the only sender is the Day Pass purchase,
                // and a buyer who paid and opened their inbox a quarter of an hour
                // later found a dead link and no way back in.
                expiresIn: 3600,
                // Security, do not remove. With plain tokens, better-auth before
                // 1.7.7 accepts a Google sign-in `state` as a magic link, so anyone
                // could sign in as any email address (GHSA-965c-763c-88jm). Hashing
                // keeps the two apart; leave `verification.storeIdentifier` unset,
                // because hashing both brings the hole back.
                storeToken: "hashed",
                sendMagicLink: async ({ email, url }) => {
                    if (!resend) return;
                    // Which pass was bought. The link carries no order, but the
                    // webhook parks (new buyer) or grants (existing account) the
                    // pass before sending, so the count is already in D1. The
                    // email said "100 images" to Day Pass+ buyers too.
                    let ops = DAY_PASS_OPS;
                    try {
                        const parked = await kysely
                            .selectFrom("pending_day_pass")
                            .select("ops_limit")
                            .where("email", "=", email.toLowerCase())
                            .executeTakeFirst();
                        const granted = parked
                            ? undefined
                            : await kysely
                                  .selectFrom("profile")
                                  .innerJoin("user", "user.id", "profile.user_id")
                                  .select("profile.ops_limit")
                                  .where("profile.plan", "=", "day")
                                  .where(sql`lower(user.email)`, "=", email.toLowerCase())
                                  .executeTakeFirst();
                        const bought = (parked ?? granted)?.ops_limit;
                        if (bought === DAY_PASS_PLUS_OPS || bought === DAY_PASS_MAX_OPS) ops = bought;
                    } catch (e) {
                        console.error("[auth] magic link pass lookup failed:", e);
                    }
                    const passName =
                        ops === DAY_PASS_MAX_OPS ? "Day Pass Max" : ops === DAY_PASS_PLUS_OPS ? "Day Pass+" : "Day Pass";
                    try {
                        await resend.emails.send({
                            from: "Mochify <hello@mochify.app>",
                            to: email,
                            subject: `Your Mochify ${passName} is ready`,
                            // A plain-text part alongside the HTML: HTML-only mail scores
                            // worse with spam filters, and a buyer who never finds this
                            // email has paid for nothing.
                            text: [
                                `Your ${passName} is ready: ${ops} images over 24 hours, 25 at a time, files up to 75MB.`,
                                "",
                                "If it's already working in the tab where you paid, you're all set and don't need this email.",
                                "",
                                "If it isn't, or you want it on another device, open this link to sign in and start. Signing in with Google on the same address works too.",
                                url,
                                "",
                                "Were you converting files when you bought it? They're still waiting in that tab. Switch back to it after opening the link and they'll start converting.",
                                "",
                                'This link expires in 1 hour. If it has expired, use "Resend the link" on the page where you paid, or reply to this email. If you didn\'t buy a Day Pass, you can ignore this email.',
                            ].join("\n"),
                            // "Sign in and start", not "switch it on": an existing account
                            // holder's pass is granted by the webhook before this arrives,
                            // so for them the link only signs in. A new buyer's pass starts
                            // on the click. This wording is true for both.
                            //
                            // Led by "already working in the tab": the paying tab
                            // activates almost every pass (Oct-Nov 2026: 1 link click
                            // from 14 emailed buyers), so the email is the receipt and
                            // the way back in, not the step everyone must take.
                            html: `
                                <p style="font-family:sans-serif;color:#4A2C2C">Your ${passName} is ready: ${ops} images over 24 hours, 25 at a time, files up to 75MB.</p>
                                <p style="font-family:sans-serif;color:#4A2C2C">If it's already working in the tab where you paid, you're all set and don't need this email.</p>
                                <p style="font-family:sans-serif;color:#4A2C2C">If it isn't, or you want it on another device, click below to sign in and start. Signing in with Google on the same address works too.</p>
                                <p><a href="${url}" style="display:inline-block;padding:12px 28px;background:#F06292;color:white;border-radius:10px;text-decoration:none;font-family:sans-serif;font-weight:bold">Start my ${passName} →</a></p>
                                <p style="font-family:sans-serif;color:#4A2C2C">Were you converting files when you bought it? They're still waiting in that tab. Switch back to it after clicking and they'll start converting.</p>
                                <p style="font-family:sans-serif;font-size:12px;color:#875F42">This link expires in 1 hour. If it has expired, use "Resend the link" on the page where you paid, or reply to this email. If you didn't buy a Day Pass, you can ignore this email.</p>
                            `,
                        });
                    } catch (e) {
                        console.error("[auth] sendMagicLink failed:", e);
                    }
                },
            }),
        ],
    });
}
