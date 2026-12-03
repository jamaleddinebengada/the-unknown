# WhoIsFree — authentication setup (external settings)

App side is done in code. These settings live outside the code and need the project owner:

1. **Database (blocking).** WhoIsFree tables are not on any Supabase project yet.
   - Option A (recommended, separate DB): create a Supabase project "whoisfree" (eu-west-3), then send its URL +
     publishable key; apply `supabase/migrations/*.sql` in order.
   - Option B: apply the same files to the shared project (tables are prefixed `wif_`).
2. **Redirect URLs (blocking for "return to the app").** Authentication → URL Configuration → Redirect URLs → add
   `whoisfree://**`. On a separate WhoIsFree project also set Site URL = `whoisfree://auth/callback`.
   Do NOT change the Site URL of the shared THE UNKNOWN project.
3. **Email templates.** Authentication → Emails → Templates: paste `supabase/templates/confirmation.html`,
   `recovery.html`, `email_change.html` (subjects in `supabase/config.toml`).
4. **Custom SMTP (needed for real users).** The built-in Supabase mailer sends only a few emails per hour.
   Resend: create an API key + verify a sending domain → Authentication → SMTP: host `smtp.resend.com`, port 465,
   user `resend`, password = API key, sender `no-reply@<your-domain>`. Brevo: `smtp-relay.brevo.com`, port 587,
   SMTP login + key. Never commit these values.
5. **Google sign-in (optional).** Google Cloud → OAuth client (Web) → redirect
   `https://<project>.supabase.co/auth/v1/callback` → Supabase → Auth → Providers → Google (client id + secret).
   The app shows the Google button automatically once it is enabled.
