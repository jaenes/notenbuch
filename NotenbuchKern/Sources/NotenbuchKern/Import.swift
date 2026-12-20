import Foundation

// MARK: - Gemeinsames Importformat

/// Ein Rohwert, wie er aus einer fremden Quelle kommt – wird erst beim Übernehmen umgerechnet.
public enum Rohwert: Equatable, Sendable {
    /// Note/Punkte direkt in der Skala, als Text („2+“, „2,3“, „11“).
    case note(String)
    /// Erreichte Punkte; Gesamtpunkte stehen an der Bewertung.
    case punkte(Double)
    /// Prozent 0–100; wird über den Notenschlüssel umgerechnet.
    case prozent(Double)
}

public struct ImportEintrag: Sendable, Identifiable {
    public var id = UUID()
    public var externeID: String?
    public var vorname: String
    public var nachname: String
    public var wert: Rohwert?
    public var fehlt: Bool
    public var kommentar: String?

    public var anzeigename: String { "\(vorname) \(nachname)".trimmingCharacters(in: .whitespaces) }
}

public struct ImportBewertung: Sendable, Identifiable {
    public var id = UUID()
    public var titel: String
    public var datum: Date?
    public var kategorie: String?
    public var gewicht: Double
    public var halbjahr: Int?
    public var maxPunkte: Double?
    public var eintraege: [ImportEintrag]
}

public struct ImportPaket: Sendable {
    public var quelle: String
    public var skala: String?
    public var bewertungen: [ImportBewertung]
}

/// Wandelt einen Rohwert in einen Wert der Zielskala um.
public func umrechnen(_ roh: Rohwert, maxPunkte: Double?, schluessel: Notenschluessel, regeln: Rechenregeln) -> Double? {
    switch roh {
    case .note(let text):
        return Notenformat.parse(text, regeln: regeln)
    case .punkte(let p):
        guard let max = maxPunkte, max > 0 else { return nil }
        return schluessel.wert(erreicht: p, von: max)
    case .prozent(let p):
        return schluessel.wert(erreicht: p, von: 100)
    }
}

// MARK: - Namensabgleich

public enum Namensabgleich {
    public static func normalisiert(_ s: String) -> String {
        s.replacingOccurrences(of: "ß", with: "ss")
            .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "de_DE"))
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
    }

    public struct Kandidat: Sendable {
        public var id: UUID
        public var vorname: String
        public var nachname: String
        public var externeID: String?
        public init(id: UUID, vorname: String, nachname: String, externeID: String? = nil) {
            self.id = id; self.vorname = vorname; self.nachname = nachname; self.externeID = externeID
        }
    }

    /// Findet den passenden Schüler. Gibt nil zurück, wenn es keinen oder mehrere gleich gute Treffer gibt.
    public static func finde(vorname: String, nachname: String, externeID: String?, in kandidaten: [Kandidat]) -> UUID? {
        if let ext = externeID, !ext.isEmpty {
            let treffer = kandidaten.filter { $0.externeID == ext }
            if treffer.count == 1 { return treffer[0].id }
        }
        let gesucht = normalisiert("\(vorname) \(nachname)")
        let gesuchtWoerter = Set(gesucht.split(separator: " "))
        guard !gesuchtWoerter.isEmpty else { return nil }

        // 1. exakt „Vorname Nachname“ oder „Nachname Vorname“
        let exakt = kandidaten.filter {
            normalisiert("\($0.vorname) \($0.nachname)") == gesucht || normalisiert("\($0.nachname) \($0.vorname)") == gesucht
        }
        if exakt.count == 1 { return exakt[0].id }
        if exakt.count > 1 { return nil }

        // 2. gleiche Wortmenge (z. B. „Muster, Anna“ in einer Spalte)
        let menge = kandidaten.filter { Set(normalisiert("\($0.vorname) \($0.nachname)").split(separator: " ")) == gesuchtWoerter }
        if menge.count == 1 { return menge[0].id }
        return nil
    }
}

// MARK: - HeLP Desk (Prozessnoten)

/// Format siehe Docs/HeLP-Desk-Prozessnoten.md
public enum HelpDeskImport {
    public static let formatKennung = "help-desk/prozessnoten"

