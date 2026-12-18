import { Eyebrow } from "@/components/site/eyebrow";
import type { Metadata } from "next";
import type React from "react";
import { MemberPhoto } from "@/components/site/member-photo";
import { ContactLink } from "@/components/site/contact-link";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { getTeam, resolveMemberBio, resolveTeamText } from "@/lib/team";
import { pageMetadata } from "@/lib/seo-metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "about" });
  // A dedicated search-snippet description, kept short and literal. The About
  // page says what the project is; the reasoning behind its look and tone is
  // on /docs/philosophy.
  return pageMetadata({
    locale,
    path: "/about",
    title: t("title"),
    description: t("metaDescription"),
  });
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("about");
  const { members, professionalContact } = await getTeam();
  // The tags used in the intro paragraphs (messages/*/about.json).
  const link = (href: "/archive" | "/syllabus" | "/materials" | "/practice" | "/planner" | "/docs" | "/updates") =>
    function AboutLink(chunks: React.ReactNode) {
      return (
        <Link href={href} className="text-cherenkov-blue-800 underline dark:text-cherenkov-blue-pastel">
          {chunks}
        </Link>
      );
    };
  const links = {
    editorials: link("/archive"),
    syllabus: link("/syllabus"),
    materials: link("/materials"),
    practice: link("/practice"),
    planner: link("/planner"),
    docs: link("/docs"),
    updates: link("/updates"),
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Eyebrow text={t("eyebrow")} />
      <h1 className="mt-2 text-3xl font-bold text-foreground">{t("title")}</h1>

      {/* The description, in console style, is a terminal window: two prompts
          (decoration, aria-hidden) around real paragraphs and a real link. The
          text stays in the DOM in the same order, as ordinary paragraphs. */}
      <div className="ui-term mt-6 space-y-4 text-foreground/80">
        <span aria-hidden="true" className="ui-prompt-line hidden ui-show-block">
          <b>$</b> cat description.txt
        </span>
        {(["introP1", "introP2", "introP3"] as const).map((key) => (
          <p key={key}>{t.rich(key, links)}</p>
        ))}
        <span aria-hidden="true" className="ui-prompt-line hidden ui-show-block">
          <b>$</b> open philosophy
        </span>
        <p>
          {t("whyText")}{" "}
          <Link
            href="/docs/philosophy"
            className="text-cherenkov-blue-800 underline dark:text-cherenkov-blue-pastel"
          >
            {t("whyLink")}
          </Link>
        </p>
      </div>

      <h2 id="team" className="ui-section-head ui-head-index heading-section mt-10 scroll-mt-24">
        <span aria-hidden="true" className="ui-index hidden ui-show-inline">01</span>
        {t("teamHeading")}
      </h2>
      {members.length === 0 ? (
        // No entries in content/team/ yet — keep the existing placeholder
        // copy rather than rendering an empty list. This text is
        // left untouched here.
        <p className="mt-2 text-foreground/80">{t("teamPlaceholder")}</p>
      ) : (
        <ul className="mt-4 grid gap-8">
          {members.map((member) => {
            // See lib/team.ts's resolveMemberBio comment for why this
            // isn't a plain `locale === "id" ? bioId : bioEn` lookup.
            const bio = resolveMemberBio(member, locale);
            // The "placeholder" entry ("the holder of place") is intentional:
            // a small joke, and a sign that people made this. Do not remove or
            // "fix" it. It has no contact line on purpose.
            return (
              <li key={member.name} className="ui-card ui-unit ui-member grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-2">
                <MemberPhoto
                  src={member.photoUrl}
                  name={member.name}
                  className="h-16 w-16 flex-none rounded-full sm:row-span-2"
                />
                <div className="min-w-0 self-center sm:self-end">
                  <p className="font-semibold text-foreground">{member.name}</p>
                  {resolveTeamText(locale, member.role, member.roleId) && (
                    <p className="label-caps text-muted-foreground">
                      {resolveTeamText(locale, member.role, member.roleId)}
                    </p>
                  )}
                </div>
                {/* Below sm the bio spans the photo's column too, so it is no
                    longer squeezed into ~60% of a phone's width beside it. */}
                <div className="col-span-2 min-w-0 max-w-prose sm:col-span-1 sm:col-start-2">
                  {bio && <p className="text-sm text-foreground/80">{bio}</p>}
                  {member.personalContacts.length > 0 && (
                    <div className="ui-contacts mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      {member.personalContacts.map((contact) => (
                        <ContactLink
                          key={`${member.name}-${contact.label}-${contact.value}`}
                          label={contact.label}
                          href={contact.href}
                          value={contact.value}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="ui-section-head ui-head-index heading-section mt-10">
        <span aria-hidden="true" className="ui-index hidden ui-show-inline">02</span>
        {t("repoHeading")}
      </h2>
      <p className="mt-2 text-foreground/80">{t("repoBody")}</p>
      {/* Repo URL confirmed — see docs/history/deployment-readiness.md re: this repo being private. */}
      <a
        href="https://github.com/project-cherenkov/project-cherenkov-app"
        target="_blank"
        rel="noreferrer"
        className="ui-key ui-key-a mt-2 inline-block text-cherenkov-blue-800 underline dark:text-cherenkov-blue-pastel"
      >
        github.com/project-cherenkov/project-cherenkov-app
      </a>

      <h2 className="ui-section-head ui-head-index heading-section mt-10">
        <span aria-hidden="true" className="ui-index hidden ui-show-inline">03</span>
        {t("contactHeading")}
      </h2>
      {professionalContact?.email ? (
        <div className="mt-2">
          {resolveTeamText(locale, professionalContact.label, professionalContact.labelId) ? (
            <p className="text-foreground/80">
              {resolveTeamText(locale, professionalContact.label, professionalContact.labelId)}
            </p>
          ) : null}
          <a
            href={`mailto:${professionalContact.email}`}
            className="ui-key ui-key-primary ui-key-a mt-1 inline-block text-cherenkov-blue-800 underline dark:text-cherenkov-blue-pastel"
          >
            {professionalContact.email}
          </a>
        </div>
      ) : (
        <p className="mt-2 text-foreground/80">{t("contactPlaceholder")}</p>
      )}
    </div>
  );
}
