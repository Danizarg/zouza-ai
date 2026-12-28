import { LegalPage, LegalSection } from "@/components/legal-page";
import { OPERATOR, SUPPORT_EMAIL } from "@/lib/legal";
import { KEEP_DAYS } from "@/lib/verification/retention";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="28 December 2026">
      <LegalSection title="1. Who is responsible">
        <p>
          This policy covers zouza.ai and the Zouza app.
          {OPERATOR ? ` The controller of your data is ${OPERATOR.name}, ${OPERATOR.address}.` : " Zouza is the controller of your data."}{" "}
          Contact us at <a href={`mailto:${SUPPORT_EMAIL}`} className="underline hover:text-ink">{SUPPORT_EMAIL}</a>.
        </p>
      </LegalSection>

      <LegalSection title="2. What we collect">
        <ul className="list-disc space-y-1 pl-5">
          <li>Account: name, email address and password (stored only in scrambled form).</li>
          <li>What you publish: listings, their area, price, photos, floor plans and reviews.</li>
          <li>
            If you ask us to verify a listing: an ID card or passport, a land registry extract and, for
            agents, an engagement form with the owner&rsquo;s and agency&rsquo;s details. See{" "}
            <a href="#documents" className="underline hover:text-ink">section 5</a>.
          </li>
          <li>What you send: messages, viewing requests, reports, blocks and contact or early-access forms.</li>
          <li>Saved homes, and the language and alerts you choose for our emails.</li>
          <li>
            Paid plans: which plan you have, its status and renewal date, your Stripe customer
            number and, if you give them at checkout, your billing name, address and VAT number. Your
            card details go straight to Stripe and never reach us. If you buy a plan in the iPhone
            app, Apple takes the payment and we learn only which plan you have, its status and its
            renewal date.
          </li>
          <li>
            What you say or type to Zouza, including your voice if you use the microphone, and your
            location if you allow it in the app. Once you open voice mode the microphone stays on
            until you mute it or close voice mode.
          </li>
          <li>Technical data such as your IP address, which our hosting needs to serve pages and limit abuse.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Why we use it">
        <ul className="list-disc space-y-1 pl-5">
          <li>To run your account and the marketplace (to perform our contract with you).</li>
          <li>To take payment for paid plans, issue invoices and keep the records tax law requires (contract and legal duty).</li>
          <li>To keep it safe: content filtering, reports, bans and abuse limits (our legitimate interest).</li>
          <li>
            To check who is behind a listing when you ask for a verified badge (our legitimate
            interest, and other users&rsquo;, in preventing fraud). Sending documents is your choice:
            you can publish without them.
          </li>
          <li>To answer you when you write to us.</li>
          <li>For the microphone and location, only with your permission, which you can withdraw in your device or browser settings.</li>
        </ul>
        <p>We do not sell personal data, and we do not use advertising trackers.</p>
      </LegalSection>

      <LegalSection title="4. Who sees it">
        <p>
          Published listings and your name on them are public. Messages are visible to the two people
          in the conversation, and viewing requests to you and the listing&rsquo;s owner. Your email
          address is not shown to other users. We may read reported content to act on the report.
          Verification documents are never public.
        </p>
      </LegalSection>

      <LegalSection id="documents" title="5. Verification documents">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Only you and the people who review listings for Zouza can open them. A person makes the
            decision. We do not send these documents to OpenAI and do not use face recognition.
          </li>
          <li>They are stored privately with Supabase in the EU, apart from listing photos.</li>
          <li>
            We delete the files {KEEP_DAYS} days after the decision, normally within a day of that
            date. Files you upload but never send for review are deleted {KEEP_DAYS} days after the
            upload. You can remove a file yourself unless it is being reviewed or has been approved.
          </li>
          <li>
            We keep the result of each check, when it was made and by whom, any note from the
            reviewer, and what an agent typed into the engagement form for as long as the listing
            exists.
          </li>
          <li>
            Other users see only the badge, such as &ldquo;Identity verified&rdquo;, never the
            document or the details in it.
          </li>
          <li>
            If you are an agent, send an owner&rsquo;s details only if the owner knows and agrees.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Services that process data for us">
        <ul className="list-disc space-y-1 pl-5">
          <li>Supabase: database, sign-in and verification documents, hosted in the EU (Ireland).</li>
          <li>
            Cloudflare: storage and delivery of listing photos, floor plans and recordings of
            Zouza&rsquo;s own spoken lines.
          </li>
          <li>Vercel: hosting of the website.</li>
          <li>Stripe: payments, invoices and VAT for plans bought on the website.</li>
          <li>
            RevenueCat: confirms plans bought with Apple&rsquo;s in-app purchase in the iPhone app. It
            receives your Zouza account number and the purchase and device details needed to do that,
            not your name or email address.
          </li>
          <li>Namecheap Private Email: account, notification and support email.</li>
          <li>
            OpenAI: to answer what you ask Zouza, understand searches, write
            listings, turn speech into text and text into speech, check listing photos for prohibited
            content, suggest an order for them, make the virtually staged versions an owner asks for,
            and read the rooms from a floor plan an owner uploads.
          </li>
          <li>
            Maps and places: OpenFreeMap on the website, and Apple Maps in the iPhone app, deliver the
            map you look at, so they receive your IP address and the area shown. Photon (komoot) and
            Overpass, which use OpenStreetMap data, look up places and what is near a home. From the
            website they receive only the place or a home&rsquo;s approximate position. The app asks
            them directly, so they also receive your IP address and, if you allow location, your
            position to find the name of your town.
          </li>
          <li>Your browser or phone may also turn your speech into text using its maker&rsquo;s service.</li>
        </ul>
        <p>
          Some of these companies are based in the United States, so data may be processed outside
          the EU under their data protection terms. Do not tell Zouza anything you would not want
          processed this way.
        </p>
      </LegalSection>

      <LegalSection title="7. How long we keep it">
        <p>
          Account data is kept while your account exists. Deleting your account removes your profile,
          listings, photos, messages, saved homes, viewing requests, reviews and the reports you
          filed, including the other person&rsquo;s copy of your conversations. It also removes your
          verification documents. Reports about you,
          and messages to our support address, may be kept as long as needed to handle them and meet
          legal duties. Invoices and payment records are kept for as long as tax and accounting law
          requires, even after you delete your account. Copies in backups disappear as the backups
          expire.
        </p>
      </LegalSection>

      <LegalSection title="8. Your rights">
        <p>
          You can ask for a copy of your data, correct it, delete it, restrict or object to its use,
          or take it elsewhere. Delete your account from your dashboard or in the app, or write to{" "}
          {SUPPORT_EMAIL}. You can also complain to your data protection authority.
        </p>
      </LegalSection>

      <LegalSection title="9. Cookies and browser storage">
        <p>
          We use only what the site needs: cookies that keep you signed in, and storage in your
          browser for saved homes and small preferences.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
