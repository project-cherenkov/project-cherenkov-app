import { Mail } from "lucide-react";

import { detectContactService, LOGO_PATHS } from "@/lib/contact-service";

export interface ContactLinkProps {
  label: string;
  href: string;
  value: string;
}

const base = "inline-flex min-h-11 items-center text-cherenkov-blue-800 dark:text-cherenkov-blue-pastel";

// One personal contact on /about. A link to GitHub, LinkedIn or Instagram, or a
// mailto link, is drawn as the service's logo in a 44px target; its accessible
// name is the label (and, for email, the address, since "Email" alone would not
// say where it goes). Everything else keeps its text. The logo is decoration
// (aria-hidden): the name carries the meaning, so nothing depends on recognising it.
export function ContactLink({ label, href, value }: ContactLinkProps) {
  const external = href.startsWith("http");
  const common = {
    href,
    target: external ? "_blank" : undefined,
    rel: external ? "noreferrer" : undefined,
  };
  const service = detectContactService(label, href);

  if (!service) {
    return (
      <a {...common} className={`${base} ui-key ui-key-a ui-contact font-mono text-xs underline`}>
        {value}
      </a>
    );
  }

  return (
    <a
      {...common}
      aria-label={service === "email" ? `${label}: ${value}` : label}
      data-service={service}
      className={`${base} ui-key ui-key-a ui-contact ui-contact-logo w-11 justify-center rounded-md`}
    >
      {service === "email" ? (
        <Mail className="h-5 w-5" aria-hidden />
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true" focusable="false">
          <path d={LOGO_PATHS[service]} />
        </svg>
      )}
    </a>
  );
}
