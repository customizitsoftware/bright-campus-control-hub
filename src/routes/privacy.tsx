import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, type LegalSection } from "@/components/layout/legal-page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · SchoolOS" },
      { name: "description", content: "How SchoolOS collects, uses and protects personal data." },
      { property: "og:title", content: "Privacy Policy · SchoolOS" },
      { property: "og:description", content: "How SchoolOS collects, uses and protects personal data." },
    ],
  }),
  component: Privacy,
});

// Fill in every [BRACKETED] item and have a Nigerian lawyer review this text before launch.
const SECTIONS: LegalSection[] = [
  { heading: "Who we are", paragraphs: [
    "[COMPANY LEGAL NAME] (\"SchoolOS\", \"we\") provides school management software. For information about school users, billing and how the service is used, we decide how the data is handled, so we act as the data controller. For student, guardian and staff records that a school enters into its workspace, the school decides how the data is used and we act as its data processor.",
  ] },
  { heading: "What we collect", bullets: [
    "Account details: name, email address, phone number and a securely stored (hashed) password.",
    "School details: school name, address, type, campuses, academic session, logo and brand colour.",
    "School records entered by schools: for example students, guardians, staff, attendance, results and fees.",
    "Billing details: plan, invoices and payment references. Card details are handled by our payment provider and are not stored by us.",
    "Technical data: device and browser information, IP address, logs, and the storage needed to keep you signed in.",
  ] },
  { heading: "How we use personal data", bullets: [
    "To provide, secure and support SchoolOS.",
    "To manage accounts, subscriptions, invoices and payments.",
    "To communicate with you about the service.",
    "To prevent fraud and abuse, and to meet our legal duties.",
    "To understand how the service is used so we can improve it.",
  ] },
  { heading: "Legal basis", paragraphs: [
    "We handle personal data under the Nigeria Data Protection Act 2023 and related rules. Our legal bases are performing our contract with the school, our legitimate interests in running and securing the service, compliance with legal obligations, and consent where it is required.",
  ] },
  { heading: "Children's data", paragraphs: [
    "Schools enter information about children. Each school is responsible for having a lawful basis for that data, including parental or guardian consent where needed. We process children's data only on the school's instructions, to provide the service, and we do not use it for advertising.",
  ] },
  { heading: "Who we share data with", paragraphs: [
    "We do not sell personal data. We share it only with providers who help us run SchoolOS, under appropriate safeguards:",
  ], bullets: [
    "Hosting and database infrastructure providers.",
    "Our payment provider, to process subscription payments.",
    "Email and messaging providers, to send service messages.",
    "Professional advisers and authorities, where the law requires it.",
  ] },
  { heading: "Transfers outside Nigeria", paragraphs: [
    "Some of our providers store or process data outside Nigeria. Where that happens we take steps to make sure the data stays protected, as the law requires.",
  ] },
  { heading: "How long we keep data", paragraphs: [
    "We keep account and school data while the school's account exists. We keep billing records for [PERIOD] to meet accounting duties. A school can ask us to export or delete its data at any time. [State your deletion timelines here.]",
  ] },
  { heading: "Security", paragraphs: [
    "Every school's data is kept in its own isolated workspace, and access rules are enforced on our servers. Data is encrypted in transit. No system is completely secure, and if a breach affects your data we will notify you and the regulator as the law requires.",
  ] },
  { heading: "Your rights", paragraphs: [
    "You may ask to access, correct or delete your personal data, to restrict or object to its use, to receive a copy of it, and to withdraw consent you have given. For records held by a school, please contact the school first. You can also complain to the Nigeria Data Protection Commission.",
  ] },
  { heading: "Cookies and similar storage", paragraphs: [
    "SchoolOS uses only the browser storage needed to sign you in and keep your session secure. We do not use advertising cookies.",
  ] },
  { heading: "Changes to this policy", paragraphs: [
    "We may update this policy. We will post the new version here and tell you about important changes.",
  ] },
  { heading: "Contact us", paragraphs: [
    "[COMPANY LEGAL NAME], [REGISTERED ADDRESS]. Data protection contact: [DATA PROTECTION EMAIL].",
  ] },
];

function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="[DATE]" sections={SECTIONS}
      intro="This policy explains what personal data SchoolOS handles, why, and the choices you have." />
  );
}
