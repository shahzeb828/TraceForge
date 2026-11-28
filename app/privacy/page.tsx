import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, hasContactEmail } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Privacy - TraceForge",
  description: "How TraceForge handles your specification: local parsing by default, what a real account stores in Postgres, and how to ask for deletion.",
};

const storageRows: Array<[string, string, string]> = [
  ["Local scan (default)", "File parsing and deterministic analysis run inside the page. Unsaved scans and exports stay in the browser.", "Only this device. Nothing is sent to a TraceForge server."],
  ["Account (Neon Postgres)", "Name, email, organisation, a scrypt password hash and salt, and session metadata (IP, user agent, expiry). Passwords are never stored in plain text.", "Only when you create an account or use the demo account."],
  ["Saved projects (Neon Postgres)", "Project name, source label, SRS text, requirement analysis, test basis, module list, and counts. Evidence runs add the target URL, measured checks, and a SHA-256 evidence hash.", "Only when a signed-in user saves an analysis or runs evidence."],
  ["URL import", "The public document URL you submit is fetched server-side so private and loopback targets can be blocked; the extracted text is returned to your workspace and stored only if you save it.", "Only when you explicitly import a URL while signed in."],
  ["Browser local storage", "Unsigned-in project summaries and revision baselines so a re-scan can report added, changed, removed, and impacted requirements.", "Only this device. Cleared when you clear site data."],
  ["Your mail app", "A review request or feedback note you explicitly choose to send.", "Delivered by your own mail client, not uploaded by this site."],
];

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <p className="eyebrow accent">TraceForge · policy</p>
      <h1>Local by default. Stored in Postgres when you sign in.</h1>
      <div className="legal-meta">
        <span>Effective 19 November 2026</span>
        <span>Audience: evaluation and audit-preparation teams</span>
      </div>

      <h2>What happens when you run a scan</h2>
      <p>
        Text extraction and the rules engine run inside the page. Uploading a PDF, DOCX, TXT, or Markdown
        specification reads the file locally; the document text is not transmitted to a TraceForge server during
        analysis. The readiness score, findings, traceability rows, and exports are computed from that local text.
        If you are signed in and choose to save the analysis, the SRS text and analysis are written to your account
        in Neon Postgres so you can reopen it and attach live evidence later.
      </p>

      <h2>What is stored, and where</h2>
      <ul>
        {storageRows.map(([where, what, reach]) => (
          <li key={where}>
            <strong>{where}.</strong> {what} <em>{reach}</em>
          </li>
        ))}
      </ul>

      <h2>Analytics and third parties</h2>
      <p>
        This site does not load advertising or behavioural-analytics scripts. The optional AI enrichment panel is off
        by default; enabling it and supplying an endpoint you control is the only path that sends requirement excerpts
        outside the browser, and that endpoint is yours to name and audit.
      </p>

      <h2>If you request a human review</h2>
      <p>
        The review request is composed in your mail app and addressed to the TraceForge operator. It carries the
        contact details you typed plus the scan summary shown on screen. Send only what you approve. Report delivery
        uses the specification you supply; we do not acquire it on our own.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        Browser-held records are deleted when you clear site data for this origin, or from the export-and-remove flow
        in the workspace. Account sessions expire after 30 days; signing out deletes the session immediately.
        Projects and evidence runs remain in your account until you ask for removal. To delete an account and all
        linked projects and evidence runs, write to the address below from the account email and include the
        organisation name. We confirm removal rather than keeping a suppression record.
      </p>

      <h2>What this product is not</h2>
      <p>
        TraceForge produces engineering evidence for your own reviewers. It is not regulatory advice, legal advice,
        certification, or a guarantee of an audit outcome. Account data is used only to authenticate you and to store
        the projects and evidence runs you choose to keep; it is not sold or used for advertising.
      </p>

      <div className="legal-note">
        <h2 style={{ marginTop: 0 }}>Contact</h2>
        <p>
          {hasContactEmail ? (
            <>
              Privacy questions and deletion requests:{" "}
              <a className="contact-link" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("TraceForge privacy request")}`}>
                {CONTACT_EMAIL}
              </a>
            </>
          ) : (
            <>
              A direct reply address is not published on this deployment yet. Use the feedback page, or the Product
              Hunt thread for this launch, and the operator will respond there.
            </>
          )}
        </p>
      </div>

      <Link className="legal-back" href="/">← Back to TraceForge</Link>
    </main>
  );
}
