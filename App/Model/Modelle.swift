import Foundation
import SwiftData
import NotenbuchKern

// Hinweis für iCloud (CloudKit): Alle Eigenschaften haben Standardwerte oder sind optional,
// alle Beziehungen sind optional und haben eine Gegenrichtung, keine Unique-Constraints.

@Model
final class Schuljahr {
    var id: UUID = UUID()
    var name: String = ""
    var beginn: Date = Date()
    var notenschlussHJ1: Date?
    var notenschlussHJ2: Date?
    @Relationship(deleteRule: .cascade, inverse: \Lerngruppe.schuljahr)
    var lerngruppen: [Lerngruppe]? = []

    init(name: String, beginn: Date = Date()) {
        self.name = name
        self.beginn = beginn
    }

    func notenschluss(_ halbjahr: Int) -> Date? { halbjahr == 1 ? notenschlussHJ1 : notenschlussHJ2 }
    var lerngruppenSortiert: [Lerngruppe] { (lerngruppen ?? []).sorted { $0.anzeigename.localizedStandardCompare($1.anzeigename) == .orderedAscending } }
}

@Model
final class Lerngruppe {
    var id: UUID = UUID()
    var name: String = ""
    var fach: String = ""
    var farbe: String = "blau"
    var skalaRaw: String = Notenskala.note1bis6.rawValue
    var tendenz: Double = 0.25
    var rundungsgrenze: Double = 0.5
    var leereKategorienUmverteilen: Bool = true
    /// Zeugnisnote im 2. Halbjahr aus beiden Halbjahren berechnen (Jahresnote).
    var jahresnoteAusBeidenHalbjahren: Bool = false
    var erstellt: Date = Date()
    /// Notenschlüssel, der für neue Punkte-Leistungen vorgeschlagen wird.
    var standardSchluesselDaten: Data?

    var schuljahr: Schuljahr?
    @Relationship(deleteRule: .cascade, inverse: \Schueler.lerngruppe) var schueler: [Schueler]? = []
    @Relationship(deleteRule: .cascade, inverse: \Kategorie.lerngruppe) var kategorien: [Kategorie]? = []
    @Relationship(deleteRule: .cascade, inverse: \Leistung.lerngruppe) var leistungen: [Leistung]? = []

    init(name: String, fach: String, skala: Notenskala) {
        self.name = name
        self.fach = fach
        self.skalaRaw = skala.rawValue
    }

    var anzeigename: String { fach.isEmpty ? name : "\(name) · \(fach)" }

    var skala: Notenskala {
        get { Notenskala(rawValue: skalaRaw) ?? .note1bis6 }
        set { skalaRaw = newValue.rawValue }
    }

    var regeln: Rechenregeln {
        Rechenregeln(skala: skala, tendenz: tendenz, rundungsgrenze: rundungsgrenze,
                     leereKategorienUmverteilen: leereKategorienUmverteilen)
    }

    var schuelerSortiert: [Schueler] {
        (schueler ?? []).sorted {
            let a = "\($0.nachname) \($0.vorname)", b = "\($1.nachname) \($1.vorname)"
            return a.localizedStandardCompare(b) == .orderedAscending
        }
    }

    var kategorienSortiert: [Kategorie] { (kategorien ?? []).sorted { ($0.sortierung, $0.name) < ($1.sortierung, $1.name) } }

    /// Leistungen, die für die Zeugnisnote dieses Halbjahres zählen.
    func leistungen(fuerZeugnis halbjahr: Int) -> [Leistung] {
        (leistungen ?? []).filter {
            $0.halbjahr == halbjahr || (halbjahr == 2 && jahresnoteAusBeidenHalbjahren && $0.halbjahr == 1)
        }
    }

