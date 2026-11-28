import { useEffect, type ReactNode } from 'react';
import { Backdrop } from '../ui/Farbwelt';
import { legalDocuments, LEGAL_PUBLICATION_DATE, type LegalPageId } from './content';
import { LegalLinks } from './LegalLinks';

const legalPageForPath = (pathname: string): LegalPageId | null => {
  if (pathname === '/privacy' || pathname === '/privacy/') return 'privacy';
  if (pathname === '/terms' || pathname === '/terms/') return 'terms';
  return null;
};

export const PublicLegalPage = ({ page }: { page: LegalPageId }) => {
  const documentContent = legalDocuments[page];
  useEffect(() => {
    const previousTitle = document.title;
    document.title = documentContent.title;
    return () => { document.title = previousTitle; };
  }, [documentContent.title]);

  return (
    <div className="min-h-screen relative px-4 py-6 sm:py-10 text-white">
      <Backdrop />
      <div className="relative z-10 mx-auto max-w-[760px]">
        <header className="flex items-center justify-between gap-4 mb-6">
          <a href="/" className="min-h-[44px] inline-flex items-center gap-3 font-bold focus-visible:outline focus-visible:outline-2 rounded">
            <span aria-hidden="true" className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center tracking-[-.04em]">sf</span>
            Financebaby
          </a>
          <a href="/" className="min-h-[44px] inline-flex items-center text-sm underline underline-offset-4">Zur App</a>
        </header>
        <main id="inhalt" className="glass rounded-[28px] p-5 sm:p-10 break-words">
          <h1 lang="de" className="text-[22px] min-[375px]:text-[26px] sm:text-[36px] font-extrabold tracking-[-.03em] leading-tight hyphens-auto [overflow-wrap:normal]">{documentContent.title}</h1>
          <p className="mt-3 text-sm text-white/75">Stand: {LEGAL_PUBLICATION_DATE}</p>
          <div className="mt-9 flex flex-col gap-8 [&_a]:underline [&_a]:underline-offset-4 [&_a]:text-[#C4EFFF] [&_a]:break-words [&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4">
            {documentContent.sections.map((section, index) => (
              <section key={section.title} aria-labelledby={`section-${index}`}>
                <h2 id={`section-${index}`} lang="de" className="text-xl font-bold leading-snug mb-3 hyphens-auto">{section.title}</h2>
                <div className="flex flex-col gap-3 text-base leading-7 text-white/90">
                  {section.paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
                </div>
              </section>
            ))}
          </div>
        </main>
        <footer className="mt-5 pb-4"><LegalLinks /></footer>
      </div>
    </div>
  );
};

// Public documents render before any auth/session, family or finance provider.
// Every other URL still goes through the existing protected application.
export const PublicLegalEntry = ({ pathname, children }: { pathname: string; children: ReactNode }) => {
  const page = legalPageForPath(pathname);
  return page ? <PublicLegalPage page={page} /> : children;
};
