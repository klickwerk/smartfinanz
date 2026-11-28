import type { ReactNode } from 'react';

export type LegalPageId = 'privacy' | 'terms';
type Section = { title: string; paragraphs: ReactNode[] };
type LegalDocument = { title: string; sections: Section[] };

export const LEGAL_PUBLICATION_DATE = '28. November 2026';
const operator = 'Laura Wagner, Klickwerk, Dörfl 30, 3072 Kasten bei Böheimkirchen, Österreich.';
const privacyContact = <a href="mailto:datenschutz@klickwerk.digital">datenschutz@klickwerk.digital</a>;
const contact = <a href="mailto:laura@klickwerk.digital">laura@klickwerk.digital</a>;

export const legalDocuments: Record<LegalPageId, LegalDocument> = {
  privacy: {
    title: 'Datenschutzerklärung für Financebaby',
    sections: [
      {
        title: 'Wer für die Datenverarbeitung verantwortlich ist',
        paragraphs: [operator, <>Bei Datenschutzfragen erreichst du mich unter {privacyContact}. Weitere Angaben findest du im <a href="https://klickwerk.digital/impressum">Klickwerk-Impressum</a>.</>],
      },
      {
        title: 'Welche Daten Financebaby verwendet',
        paragraphs: [
          'Financebaby unterstützt unseren Haushalt dabei, Einnahmen und Ausgaben zu erfassen, Budgets zu verwalten und die Liquidität zu planen. Die Anwendung ist derzeit für die interne Nutzung im eigenen Haushalt vorgesehen.',
          'Für dein Benutzerkonto werden deine E-Mail-Adresse, dein bei der Registrierung angegebener Name und die für die Anmeldung notwendigen Authentifizierungsdaten verarbeitet. Du kannst dich mit Passwort oder einem per E-Mail versendeten Einmalcode anmelden. Die Registrierung verlangt einen Namen, eine E-Mail-Adresse und ein Passwort. Die Anmeldung ist für den Zugriff auf die privaten Finanzfunktionen erforderlich; diese Informationsseiten sind ohne Anmeldung erreichbar.',
          'Gespeichert werden deine eingegebenen Buchungen mit Beträgen, Bezeichnungen, Kategorien, Terminen, Wiederholungen und Erledigungsstatus, gegebenenfalls Beschreibungen, Tags und Zuordnungen, außerdem Budgets, Sparziele, manuell eingetragene Kontostände und Einstellungen. Finanzangaben und die Teilnahme an einem gemeinsamen Haushalt sind freiwillig. Ohne entsprechende Angaben sind Übersichten und Prognosen nur eingeschränkt nutzbar.',
          'In einem gemeinsamen Haushalt können die nach den Zugriffsregeln berechtigten Haushaltsmitglieder die geteilten Daten einsehen und bearbeiten. Persönliche Einträge und gemeinsame Haushaltsdaten werden in der Anwendung unterschieden.',
          'Rechtsgrundlage für die erforderliche Bereitstellung der vereinbarten Kontofunktionen und Finanzverwaltung ist Art. 6 Abs. 1 lit. b DSGVO. Für freiwillige Zusatzfunktionen gelten die unten beschriebenen gesonderten Voraussetzungen.',
        ],
      },
      {
        title: 'Technischer Betrieb und Speicherung auf deinem Gerät',
        paragraphs: [
          'Beim Aufruf fallen technische Verbindungsdaten an, insbesondere IP-Adresse, Zeitpunkt, aufgerufene Adresse sowie Browser- und Geräteinformationen. Hosting und Anmeldung können außerdem Fehler-, Sicherheits- und Authentifizierungsereignisse protokollieren. Diese Verarbeitung dient der Auslieferung, der Fehleranalyse und dem Schutz vor Missbrauch. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse ist ein sicherer und funktionsfähiger Betrieb.',
          'Die Anwendung speichert Anmeldeinformationen für deine Sitzung, Einstellungen sowie eine Zwischenkopie der Namen und Rollen deiner Haushaltsmitglieder lokal in deinem Browser. Die Farbwahl wird zusätzlich mit deinem Benutzerkonto synchronisiert. Die lokale Speicherung ermöglicht die Anmeldung und die von dir gewählten Einstellungen. Lokale Daten kannst du über die Website-Daten deines Browsers entfernen; dadurch können die Anmeldung und lokale Einstellungen verloren gehen.',
          'Die Schrift Inter wird von Financebaby selbst ausgeliefert. Es werden keine Schriften oder anderen Inhalte von Google oder anderen externen Schriftdiensten geladen.',
        ],
      },
      {
        title: 'Bankverbindungen',
        paragraphs: [
          'Im derzeit bereitgestellten Stand ist keine Bankanbindung aktiv. Financebaby ruft keine Kontodaten über Enable Banking ab und führt keine automatischen Bankabrufe aus. Kontostände und Buchungen werden manuell eingetragen. Über Financebaby lassen sich keine Bankzahlungen auslösen.',
          'Es besteht deshalb derzeit kein Freigabe- oder Trennvorgang für eine Bankverbindung innerhalb der App. Vor einer späteren Aktivierung werden diese Hinweise um die tatsächlich abgerufenen und gespeicherten Daten sowie die Wege für Widerruf, Trennung und Löschung ergänzt.',
        ],
      },
      {
        title: 'Optionale Verbindung mit Claude',
        paragraphs: [
          'Du kannst Financebaby im Profil mit deiner Claude-App von Anthropic verbinden. Die Verbindung wird über eine separate OAuth-Freigabe autorisiert. Wenn Claude die freigegebenen Werkzeuge verwendet, erhält der Dienst die jeweiligen Ergebnisse: zum Beispiel Buchungstitel, Beträge, Termine, Finanzübersichten, Budgets, Kontostände, Ziele und berechnete Szenarien, jeweils innerhalb deiner Zugriffsrechte. Auch geteilte Haushaltsdaten können darin enthalten sein. Die normale Finanzverwaltung funktioniert ohne diese Verbindung.',
          'Die Verbindung kann außerdem Buchungen anlegen, als erledigt markieren und manuell geführte Kontostände aktualisieren. Prüfe die im Chat angeforderten Änderungen und die gespeicherten Ergebnisse. Im aktuellen Stand gibt es keinen Belegscan und keine automatische Weitergabe an eine KI allein durch das Öffnen der Finanzübersicht.',
          'Auf der Startseite schlägt „Frag dein Geld“ Fragen vor, die aus deinen Daten gebildet werden, zum Beispiel mit dem Namen einer Einnahmequelle oder eines Sparziels. Erst wenn du eine Frage antippst, öffnet sich claude.ai mit dieser Frage als vorausgefülltem Text. Dabei werden die Frage und der Name der Quelle oder des Ziels an Anthropic übermittelt, Beträge nicht.',
          'Rechtsgrundlage für die freiwillige Übermittlung an Claude ist deine gesonderte, informierte und jederzeit widerrufbare Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO. Gib nur Daten weiter, für deren Weitergabe du berechtigt bist.',
          'Du kannst die Verbindung im Profil unter „Mit Claude verbinden“ → „Verbundene Apps“ über „Trennen“ widerrufen. Trenne sie zusätzlich in Claude. Bereits an Claude übermittelte Inhalte werden dadurch nicht aus deinen Chats gelöscht. Ihre Verwaltung und Löschung richten sich nach deinem Claude-Konto und den dort geltenden Bedingungen.',
          <>Mehr Informationen findest du in den <a href="https://privacy.claude.com/">Datenschutzhinweisen von Anthropic</a>.</>,
        ],
      },
      {
        title: 'Wer Daten erhält',
        paragraphs: [
          'Netlify stellt die Website und die Serverfunktion für die optionale Claude-Verbindung bereit. Supabase übernimmt die Datenbank, die Benutzeranmeldung und den Versand der Anmelde-E-Mails. Berechtigte Haushaltsmitglieder erhalten Zugriff auf gemeinsame Daten. Bei einer von dir eingerichteten Claude-Verbindung und bei der Nutzung von „Frag dein Geld“ erhält Anthropic die oben beschriebenen Inhalte. Für Wartung und Support nutze ich Claude von Anthropic ebenfalls (siehe unten).',
          'Die Datenbank liegt bei Supabase in der Region Frankfurt (EU). Die Serverfunktion für die Claude-Verbindung läuft bei Netlify in den USA, ebenso kann Anthropic Daten in den USA verarbeiten. Für diese Übermittlungen gelten die Vereinbarungen der Anbieter und die datenschutzrechtlichen Voraussetzungen für internationale Datenübermittlungen, insbesondere Standardvertragsklauseln oder ein Angemessenheitsbeschluss. Details findest du in den Datenschutzhinweisen von Netlify, Supabase und Anthropic.',
          'Für Wartung, Fehlerbehebung und Weiterentwicklung greife ich als Betreiberin mit Unterstützung von Claude (Anthropic) über einen administrativen Datenbankzugang auf die Datenbank zu. Dabei können im Einzelfall auch Finanzdaten aus der Anwendung an Anthropic übermittelt werden. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse ist ein sicherer, funktionsfähiger und weiterentwickelter Betrieb.',
        ],
      },
      {
        title: 'Speicherdauer und Löschung',
        paragraphs: [
          'Benutzerkonto und Finanzdaten werden für die Dauer der aktiven Nutzung gespeichert. Entfällt der Zweck oder verlangst du die Löschung, werden die betroffenen Daten gelöscht, soweit keine gesetzlichen Aufbewahrungspflichten oder berechtigten Gründe für eine begrenzte weitere Speicherung entgegenstehen. Eine bloße Abmeldung löscht keine Finanzdaten.',
          <>Buchungen kannst du in der Erfassungsansicht bearbeiten und löschen, Budgets und Ziele in ihrer jeweiligen Bearbeitungsansicht. Eine vollständige Kontolöschung ist derzeit nicht als Selbstbedienungsfunktion vorhanden. Du kannst die Löschung des Kontos und der zugehörigen Daten bei {privacyContact} anfragen. Gemeinsame Haushaltsdaten werden dabei unter Berücksichtigung der Rechte anderer Haushaltsmitglieder geprüft.</>,
          'Automatische Datenbanksicherungen werden derzeit nicht erstellt. Gelöschte Einträge sind daher nach der Löschung nicht wiederherstellbar. Technische Protokolle bei Supabase und Netlify werden nach den kurzen Aufbewahrungsfristen der Anbieter automatisch gelöscht.',
        ],
      },
      {
        title: 'Deine Rechte',
        paragraphs: [
          'Soweit die gesetzlichen Voraussetzungen erfüllt sind, hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit. Einer Verarbeitung auf Grundlage berechtigter Interessen kannst du aus Gründen widersprechen, die sich aus deiner besonderen Situation ergeben. Eine Einwilligung kannst du jederzeit mit Wirkung für die Zukunft widerrufen; die Rechtmäßigkeit der Verarbeitung bis zum Widerruf bleibt unberührt.',
          <>Für Anfragen nutze bitte {privacyContact}. Du kannst dich auch bei der <a href="https://dsb.gv.at/">österreichischen Datenschutzbehörde</a> beschweren.</>,
        ],
      },
    ],
  },
  terms: {
    title: 'Nutzungsbedingungen für Financebaby',
    sections: [
      { title: 'Wer Financebaby betreibt', paragraphs: [<>Financebaby wird betrieben von {operator} Kontakt für Fragen zur App: {contact}.</>] },
      {
        title: 'Zugang und Nutzung',
        paragraphs: [
          'Financebaby ist derzeit für die interne Nutzung im eigenen Haushalt vorgesehen. Es gibt aktuell kein öffentlich angebotenes kostenpflichtiges Abonnement. Ein späteres Angebot für andere Nutzerinnen und Nutzer wird gesondert geregelt; durch die heutige Nutzung entsteht kein zukünftiges kostenpflichtiges Abo.',
          'Für die privaten App-Funktionen benötigst du ein Benutzerkonto. Halte deine Zugangsdaten vertraulich und verwende nur Daten, die du verarbeiten und gegebenenfalls mit deinem Haushalt teilen darfst. Die Datenschutzerklärung und diese Nutzungsbedingungen kannst du ohne Anmeldung lesen.',
        ],
      },
      {
        title: 'Was Financebaby leistet',
        paragraphs: [
          'Financebaby unterstützt dich bei der Erfassung von Einnahmen und Ausgaben, der Budgetplanung und der Liquiditätsübersicht. Berechnungen und Prognosen hängen von den eingegebenen Daten und deinen Einstellungen ab. Sie dienen der Orientierung. Vergleiche wichtige Beträge und Fälligkeiten mit deinen Kontoauszügen und Unterlagen. Financebaby bietet keine Finanz-, Steuer- oder Rechtsberatung.',
          'In gemeinsamen Haushalten stehen Informationen entsprechend den Zugriffsregeln auch anderen berechtigten Haushaltsmitgliedern zur Verfügung. Achte darauf, ob du persönliche oder gemeinsame Einträge anlegst.',
        ],
      },
      {
        title: 'Bankverbindungen',
        paragraphs: ['Im aktuellen Stand ist keine Bankverbindung aktiv. Kontostände und Buchungen werden manuell erfasst. Es werden keine Bankkonten über Enable Banking abgerufen und keine Bankzahlungen über die App ausgelöst. Für eine später angebotene Bankanbindung werden Funktionsumfang und Bedingungen vor ihrer Aktivierung gesondert beschrieben.'],
      },
      {
        title: 'Optionale Nutzung mit Claude',
        paragraphs: [
          'Die Verbindung zu Claude ist freiwillig und setzt einen eigenen Zugang zum dortigen Dienst voraus. Es gelten zusätzlich dessen Bedingungen und gegebenenfalls dessen Kosten. Nach deiner Freigabe kann Claude Finanzinformationen abrufen, Szenarien berechnen und über die verfügbaren Werkzeuge Buchungen anlegen oder ändern sowie Kontostände aktualisieren. Prüfe Ergebnisse und Änderungen, bevor du darauf vertraust.',
          'Die Verbindung kannst du im Profil unter „Mit Claude verbinden“ → „Verbundene Apps“ über „Trennen“ entziehen und zusätzlich in Claude entfernen. Bereits übermittelte Chat-Inhalte werden dadurch nicht automatisch gelöscht.',
        ],
      },
      {
        title: 'Nutzung beenden',
        paragraphs: [
          'Du kannst die Nutzung jederzeit einstellen und dich im Profil über „Abmelden“ abmelden. Dadurch bleiben dein Konto und deine gespeicherten Einträge bestehen.',
          <>Eine vollständige Kontolöschung kannst du bei {contact} anfragen. Einzelne Buchungen, Budgets und Ziele kannst du in den jeweiligen Bearbeitungsansichten löschen. Weitere Informationen zur Datenlöschung findest du in der <a href="/privacy">Datenschutzerklärung</a>. Gesetzliche Rechte bleiben unberührt.</>,
        ],
      },
    ],
  },
};
