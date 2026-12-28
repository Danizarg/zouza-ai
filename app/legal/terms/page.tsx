import { LegalPage, LegalSection } from "@/components/legal-page";
import { OPERATOR, SUPPORT_EMAIL } from "@/lib/legal";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="24 December 2026">
      <LegalSection title="1. What Zouza is">
        <p>
          Zouza is a marketplace for homes, available on zouza.ai and in the Zouza app. We are an
          intermediary: we help owners present homes and help people find them and get in touch. We
          are not a party to any rental or sale agreement between users.
        </p>
        {OPERATOR ? (
          <p>
            Zouza is run by {OPERATOR.name}, {OPERATOR.address}.
          </p>
        ) : null}
        <p>
          Contact: <a href={`mailto:${SUPPORT_EMAIL}`} className="underline hover:text-ink">{SUPPORT_EMAIL}</a>
        </p>
      </LegalSection>

      <LegalSection title="2. Who can use it">
        <p>
          You must be 18 or older to create an account. Give accurate information, keep your password
          to yourself and use one account per person.
        </p>
      </LegalSection>

      <LegalSection title="3. Price, paid plans and cancellation">
        <p>
          Searching, messaging and your first live listing (up to 20 photos) are free, and Zouza
          takes no commission on any rent or sale. If you want more homes live, you can choose a
          monthly plan on the <Link href="/pricing" className="underline hover:text-ink">pricing page</Link>.
          The number of live listings and photos per home for each plan is shown there. Anything we
          have not agreed with you in advance is never charged.
        </p>
        <p>
          <strong>Billing.</strong> Prices on the pricing page are in euros per month and exclude
          VAT, which is added at checkout where it applies. Plans renew automatically every month
          until you cancel, and are charged to the card you give at checkout. Payments made on this
          website are handled by Stripe; we never see your full card number.
        </p>
        <p>
          <strong>Buying in the iPhone app.</strong> Plans bought in the Zouza app are bought with
          Apple&rsquo;s in-app purchase. Apple charges you, renews the plan every month, handles
          refunds under its own terms, and you cancel in Settings on your iPhone (your name, then
          Subscriptions). Prices in the app are set in the App Store, may differ from the prices on
          this website, and include VAT where Apple applies it. A plan counts the same whichever way
          you bought it, but you cannot buy the same plan twice. Deleting your Zouza account does not
          cancel a plan bought through Apple: cancel it in your iPhone settings first.
        </p>
        <p>
          <strong>Cancelling.</strong> If you bought on this website, you can cancel at any time
          from the billing page of your dashboard (opened through Stripe). A cancelled plan stays active until the end of the
          month you have already paid for, and is then not renewed. Payments already made are not
          refunded for the rest of the month, except where the law says otherwise. After a plan ends
          your homes that are already live stay live, but you cannot publish more homes than the
          Free plan allows until you choose a plan again. Deleting your account cancels your plan.
        </p>
        <p>
          <strong>Changing prices.</strong> If we change the price of a plan, we will tell you before
          it applies to you, and you can cancel before the change takes effect.
        </p>
        <p>
          <strong>Right of withdrawal (consumers in the EU).</strong> If you sign up as a consumer,
          you may withdraw from a paid plan within 14 days of buying it, without giving a reason, by
          writing to {SUPPORT_EMAIL}. For a plan bought through Apple, ask Apple for the refund at
          reportaproblem.apple.com. Our service starts immediately after you pay. By buying a plan
          you ask us to start straight away, and if you then withdraw you pay for the service you have
          already used up to that point, in proportion to the full monthly price. If you act as a
          business (for example as an agency), this right does not apply.
        </p>
      </LegalSection>

      <LegalSection title="4. Listing a home">
        <p>
          Only list a home you own or are authorised to rent out or sell. Listings must be truthful
          about the home, its price and its availability, and you are responsible for following the
          rules that apply to renting or selling it, including any licence or registration.
        </p>
        <p>
          Only upload photos and text you have the right to use. They stay yours; you give Zouza
          permission to host, display, adapt the format of and translate them to run the service,
          for as long as the listing exists.
        </p>
      </LegalSection>

      <LegalSection title="5. No tolerance for objectionable content or abuse">
        <p>You must not post or send:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>fake, misleading or fraudulent listings, or requests for money under false pretences;</li>
          <li>hateful, harassing, threatening, sexually explicit or violent content;</li>
          <li>discrimination against people looking for or offering a home;</li>
          <li>spam, other people&rsquo;s personal data, or anything unlawful.</li>
        </ul>
        <p>There is no tolerance for this content or for abusive users.</p>
      </LegalSection>

      <LegalSection title="6. Reporting, blocking and removal">
        <p>
          You can report a listing, person or message, and block anyone. Text is also checked
          automatically before it appears. We review reports within 24 hours and may remove content
          and suspend or permanently ban the account responsible. If you think we got it wrong,
          write to {SUPPORT_EMAIL} and we will look again.
        </p>
      </LegalSection>

      <LegalSection title="7. Zouza and AI">
        <p>
          Zouza is an AI. Listing text, answers and search results may be generated or assisted by AI
          and can be wrong or incomplete. Owners must check generated text before publishing it, and
          everyone should check important facts with the owner. Zouza does not give legal, tax or
          financial advice.
        </p>
      </LegalSection>

      <LegalSection title="8. Money, contracts and verification">
        <p>
          Zouza does not process payments between users: it does not collect rent, hold deposits or
          guarantee rent or a sale. The only payments we take are for the paid plans in section 3.
          Zouza does not currently verify owners or homes. See the home and check who you are dealing
          with before you sign or pay anything.
        </p>
      </LegalSection>

      <LegalSection title="9. Ending your account">
        <p>
          You can delete your account at any time from your <Link href="/dashboard" className="underline hover:text-ink">dashboard</Link> or
          in the app. We may close accounts that break these terms.
        </p>
      </LegalSection>

      <LegalSection title="10. Liability">
        <p>
          We work to keep Zouza available and safe but cannot promise it is free of errors. As far as
          the law allows, we are not liable for what users do, for inaccurate listings or for
          decisions based on AI-generated information. Nothing here limits liability that cannot
          legally be limited, or your rights as a consumer.
        </p>
      </LegalSection>

      <LegalSection title="11. Changes">
        <p>
          We may update these terms. We will change the date above and, for important changes, tell
          account holders before they take effect.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