    /// Leistungen, die in diesem Halbjahr eingetragen sind (für die Tabelle).
    func leistungen(imHalbjahr halbjahr: Int, kategorie: Kategorie? = nil) -> [Leistung] {
        (leistungen ?? [])
            .filter { $0.halbjahr == halbjahr && (kategorie == nil || $0.kategorie?.id == kategorie!.id) }
            .sorted { ($0.datum, $0.titel) < ($1.datum, $1.titel) }
    }

    /// Berechnet Schnitt und Zeugnisnote eines Schülers – die einzige Stelle, an der gerechnet wird.
    func ergebnis(fuer s: Schueler, halbjahr: Int) -> Ergebnis {
        let regeln = self.regeln
        let kats = kategorienSortiert.map { KategorieDaten(id: $0.id, name: $0.name, gewicht: $0.gewicht) }
        var daten: [EintragDaten] = []
        for l in leistungen(fuerZeugnis: halbjahr) where !l.geplant {
            guard let kat = l.kategorie, let e = l.eintrag(fuer: s) else { continue }
            daten.append(EintragDaten(leistungID: l.id, leistungTitel: l.titel, kategorieID: kat.id,
                                      gewicht: l.gewicht, status: e.status,
                                      berechneterWert: e.berechneterWert(regeln: regeln),
                                      ueberschreibung: e.ueberschreibung))
        }
        var ue = Ueberschreibungen()
        for u in s.ueberschreibungen ?? [] where u.halbjahr == halbjahr {
            if let k = u.kategorieID { ue.kategorien[k] = u.wert } else { ue.zeugnisnote = u.wert }
        }
        return Notenrechner.berechne(kategorien: kats, eintraege: daten, ueberschreibungen: ue, regeln: regeln)
    }
}

@Model
final class Schueler {
    var id: UUID = UUID()
    var vorname: String = ""
    var nachname: String = ""
    var externeID: String?
    var notiz: String = ""
    @Attribute(.externalStorage) var foto: Data?
    var lerngruppe: Lerngruppe?
    @Relationship(deleteRule: .cascade, inverse: \Eintrag.schueler) var eintraege: [Eintrag]? = []
    @Relationship(deleteRule: .cascade, inverse: \Ueberschreibung.schueler) var ueberschreibungen: [Ueberschreibung]? = []

    init(vorname: String, nachname: String) {
        self.vorname = vorname
        self.nachname = nachname
    }

    var name: String { "\(vorname) \(nachname)".trimmingCharacters(in: .whitespaces) }
    var initialen: String { "\(vorname.prefix(1))\(nachname.prefix(1))".uppercased() }

    func ueberschreibung(halbjahr: Int, kategorieID: UUID?) -> Ueberschreibung? {
        (ueberschreibungen ?? []).first { $0.halbjahr == halbjahr && $0.kategorieID == kategorieID }
    }
}

@Model
final class Kategorie {
    var id: UUID = UUID()
    var name: String = ""
    /// Relatives Gewicht, z. B. 50 / 50 oder 2 / 1.
    var gewicht: Double = 1
    var sortierung: Int = 0
    var lerngruppe: Lerngruppe?
    @Relationship(deleteRule: .nullify, inverse: \Leistung.kategorie) var leistungen: [Leistung]? = []

    init(name: String, gewicht: Double, sortierung: Int) {
        self.name = name
        self.gewicht = gewicht
        self.sortierung = sortierung
    }
}

enum Leistungsart: String, CaseIterable, Identifiable {
    case note, punkte
    var id: String { rawValue }
    var name: String { self == .note ? "Note" : "Punkte" }
}

@Model
final class Leistung {
    var id: UUID = UUID()
    var titel: String = ""
    var datum: Date = Date()
    var halbjahr: Int = 1
    var artRaw: String = Leistungsart.note.rawValue
    var maxPunkte: Double = 0
    /// Gewicht innerhalb der Kategorie.
    var gewicht: Double = 1
    /// Noch nicht geschrieben – erscheint in „Anstehend“, zählt nicht.
    var geplant: Bool = false
    var schluesselDaten: Data?
    var quelle: String = ""
    var notiz: String = ""
    var kategorie: Kategorie?
    var lerngruppe: Lerngruppe?
    @Relationship(deleteRule: .cascade, inverse: \Eintrag.leistung) var eintraege: [Eintrag]? = []

