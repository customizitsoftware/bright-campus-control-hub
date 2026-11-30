import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, type LegalSection } from "@/components/layout/legal-page";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service · SchoolOS" },
      { name: "description", content: "The terms that apply when your school uses SchoolOS." },
      { property: "og:title", content: "Terms of Service · SchoolOS" },
      { property: "og:description", content: "The terms that apply when your school uses SchoolOS." },
    ],
  }),
  component: Terms,
});

// Fill in every [BRACKETED] item and have a Nigerian lawyer review this text before launch.
const SECTIONS: LegalSection[] = [
  { heading: "About these terms", paragraphs: [
    "SchoolOS is school management software provided as a subscription service by [COMPANY LEGAL NAME] (\"SchoolOS\", \"we\", \"us\"). These terms are an agreement between us and the school that registers for SchoolOS (\"the School\", \"you\").",
    "By registering, signing in or using SchoolOS you accept these terms for the School. If you register on behalf of a school, you confirm that you are authorised to do so.",
  ] },
  { heading: "Accounts and access", bullets: [
    "Give accurate information when you register and keep it up to date.",
    "Keep sign-in details secret. You are responsible for activity under your School's accounts.",
    "School administrators decide who joins the School's workspace and what each person can do.",
    "Tell us promptly if you suspect unauthorised access.",
  ] },
  { heading: "Plans, free trials and fees", paragraphs: [
    "Plans, limits and prices are shown on our pricing page. Prices are in Nigerian naira and are charged monthly or annually in advance, depending on the plan you choose.",
    "A free trial can be started without payment details. If you do not move to a paid plan before the trial ends, your workspace becomes view-only.",
    "Payments are processed by a third-party payment provider. We confirm each payment with the provider before activating or renewing a plan. Invoices and receipts are available in the Billing page.",
  ] },
  { heading: "Renewals, changes and cancellation", bullets: [
    "Subscriptions renew at the end of each period when the renewal invoice is paid.",
    "If a renewal is not paid, you keep full access during a grace period. After that, the workspace becomes view-only until you renew.",
    "Upgrades apply immediately, with a credit for the unused part of your current period. Downgrades apply at your next renewal.",
    "You can cancel at any time. Cancellation takes effect at the end of the period you have paid for. [Describe your refund policy here.]",
  ] },
  { heading: "Your data", paragraphs: [
    "The School owns the information it puts into SchoolOS, including student, guardian and staff records. We process that information only to provide the service and as the School instructs. See our Privacy Policy for details.",
    "We do not delete your data automatically when a subscription ends. You can ask us to export or delete your School's data by writing to [CONTACT EMAIL]. [State your timelines here.]",
    "The School is responsible for having a lawful basis, including any parental consent needed, for the personal data it enters, and for keeping it accurate.",
  ] },
  { heading: "Acceptable use", bullets: [
    "Do not use SchoolOS for anything unlawful or harmful.",
    "Do not try to access another school's data, or probe, overload or interfere with the service.",
    "Do not upload malicious code or content you have no right to use.",
  ] },
  { heading: "Availability and changes to the service", paragraphs: [
    "We work to keep SchoolOS available and secure, but we cannot promise uninterrupted service. We release new modules and improvements in stages, and what your plan includes is described on the pricing page.",
  ] },
  { heading: "Intellectual property", paragraphs: [
    "We own SchoolOS and its software. We grant the School a limited, non-exclusive right to use it for its own school operations while its subscription is in force. The School keeps all rights in its own data.",
  ] },
  { heading: "Disclaimers and liability", paragraphs: [
    "To the extent the law allows, SchoolOS is provided \"as is\", and we are not liable for indirect or consequential loss. Our total liability to the School for any claim is limited to the fees the School paid us in the 12 months before the claim.",
    "Nothing in these terms excludes liability that cannot be excluded by law.",
  ] },
  { heading: "Suspension and termination", paragraphs: [
    "We may suspend a School's access if it breaches these terms, puts the service or other schools at risk, or if required by law. The School can stop using SchoolOS at any time by cancelling its subscription. [State how long data is kept after termination.]",
  ] },
  { heading: "Changes to these terms", paragraphs: [
    "We may update these terms. We will tell you about material changes in advance, for example by email or a notice in the app. Continuing to use SchoolOS after a change takes effect means you accept the updated terms.",
  ] },
  { heading: "Governing law", paragraphs: [
    "These terms are governed by the laws of the Federal Republic of Nigeria. The courts of [STATE] have jurisdiction over disputes, unless the law requires otherwise.",
  ] },
  { heading: "Contact us", paragraphs: [
    "[COMPANY LEGAL NAME], [REGISTERED ADDRESS]. Email: [CONTACT EMAIL].",
  ] },
];

function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="[DATE]" sections={SECTIONS}
      intro="Please read these terms carefully. They explain how your school may use SchoolOS and what we each agree to." />
  );
}