    struct Datei: Decodable {
        var format: String
        var version: Int
        var skala: String?
        var schueler: [Schueler]?
        var bewertungen: [Bewertung]
    }
    struct Schueler: Decodable {
        var id: String
        var vorname: String
        var nachname: String
    }
    struct Bewertung: Decodable {
        var titel: String
        var datum: String?
        var kategorie: String?
        var gewicht: Double?
        var halbjahr: Int?
        var maxPunkte: Double?
        var noten: [Note]
    }
    struct Note: Decodable {
        var schuelerId: String?
        var vorname: String?
        var nachname: String?
        var note: TextOderZahl?
        var punkte: Double?
        var prozent: Double?
        var fehlt: Bool?
        var kommentar: String?
    }
    struct TextOderZahl: Decodable {
        var text: String
        init(from decoder: Decoder) throws {
            let c = try decoder.singleValueContainer()
            if let s = try? c.decode(String.self) { text = s }
            else { text = String(try c.decode(Double.self)) }
        }
    }

    public enum Fehler: LocalizedError {
        case falschesFormat(String)
        case unbekannterSchueler(String)
        public var errorDescription: String? {
            switch self {
            case .falschesFormat(let f): return "Unbekanntes Format „\(f)“. Erwartet wird „\(HelpDeskImport.formatKennung)“."
            case .unbekannterSchueler(let id): return "Schüler-ID „\(id)“ steht nicht in der Schülerliste der Datei."
            }
        }
    }

    public static func lese(_ data: Data) throws -> ImportPaket {
        let datei = try JSONDecoder().decode(Datei.self, from: data)
        guard datei.format == formatKennung else { throw Fehler.falschesFormat(datei.format) }
        let schueler = Dictionary((datei.schueler ?? []).map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let tag = DateFormatter()
        tag.locale = Locale(identifier: "en_US_POSIX")
        tag.dateFormat = "yyyy-MM-dd"
        let iso = ISO8601DateFormatter()

        let bewertungen = try datei.bewertungen.map { b -> ImportBewertung in
            let eintraege = try b.noten.map { n -> ImportEintrag in
                var vorname = n.vorname ?? ""
                var nachname = n.nachname ?? ""
                if let id = n.schuelerId, vorname.isEmpty && nachname.isEmpty {
                    guard let s = schueler[id] else { throw Fehler.unbekannterSchueler(id) }
                    vorname = s.vorname; nachname = s.nachname
                }
                var wert: Rohwert?
                if let t = n.note { wert = .note(t.text) }
                else if let p = n.punkte { wert = .punkte(p) }
                else if let p = n.prozent { wert = .prozent(p) }
                return ImportEintrag(externeID: n.schuelerId, vorname: vorname, nachname: nachname,
                                     wert: wert, fehlt: n.fehlt ?? false, kommentar: n.kommentar)
            }
            let datum = b.datum.flatMap { tag.date(from: String($0.prefix(10))) ?? iso.date(from: $0) }
            return ImportBewertung(titel: b.titel, datum: datum, kategorie: b.kategorie, gewicht: b.gewicht ?? 1,
                                   halbjahr: b.halbjahr, maxPunkte: b.maxPunkte, eintraege: eintraege)
        }
        return ImportPaket(quelle: "HeLP Desk", skala: datei.skala, bewertungen: bewertungen)
    }
}

// MARK: - CSV (z. B. Export aus Correcto)

public struct CSVTabelle: Sendable {
    public var kopf: [String]
    public var zeilen: [[String]]
}

public enum CSVImport {
    /// Liest CSV mit Komma, Semikolon oder Tab (wird erkannt), Anführungszeichen und BOM.
    public static func lese(_ text: String) -> CSVTabelle {
        var t = text
        if t.hasPrefix("\u{FEFF}") { t.removeFirst() }
        let ersteZeile = t.split(whereSeparator: \.isNewline).first.map(String.init) ?? ""
        let kandidaten: [Character] = [";", ",", "\t"]
        let trenner = kandidaten.max { a, b in
            ersteZeile.filter { $0 == a }.count < ersteZeile.filter { $0 == b }.count
        } ?? ";"

        var zeilen: [[String]] = []
        var zeile: [String] = []
        var feld = ""
        var inAnfuehrung = false
        var i = t.startIndex
        while i < t.endIndex {
            let c = t[i]
            if inAnfuehrung {
                if c == "\"" {
                    let n = t.index(after: i)
                    if n < t.endIndex && t[n] == "\"" { feld.append("\""); i = n }
                    else { inAnfuehrung = false }
                } else { feld.append(c) }
            } else if c == "\"" {
                inAnfuehrung = true
            } else if c == trenner {
                zeile.append(feld); feld = ""
            } else if c == "\n" || c == "\r" || c == "\r\n" {
                zeile.append(feld); feld = ""
                if !zeile.allSatisfy({ $0.trimmingCharacters(in: .whitespaces).isEmpty }) { zeilen.append(zeile) }
                zeile = []
            } else {
                feld.append(c)
            }
            i = t.index(after: i)
        }
        zeile.append(feld)
        if !zeile.allSatisfy({ $0.trimmingCharacters(in: .whitespaces).isEmpty }) { zeilen.append(zeile) }
        let trimmed = zeilen.map { $0.map { $0.trimmingCharacters(in: .whitespaces) } }
        return CSVTabelle(kopf: trimmed.first ?? [], zeilen: Array(trimmed.dropFirst()))
    }

