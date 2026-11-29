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
          'Gespeichert werden deine eingegebenen Buchungen mit Beträgen, Bezeichnungen, Kategorien, Terminen, Wiederholungen und Erledigungsstatus, gegebenenfalls Beschreibungen, Tags und Zuordnungen, außerdem Budgets, Sparziele, manuell eingetragene Kontostände und Einstellungen. Unter „Personen & Bereiche“ kannst du Namen von Personen, Tieren oder Firmenbereichen ohne eigenes Benutzerkonto anlegen, etwa von Kindern, und Posten zuordnen. Unter „Zu klären“ werden offene Punkte mit Notiz und optionalem Datum gespeichert. Für die Firma kannst du Posten und Bankumsätze Projekten zuordnen und Privatentnahmen mit Betrag, Datum und Notiz festhalten. Unter „Kontoverlauf importieren“ kannst du Kontoauszüge als CSV-Datei hochladen. Gespeichert werden je Buchung Konto, Datum, Betrag, Empfänger oder Auftraggeber, Verwendungszweck und die automatische Einordnung. Daraus entsteht die Jahresübersicht. Die Datei selbst wird nicht gespeichert. Unter „Schulden & Raten“ werden Gläubiger, Aktenzeichen, Rate, Laufzeit, Schlussrate sowie bei Ratenkonten der offene Saldo und die monatlichen Kosten gespeichert. Für die Steuer- und SVS-Schätzung speichert Financebaby deine Angaben zu steuerpflichtigem Lohn, einbehaltener Lohnsteuer, Familienbonus Plus und Rücklagenquote. Für den Monatsabschluss wird gespeichert, welche Schritte du für einen Monat abgehakt hast und wann du ihn abgeschlossen hast. Beim Prüfen von Buchungen wird festgehalten, wann eine Buchung als geprüft markiert wurde. Lege dort nur ab, was du für die Haushaltsplanung brauchst. Finanzangaben und die Teilnahme an einem gemeinsamen Haushalt sind freiwillig. Ohne entsprechende Angaben sind Übersichten und Prognosen nur eingeschränkt nutzbar.',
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
          'Im Profil kannst du freiwillig ein Bankkonto verbinden. Dafür nutzt Financebaby den Kontoinformationsdienst von Enable Banking (Enable Banking Oy, Finnland). Du meldest dich direkt bei deiner Bank an und erteilst dort eine Freigabe nur zum Lesen. Financebaby erhält dein Bank-Passwort nicht und kann keine Zahlungen auslösen.',
          'Abgerufen und in der Datenbank gespeichert werden: der Name der Bank, die Bezeichnung jedes freigegebenen Kontos, die letzten vier Stellen der IBAN, die Währung, der aktuelle Kontostand sowie die Umsätze der letzten 90 Tage und alle folgenden Umsätze mit Buchungsdatum, Betrag, Währung, Name des Zahlungsempfängers oder Auftraggebers, Verwendungszweck und Buchungsstatus. Außerdem speichert Financebaby eine Kennung der Freigabe, ihr Ablaufdatum und den Zeitpunkt des letzten Abrufs.',
          'Daten werden abgerufen, wenn du die Freigabe abschließt, wenn du „Jetzt aktualisieren“ antippst und automatisch beim Öffnen der App, wenn der letzte Abruf mehr als sechs Stunden zurückliegt. Die Freigabe gilt höchstens 180 Tage oder kürzer, wenn deine Bank weniger erlaubt. Danach musst du sie neu erteilen. Financebaby gleicht die Umsätze mit deinen geplanten Posten ab und markiert passende Posten als bezahlt. Die Summe der Kontostände in Euro, die du im Profil zum Mitzählen eingeschaltet hast, wird als Kontostand übernommen. Die übrigen Umsätze ordnet Financebaby automatisch ein, zum Beispiel einem Budget, als Umbuchung zwischen eigenen Konten oder als Ausgabe einer Kategorie. Grundlage sind eingebaute Regeln, etwa für Supermärkte oder Tankstellen, und Zuordnungen, die du oder Claude als Regel speichern. Eine gespeicherte Regel enthält ein Muster aus dem Empfängernamen und die gewählte Zuordnung. Was nicht eindeutig ist, erscheint unter „Nicht zugeordnet“. Dort kannst du es zuordnen oder ignorieren.',
          'Verbindest du ein Konto in einem gemeinsamen Haushalt, sehen die berechtigten Haushaltsmitglieder die Konten, Kontostände und Umsätze dieser Verbindung. Trennen kann sie nur die Person, die sie eingerichtet hat.',
          'Du kannst die Verbindung jederzeit im Profil unter „Bankkonten“ trennen. Dabei beendet Financebaby die Freigabe bei Enable Banking und löscht die gespeicherten Konten, Kontostände und abgerufenen Umsätze dieser Verbindung. Posten, die du übernommen hast oder die als bezahlt markiert wurden, bleiben als deine eigenen Einträge erhalten. Ohne Trennung werden die Bankdaten wie deine übrigen Finanzdaten für die Dauer der Nutzung gespeichert. Du kannst die Freigabe auch direkt bei deiner Bank widerrufen.',
          <>Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO, da du die Bankanbindung selbst anforderst. Enable Banking verarbeitet die Daten als lizenzierter Kontoinformationsdienst. Mehr dazu findest du in den <a href="https://enablebanking.com/privacy">Datenschutzhinweisen von Enable Banking</a>.</>,
        ],
      },
      {
        title: 'Optionale Verbindung mit Claude',
        paragraphs: [
          'Du kannst Financebaby im Profil mit deiner Claude-App von Anthropic verbinden. Die Verbindung wird über eine separate OAuth-Freigabe autorisiert. Wenn Claude die freigegebenen Werkzeuge verwendet, erhält der Dienst die jeweiligen Ergebnisse: zum Beispiel Buchungstitel, Beträge, Termine, Finanzübersichten, Budgets, Kontostände, Ziele, berechnete Szenarien und den Spielraum, außerdem die Punkte unter „Zu klären“ samt deinen Antworten und, wenn Claude Bankumsätze einordnet, deren Datum, Betrag, Empfänger und Verwendungszweck, jeweils innerhalb deiner Zugriffsrechte. Auch geteilte Haushaltsdaten können darin enthalten sein. Die normale Finanzverwaltung funktioniert ohne diese Verbindung.',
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
          'Netlify stellt die Website und die Serverfunktion für die optionale Claude-Verbindung bereit. Supabase übernimmt die Datenbank, die Benutzeranmeldung, den Versand der Anmelde-E-Mails und die Serverfunktion für die Bankanbindung. Bei einer von dir verbundenen Bank erhält Enable Banking die für den Abruf nötigen Angaben, und deine Bank übermittelt die Kontodaten über Enable Banking an Financebaby. Berechtigte Haushaltsmitglieder erhalten Zugriff auf gemeinsame Daten. Bei einer von dir eingerichteten Claude-Verbindung und bei der Nutzung von „Frag dein Geld“ erhält Anthropic die oben beschriebenen Inhalte. Für Wartung und Support nutze ich Claude von Anthropic ebenfalls (siehe unten).',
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
        paragraphs: [
          'Die Bankanbindung ist freiwillig und liest Kontostände und Umsätze über Enable Banking. Zahlungen lassen sich über Financebaby nicht auslösen. Welche Banken verfügbar sind, hängt von Enable Banking und den Banken ab.',
          'Der automatische Abgleich mit geplanten Posten ist eine Hilfe und kann sich irren, zum Beispiel bei ähnlichen Beträgen. Prüfe abgehakte Posten und Kontostände bei Bedarf in deinem Online-Banking. Abrufe können durch Störungen bei Bank oder Dienstleister ausfallen oder verzögert sein.',
          'Du kannst die Verbindung jederzeit im Profil trennen. Die abgerufenen Bankdaten werden dann gelöscht, übernommene Posten bleiben erhalten.',
        ],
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
