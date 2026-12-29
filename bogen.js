// Inhalt des Bogens, Wortlaut wie der Papierbogen.
// Wird hier etwas geändert: BOGEN_STAND anpassen. Alte Bögen behalten den Wortlaut, der unterschrieben wurde.
export const FASSUNG = '1.9.0';
export const BOGEN_STAND = '2026-12-29.6';
// Erst ab diesem Wortlaut stehen Kasse, Google Drive und Claude im Datenschutztext. Ältere Bögen werden nicht übergeben
export const KASSE_AB = '2026-12-29.3';

export const FRAGEN = [
  'Bist du schwanger oder stillst du?',
  'Hattest du schon einmal eine Thrombose, Lungenembolie oder Venenentzündung?',
  'Hast du eine Herzerkrankung (z. B. Herzschwäche, Herzrhythmusstörung) oder einen Herzschrittmacher?',
  'Hast du Bluthochdruck, der nicht gut eingestellt ist?',
  'Hast du aktuell eine Krebserkrankung oder bist du in Krebsbehandlung?',
  'Hast du eine Nieren- oder Lungenerkrankung (z. B. Wasser in der Lunge)?',
  'Hast du gerade Fieber, einen Infekt oder eine akute Entzündung (z. B. Wundrose oder entzündete Lymphbahnen)?',
  'Hast du offene Wunden, Hautausschlag oder Hauterkrankungen an Beinen, Bauch oder Armen?',
  'Hattest du in den letzten 6 Monaten eine Operation, einen Knochenbruch oder eine größere Verletzung?',
  'Hast du Diabetes mit Taubheitsgefühl oder Durchblutungsstörungen in den Beinen?',
  'Hast du stark ausgeprägte Krampfadern?',
  'Nimmst du blutverdünnende Medikamente?',
  'Bist du in ärztlicher Behandlung oder gibt es sonst etwas, das wir wissen sollten?',
];
export const FRAGE_MIT_TEXT = 12;                    // Index der Frage mit Freitext
export const FRAGE_SEITEN = [[0, 4], [4, 8], [8, 13]];

export const FESTER_AUSSCHLUSS = [5, 7, 8];            // Fragen-Nummern. Geräteanleitung: „darf nicht angewendet werden“, auch nicht nach Abklärung

export const WICHTIG = 'Bei „ja“ zu den Fragen 5, 7 oder 8 können wir die Anwendung nicht durchführen, solange das so ist. Bei jedem anderen „ja“ lass bitte vorher ärztlich abklären, ob die Anwendung für dich geeignet ist. Ohne diese Abklärung dürfen wir dann leider nicht starten.';

export const ERKLAERUNGEN = [
  { titel: 'Wahrheitsgemäß', text: 'Ich habe die Fragen wahrheitsgemäß beantwortet und sage vor dem nächsten Termin Bescheid, wenn sich etwas ändert.' },
  { titel: 'Wellness-Anwendung', text: 'Mir ist bekannt: Die Pressotherapie ist eine Wellness-Anwendung und keine medizinische Behandlung. Sie ersetzt keine ärztliche Untersuchung oder Therapie. Wenn ich mich während der Anwendung unwohl fühle, sage ich sofort Bescheid.' },
  { titel: 'Hygiene', text: 'Während der Anwendung trage ich eine saubere lange Leggings oder die Einweg-Hygienehose vom Studio.' },
  { titel: 'Datenschutz', text: 'Ich willige ein, dass das Sonnencenter Rheidt meine Angaben, auch die zu meiner Gesundheit, nur für die sichere Durchführung der Anwendung speichert. Die Gesundheitsangaben werden nicht weitergegeben. Der Bogen wird spätestens 3 Jahre nach meiner letzten Anwendung vernichtet, ohne Anwendung nach 6 Monaten. Name, Geburtsdatum und Kontaktdaten übernimmt das Studio zum Abrechnen auch in seine Kasse, die Gesundheitsangaben nicht. Ich kann die Einwilligung jederzeit widerrufen. Ohne diese Angaben ist die Anwendung leider nicht möglich.' },
];