    init(titel: String, datum: Date, halbjahr: Int, art: Leistungsart) {
        self.titel = titel
        self.datum = datum
        self.halbjahr = halbjahr
        self.artRaw = art.rawValue
    }

    var art: Leistungsart {
        get { Leistungsart(rawValue: artRaw) ?? .note }
        set { artRaw = newValue.rawValue }
    }

    func schluessel(regeln: Rechenregeln) -> Notenschluessel {
        if let d = schluesselDaten, let s = try? JSONDecoder().decode(Notenschluessel.self, from: d) { return s }
        return Notenschluessel.standard(fuer: regeln)
    }

    func setzeSchluessel(_ s: Notenschluessel) {
        schluesselDaten = try? JSONEncoder().encode(s)
    }

    func eintrag(fuer s: Schueler) -> Eintrag? {
        (eintraege ?? []).first { $0.schueler?.id == s.id }
    }

    /// Holt den Eintrag oder legt ihn an.
    func eintragAnlegen(fuer s: Schueler, in context: ModelContext) -> Eintrag {
        if let e = eintrag(fuer: s) { return e }
        let e = Eintrag()
        context.insert(e)
        e.schueler = s
        e.leistung = self
        return e
    }

    /// Notenspiegel und Schnitt der Leistung.
    func klassenschnitt(regeln: Rechenregeln) -> Double? {
        let werte = (eintraege ?? []).filter { $0.status == .gewertet }.compactMap { $0.wirksamerWert(regeln: regeln) }
        guard !werte.isEmpty else { return nil }
        return werte.reduce(0, +) / Double(werte.count)
    }
}

@Model
final class Eintrag {
    var id: UUID = UUID()
    /// Direkt eingegebene Note bzw. Notenpunkte (bei Art „Note“).
    var wert: Double?
    /// Erreichte Punkte (bei Art „Punkte“).
    var punkte: Double?
    var statusRaw: String = Eintragsstatus.gewertet.rawValue
    /// Händisch gesetzte Note, ersetzt die berechnete.
    var ueberschreibung: Double?
    var kommentar: String = ""
    var geaendert: Date = Date()
    var schueler: Schueler?
    var leistung: Leistung?

    init() {}

    var status: Eintragsstatus {
        get { Eintragsstatus(rawValue: statusRaw) ?? .gewertet }
        set { statusRaw = newValue.rawValue }
    }

    func berechneterWert(regeln: Rechenregeln) -> Double? {
        guard let l = leistung else { return wert }
        switch l.art {
        case .note: return wert
        case .punkte:
            guard let p = punkte, l.maxPunkte > 0 else { return nil }
            return l.schluessel(regeln: regeln).wert(erreicht: p, von: l.maxPunkte)
        }
    }

    func wirksamerWert(regeln: Rechenregeln) -> Double? { ueberschreibung ?? berechneterWert(regeln: regeln) }

    var istLeer: Bool { status == .gewertet && wert == nil && punkte == nil && ueberschreibung == nil }
}

@Model
final class Ueberschreibung {
    var id: UUID = UUID()
    var halbjahr: Int = 1
    /// nil = Zeugnisnote, sonst Kategorienschnitt.
    var kategorieID: UUID?
    var wert: Double = 0
    var begruendung: String = ""
    var schueler: Schueler?

    init(halbjahr: Int, kategorieID: UUID?, wert: Double) {
        self.halbjahr = halbjahr
        self.kategorieID = kategorieID
        self.wert = wert
    }
}

enum Schema1 {
    static let modelle: [any PersistentModel.Type] = [
        Schuljahr.self, Lerngruppe.self, Schueler.self, Kategorie.self, Leistung.self, Eintrag.self, Ueberschreibung.self
    ]
}
