# Verification: identity, ownership, authorization

Built 2026-12-28 (migration `0019_verification.sql`). Three separate checks per listing. Passing one says nothing about another, and an identity check never confirms ownership.

| Check | Evidence | Who decides today | Badge |
|---|---|---|---|
| Identity | ID card or passport | A Zouza reviewer | Identity verified |
| Ownership | Recent land registry extract (Spain: nota simple) | A Zouza reviewer | Ownership verified |
| Authorization (agents only) | Engagement form (name, agency, scope, property) plus the signed copy | A Zouza reviewer | Authorised agent |

- **Owner:** `/dashboard/listings/<id>/verification`. Uploads documents, fills in the form, submits.
- **Reviewer:** `/dashboard/review`. Staff only; anyone else gets a 404. Opens documents through links that stop working after 60 seconds, then passes, asks for more, or refuses with a reason.
- **Rules in the database:** nobody writes a result directly; reviewers can't decide their own listing; evidence is locked during review; every step is logged in `verification_events`; changing the area, city, country or property type expires ownership and authorization.

## Making someone a reviewer
In the Supabase SQL editor (the id is under Authentication, Users):
```sql
insert into public.staff (user_id, role) values ('<user id>', 'reviewer');
```

## Providers, starting with Spain (researched 2026-12-28)
Prices are list prices on that day. "Not confirmed" means the vendor's own page didn't say.

| Need | Option | What it can establish | Integration | Price | Still manual |
|---|---|---|---|---|---|
| Identity | **Didit** | Document, liveness, face match | Hosted page, webhook, Expo SDK | $0.33 per full check, $10 free credit a month | Unclear results, name differences. Spanish DNI/NIE by name: not confirmed |
| Identity | **Veriff** | Same, with human review on Plus | Hosted page, Expo plugin | from $49/month + $0.80 | Same. DNI/NIE and EU storage: not confirmed |
| Identity | Stripe Identity | Document and selfie match | Existing Stripe account | €1.25 | Liveness isn't named on its page |
| Identity | Onfido/Entrust | Same | Its React Native SDK can't be used with Expo | Not public | |
| Ownership (Spain) | **eInforma API** | Fetches a nota simple as PDF and data, by address, registry data or owner | REST, contract needed | On request | Comparing the owner's name; co-owners, companies, inheritances. Owner as a separate field: not confirmed |
| Ownership (Spain) | registradores.org | Official nota simple | Web form, no public API found | about €9.02 + VAT | Everything |
| Document check (Spain) | registradores.org security code (CSV) | That a nota simple is genuine | Web form | Free | Typing the code, comparing |
| Address and size (Spain) | Catastro | Address and area. **Never the owner** | Free web service | Free | |
| Signature on the form | Signaturit, Yousign, Dropbox Sign | Who signed, when | API | Signaturit €2.50; Dropbox Sign API from $75/month | Whether the signer is the registered owner |

No provider was found that compares the ID-checked person with the registered owner. Zouza has to do that.

Elsewhere: UK has an official API (HM Land Registry Business Gateway, business account and certificate). Germany gives access only with a proven legitimate interest, which an agent has through the owner's mandate. France, Italy and Portugal: no open API found.

**Recommendation:** start with manual review. Add Didit for identity once volume justifies it, eInforma for ownership once you have a contract, and an advanced e-signature for the form.

## Needed from you
1. Decide who reviews, and add them to `staff`.
2. Decide how long documents are kept after a decision, and have the Privacy page updated: it doesn't mention ID documents yet. There is no automatic deletion.
3. Choose an identity provider (account, API key, webhook secret) when you want it automated.
4. Ask a Spanish lawyer about ordering a nota simple for an owner and about the signature level the form needs.