export const DATENSCHUTZ_INFO = [
  ['Verantwortlich', 'Sascha Bodnar, Sonnencenter Rheidt, Marktstraße 33, 53859 Niederkassel, Telefon 02208 9337181, sonnencenter-rheidt@outlook.de'],
  ['Wofür', 'Nur damit wir die Anwendung sicher durchführen können: prüfen, ob etwas dagegen spricht, dich wiederfinden und deine Einstellungen beim nächsten Mal übernehmen. Name, Geburtsdatum, Telefon und E-Mail nutzen wir auch, um dich in unserer Kasse anzulegen und abzurechnen. Keine Werbung.'],
  ['Grundlage', 'Deine ausdrückliche Einwilligung (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO). Sie ist freiwillig. Für das Abrechnen in der Kasse: Vertrag mit dir (Art. 6 Abs. 1 lit. b DSGVO).'],
  ['Was', 'Deine Angaben in diesem Bogen mit Unterschrift sowie Datum, Einstellungen und Notizen zu deinen Terminen.'],
  ['Wo', 'Verschlüsselt auf dem Gerät im Studio und in einer verschlüsselten Sicherung. Zugriff hat nur das Studio-Team. Name, Geburtsdatum und Kontaktdaten stehen zusätzlich in unserem Kassensystem Speedy, deine Gesundheitsangaben nie. Auf dem Weg vom Tablet zum Studio-PC liegt diese Liste kurz verschlüsselt in unserem Google Drive. Beim Eintragen in die Kasse hilft uns der KI-Dienst Claude von Anthropic, er sieht dabei nur diese Kontaktdaten. Möchtest du eine Kopie per E-Mail, schicken wir dir den ganzen Bogen mit deinen Antworten zur Gesundheit als PDF, aber nur, wenn du das ankreuzt. Die Mail läuft unverschlüsselt über unseren E-Mail-Anbieter. Lieber auf Papier? Dann drucken wir dir die Kopie aus.'],
  ['Wie lange', 'Spätestens 3 Jahre nach deiner letzten Anwendung werden die Daten gelöscht. Kommt es zu keiner Anwendung, löschen wir sie nach 6 Monaten. Belege aus der Kasse müssen wir so lange aufheben, wie es das Gesetz verlangt.'],
  ['Deine Rechte', 'Du kannst jederzeit Auskunft, Berichtigung oder Löschung verlangen, die Verarbeitung einschränken lassen, deine Daten mitnehmen und deine Einwilligung für die Zukunft widerrufen. Sag uns einfach Bescheid. Beschweren kannst du dich bei der Landesbeauftragten für Datenschutz und Informationsfreiheit Nordrhein-Westfalen.'],
];

// Bedienfeld Pressmatic PM-24000DT:
// Programme A–F, „Pression“, „Zeit“, „Fir temp.“, „Augenmassage“. Wertebereiche sind nicht belegt, darum frei.
export const STANDARD_FELDER = [
  { id: 'programm', name: 'Programm', typ: 'auswahl', optionen: ['A', 'B', 'C', 'D', 'E', 'F'], aktiv: true },
  { id: 'druck', name: 'Druck (Pression)', typ: 'zahl', einheit: '', schritt: 1, aktiv: true },
  { id: 'zeit', name: 'Zeit', typ: 'zahl', einheit: 'Min.', schritt: 5, aktiv: true },
  { id: 'waerme', name: 'Wärme (Fir temp.)', typ: 'zahl', einheit: '', schritt: 1, aktiv: true },
  { id: 'augen', name: 'Augenmassage', typ: 'janein', aktiv: true },
];
export const ERSTER_VORSCHLAG = { programm: 'E', zeit: '30' };
// Nur die Bewegung, keine Wirkversprechen. Quelle: gedruckte Geräteanleitung. Die Set-Seite im Netz beschreibt die Programme anders, die Anleitung gilt.
export const PROGRAMM_KURZ = { A: 'Welle mit Halten', B: 'von oben nach unten', C: 'hoch und zurück', D: 'alle zugleich', E: 'sanfte Welle', F: 'milde Welle' };
export const PROGRAMM_INFO = [
  ['A', 'Kammern füllen sich einzeln von unten nach oben und halten die Luft. Intensiv.'],
  ['B', 'Kammern füllen sich von oben nach unten.'],
  ['C', 'von unten nach oben und wieder zurück. Sehr intensiv.'],
  ['D', 'alle Kammern gleichzeitig. Sehr intensiv.'],
  ['E', 'Welle I, sanft. Laut Anleitung für den ersten Termin.'],
  ['F', 'Welle II, milder. Für empfindliche Kunden, denen Programm A unangenehm ist.'],
];
