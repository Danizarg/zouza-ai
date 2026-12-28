# Why Zouza's emails land in spam

Checked 2026-12-28: public DNS (two resolvers) and the code. Not checked, because it needs access: real message headers, the mailbox panel, bounce logs.

## What is right already
Everything is sent through one Namecheap Private Email mailbox, `info@zouza.ai`.

| Record | Found | |
|---|---|---|
| SPF | `v=spf1 include:spf.privateemail.com ~all`, one record, 4 of 10 lookups | OK |
| DKIM | `privateemail._domainkey`, 2048-bit | Published. Whether mail is actually signed is not visible from DNS |
| DMARC | `v=DMARC1; p=none; rua=mailto:info@zouza.ai` | OK while warming up |
| MX | mx1/mx2.privateemail.com | OK |

**No DNS change is needed now.**

## Likely causes, most likely first
1. Sign-up and password emails were Supabase's stock templates: short English text with a link to a random `supabase.co` address under a zouza.ai sender. That looks like phishing. **Fixed in code**, needs step 1.
2. A new domain sending automatic mail from a personal mailbox product, with no sending history.
3. Alert emails had no unsubscribe header, no HTML part and no way to switch them off. **Fixed in code**, needs step 2.
4. The alert sender could fall back to the mailbox login instead of `info@zouza.ai`. **Fixed in code.**

## What to do
1. Apply migration 0018 and deploy the website first: the new links open `/auth/confirm`. Then, in Supabase under Authentication, Emails, replace "Confirm sign up" and "Reset password" with what this prints, and set the Site URL to `https://www.zouza.ai`:
   `node scripts/supabase/auth-emails.mjs`
2. Redeploy the alert function: `supabase functions deploy notify --no-verify-jwt`
3. In Namecheap, Private Email: check that DKIM signing is on, and that the plan is paid (trial plans are capped per hour).
4. Test: sign up with a fresh Gmail and a fresh Outlook address. In Gmail, "Show original" must say PASS for SPF, DKIM and DMARC. `dkim=none` means signing is off.
5. Add zouza.ai to Google Postmaster Tools (it gives you one TXT record) to see its reputation.
6. If mail still lands in spam after that: move automatic mail to a sending service (Resend, Postmark or Amazon SES) on `send.zouza.ai`. The service gives you the DNS records. People's mail stays where it is.
7. After a few clean weeks of DMARC reports: `v=DMARC1; p=quarantine; rua=mailto:info@zouza.ai`.
