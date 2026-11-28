// TRACEFORGE CONTACT SURFACE
// One source of truth for how an inbound request reaches a human.
// Delivery is a mailto handoff: the browser composes the message, so no
// specification text or contact detail is ever uploaded by these forms.

export type ContactEmail = { subject: string; body: string };

const candidate = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "").trim();

export const CONTACT_EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(candidate) ? candidate : "";

export const hasContactEmail = CONTACT_EMAIL.length > 0;

export function mailtoHref({ subject, body }: ContactEmail) {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export type ReviewRequestInput = {
  offer: string;
  organisation: string;
  email: string;
  role: string;
  auditWindow: string;
  notes: string;
  standard: string;
  score: number;
  grade: string;
  majors: number;
  minors: number;
  observations: number;
  clausesShort: number;
  topGap: string;
  sourceLabel: string;
  sample: boolean;
};

export function reviewRequestEmail(input: ReviewRequestInput): ContactEmail {
  const subject = `TraceForge review request - ${input.offer}`;
  const body = [
    `Offer: ${input.offer}`,
    `Name or organisation: ${input.organisation || "(not given)"}`,
    `Reply to: ${input.email}`,
    `Role: ${input.role || "(not given)"}`,
    `Audit or submission window: ${input.auditWindow || "(not given)"}`,
    "",
    "What is at stake:",
    input.notes || "(not given)",
    "",
    "Scan context attached by TraceForge:",
    `Standard: ${input.standard}`,
    `Readiness: ${input.score} (grade ${input.grade})`,
    `Findings: ${input.majors} major, ${input.minors} minor, ${input.observations} observations, ${input.clausesShort} clauses short`,
    `Top gap: ${input.topGap || "(none recorded)"}`,
    `Specification: ${input.sourceLabel}${input.sample ? " (bundled sample - the real document was not scanned)" : ""}`,
    "",
    "This request was composed locally by TraceForge. The original specification stayed in the browser.",
  ].join("\r\n");
  return { subject, body };
}

export function feedbackEmail(topic: string, note: string, replyTo: string): ContactEmail {
  return {
    subject: `TraceForge feedback - ${topic}`,
    body: [
      `Topic: ${topic}`,
      `Reply to: ${replyTo || "(not given)"}`,
      "",
      note,
    ].join("\r\n"),
  };
}
