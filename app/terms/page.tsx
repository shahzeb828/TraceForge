import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, hasContactEmail } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Terms - TraceForge",
  description: "What the free scan and the human-reviewed pre-audit report include, what they do not claim, and how payment works during validation.",
};

export default function TermsPage() {
  return (
    <main className="legal-page">
      <p className="eyebrow accent">TraceForge · terms</p>
      <h1>Engineering evidence, sold honestly.</h1>
      <div className="legal-meta">
        <span>Effective 14 November 2026</span>
        <span>Stage: manual fulfilment during validation</span>
      </div>

      <h2>1. What you get</h2>
      <ul>
        <li><strong>Free scan.</strong> Local extraction of requirements, wording and testability findings, generated verification cases, a weighted clause assessment against the standard you pick, and exports in Markdown and CSV.</li>
        <li><strong>Pre-audit gap report ($490 per specification).</strong> The machine pack plus a human reviewer’s notes on the findings, the gaps rules cannot see, and a punch list, delivered within the stated window.</li>
        <li><strong>Founding team licence ($1,500 per quarter).</strong> Recurring manual review for up to three people while the product is still being validated.</li>
      </ul>

      <h2>2. What TraceForge does not claim</h2>
      <p>
        No output is regulatory advice, legal advice, certification, or a prediction that an audit, submission, or
        notified-body review will pass. TraceForge does not map requirements to implementation code, or claim executed
        test coverage, unless you connect that evidence yourself. Simulated planning figures on the strategy pages are
        planning inputs, not customer or revenue results.
      </p>

      <h2>3. Your side of the table</h2>
      <ul>
        <li>You must have the right to the specification you load, and you are responsible for what you choose to send.</li>
        <li>Outputs are drafts for review by your own quality and regulatory owners. Do not submit generated text as if it were your verified work.</li>
        <li>Do not attempt to reverse engineer the rules engine or use the service to process unlawful content.</li>
      </ul>

      <h2>4. Payment during validation</h2>
      <p>
        Paid work is invoiced manually. There is no self-serve subscription, no usage meter, and no automatic renewal;
        an engagement starts when you accept the quote and the invoice terms. Because the offer is delivered by an
        individual operator at this stage, entity name, jurisdiction, and billing details are provided on request
        before payment. If a delivered report misses the agreed scope, say so within seven days and the fix or refund
        is agreed case by case.
      </p>

      <h2>5. Availability and changes</h2>
      <p>
        The free scan is provided as-is, without an uptime commitment, and features may be added or withdrawn while the
        workflow is validated. Clause libraries are updated when standards are revised; a score is always tied to the
        library version that produced it so a past report stays reproducible.
      </p>

      <h2>6. Liability</h2>
      <p>
        To the extent the law allows, the operator’s total liability for a paid engagement is limited to the amount you
        paid for it, and for the free scan to £0/$0. This product is not a substitute for a qualified regulatory
        professional, and you should not rely on it as your only evidence before an audit.
      </p>

      <div className="legal-note">
        <h2 style={{ marginTop: 0 }}>Questions</h2>
        <p>
          {hasContactEmail ? (
            <>
              Write to{" "}
              <a className="contact-link" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("TraceForge terms question")}`}>
                {CONTACT_EMAIL}
              </a>{" "}
              before you pay, not after.
            </>
          ) : (
            <>Ask in the Product Hunt thread for this launch, or through the feedback page, and the operator will answer before you commit to paid work.</>
          )}
        </p>
      </div>

      <Link className="legal-back" href="/">← Back to TraceForge</Link>
    </main>
  );
}