    public struct Zuordnung: Equatable, Sendable {
        public var vorname: Int?
        public var nachname: Int?
        /// Eine Spalte mit vollem Namen („Muster, Anna“ oder „Anna Muster“).
        public var name: Int?
        public var punkte: Int?
        public var note: Int?
        public var prozent: Int?
        public init(vorname: Int? = nil, nachname: Int? = nil, name: Int? = nil, punkte: Int? = nil, note: Int? = nil, prozent: Int? = nil) {
            self.vorname = vorname; self.nachname = nachname; self.name = name
            self.punkte = punkte; self.note = note; self.prozent = prozent
        }
    }

    /// Rät die Spalten anhand üblicher Überschriften.
    public static func vorschlag(fuer kopf: [String]) -> Zuordnung {
        func finde(_ woerter: [String]) -> Int? {
            kopf.firstIndex { k in
                let n = Namensabgleich.normalisiert(k)
                return woerter.contains { n == $0 || n.hasPrefix($0 + " ") }
            }
        }
        var z = Zuordnung()
        z.vorname = finde(["vorname", "first name", "firstname"])
        z.nachname = finde(["nachname", "familienname", "last name", "lastname", "surname"])
        if z.vorname == nil || z.nachname == nil { z.name = finde(["name", "schuler", "schueler", "schuler in", "student"]) }
        z.punkte = finde(["punkte", "erreichte punkte", "punktzahl", "points", "score", "be"])
        z.note = finde(["note", "grade", "notenpunkte"])
        z.prozent = finde(["prozent", "percent", "%"])
        return z
    }

    public static func zuBewertung(_ tabelle: CSVTabelle, zuordnung z: Zuordnung, titel: String, maxPunkte: Double?) -> ImportBewertung {
        func zelle(_ zeile: [String], _ idx: Int?) -> String? {
            guard let idx, idx < zeile.count else { return nil }
            let v = zeile[idx]
            return v.isEmpty ? nil : v
        }
        func zahl(_ s: String?) -> Double? {
            guard let s else { return nil }
            return Double(s.replacingOccurrences(of: "%", with: "").replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces))
        }
        let eintraege = tabelle.zeilen.compactMap { zeile -> ImportEintrag? in
            var vorname = zelle(zeile, z.vorname) ?? ""
            var nachname = zelle(zeile, z.nachname) ?? ""
            if vorname.isEmpty && nachname.isEmpty, let voll = zelle(zeile, z.name) {
                if voll.contains(",") {
                    let teile = voll.split(separator: ",", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
                    nachname = teile[0]; vorname = teile.count > 1 ? teile[1] : ""
                } else {
                    var woerter = voll.split(separator: " ").map(String.init)
                    nachname = woerter.popLast() ?? ""
                    vorname = woerter.joined(separator: " ")
                }
            }
            guard !(vorname.isEmpty && nachname.isEmpty) else { return nil }
            var wert: Rohwert?
            if let p = zahl(zelle(zeile, z.punkte)) { wert = .punkte(p) }
            else if let n = zelle(zeile, z.note) { wert = .note(n) }
            else if let p = zahl(zelle(zeile, z.prozent)) { wert = .prozent(p) }
            return ImportEintrag(vorname: vorname, nachname: nachname, wert: wert, fehlt: wert == nil, kommentar: nil)
        }
        return ImportBewertung(titel: titel, datum: Date(), kategorie: nil, gewicht: 1, halbjahr: nil,
                               maxPunkte: maxPunkte, eintraege: eintraege)
    }
}
