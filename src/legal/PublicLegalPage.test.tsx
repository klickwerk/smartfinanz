import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PublicLegalEntry } from './PublicLegalPage';
import { LegalLinks } from './LegalLinks';

vi.mock('../ui/Farbwelt', () => ({ Backdrop: () => null }));

const ProtectedApp = () => { throw new Error('Private application must not mount on public pages'); };

describe('public legal documents', () => {
  it.each([
    ['/privacy', 'Datenschutzerklärung für Financebaby'],
    ['/privacy/', 'Datenschutzerklärung für Financebaby'],
    ['/terms', 'Nutzungsbedingungen für Financebaby'],
    ['/terms/', 'Nutzungsbedingungen für Financebaby'],
  ])('renders %s without mounting session or private providers', (pathname, title) => {
    const html = renderToStaticMarkup(<PublicLegalEntry pathname={pathname}><ProtectedApp /></PublicLegalEntry>);
    expect(html).toContain(title);
    expect(html).toContain('Laura Wagner');
    expect(html).toContain(pathname.startsWith('/privacy') ? 'mailto:datenschutz@klickwerk.digital' : 'mailto:laura@klickwerk.digital');
    expect(html).toContain('Stand:');
    expect(html).not.toMatch(/Entwurf|vor Veröffentlichung|zu bestätigen|müssen.*geprüft werden/);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });

  it.each(['/', '/profil', '/privacy-extra', '/privacy/nested', '/oauth/consent', '/mcp', '/terms-and-more'])('keeps %s in the existing app/auth flow', (pathname) => {
    const html = renderToStaticMarkup(<PublicLegalEntry pathname={pathname}><div>Existing auth flow</div></PublicLegalEntry>);
    expect(html).toBe('<div>Existing auth flow</div>');
  });

  it('provides ordinary direct links usable without client-side routing', () => {
    const html = renderToStaticMarkup(<LegalLinks />);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });
});
