import Foundation

// Eingaben für den Rechner – reine Werte, unabhängig von der Datenbank.

public struct KategorieDaten: Sendable, Identifiable {
    public var id: UUID
    public var name: String
    /// Gewicht relativ zu den anderen Kategorien (z. B. 60 und 40, oder 2 und 1).
    public var gewicht: Double

    public init(id: UUID = UUID(), name: String, gewicht: Double) {
        self.id = id
        self.name = name
        self.gewicht = gewicht
    }
}

public enum Eintragsstatus: String, Codable, CaseIterable, Sendable {
    /// Wert zählt.
    case gewertet
    /// Fehlt entschuldigt / nicht teilgenommen – zählt nicht.
    case fehlt
    /// Bewusst nicht gewertet – zählt nicht.
    case nichtGewertet
}

public struct EintragDaten: Sendable {
    public var leistungID: UUID
    public var leistungTitel: String
    public var kategorieID: UUID
    /// Gewicht innerhalb der Kategorie (Standard 1).
    public var gewicht: Double
    public var status: Eintragsstatus
    /// Bereits in die Skala umgerechneter Wert (aus Note oder Punkten).
    public var berechneterWert: Double?
    /// Händisch gesetzter Wert, der den berechneten ersetzt.
    public var ueberschreibung: Double?

    public init(leistungID: UUID = UUID(), leistungTitel: String, kategorieID: UUID, gewicht: Double = 1,
                status: Eintragsstatus = .gewertet, berechneterWert: Double?, ueberschreibung: Double? = nil) {
        self.leistungID = leistungID
        self.leistungTitel = leistungTitel
        self.kategorieID = kategorieID
        self.gewicht = gewicht
        self.status = status
        self.berechneterWert = berechneterWert
        self.ueberschreibung = ueberschreibung
    }

    public var wirksamerWert: Double? { ueberschreibung ?? berechneterWert }
}

public struct Ueberschreibungen: Sendable {
    /// Kategorie-ID → händischer Kategorienschnitt
    public var kategorien: [UUID: Double]
    /// Händische Zeugnisnote
    public var zeugnisnote: Double?

    public init(kategorien: [UUID: Double] = [:], zeugnisnote: Double? = nil) {
        self.kategorien = kategorien
        self.zeugnisnote = zeugnisnote
    }
}

// Ergebnis – mit allem, was man zum Nachvollziehen braucht.

public struct KategorieErgebnis: Sendable, Identifiable {
    public var id: UUID
    public var name: String
    public var gewicht: Double
    /// Anteil am Endergebnis nach Umverteilung (0…1), nil wenn nicht berücksichtigt.
    public var wirksamerAnteil: Double?
    public var berechneterSchnitt: Double?
    public var ueberschreibung: Double?
    public var anzahlNoten: Int
    public var schnitt: Double? { ueberschreibung ?? berechneterSchnitt }
}

public struct Ergebnis: Sendable {
    public var kategorien: [KategorieErgebnis]
    /// Ungerundeter, gewichteter Gesamtschnitt.
    public var berechneterSchnitt: Double?
    /// Gerundete Zeugnisnote nach den Rundungsregeln.
    public var berechneteZeugnisnote: Double?
    public var ueberschriebeneZeugnisnote: Double?
    /// Schritt-für-Schritt-Erklärung in Klartext.
    public var rechenweg: [String]
    /// Hinweise wie „Kategorie Klassenarbeiten hat noch keine Note“.
    public var hinweise: [String]

    public var zeugnisnote: Double? { ueberschriebeneZeugnisnote ?? berechneteZeugnisnote }
}

public enum Notenrechner {

    /// Rundet einen Schnitt auf eine ganze Zeugnisnote bzw. ganze Punkte.
    public static func runden(_ schnitt: Double, regeln: Rechenregeln) -> Double {
        switch regeln.skala {
        case .note1bis6:
            let ganz = schnitt.rounded(.down)
            let rest = schnitt - ganz
            let ergebnis = rest + epsilon >= regeln.rundungsgrenze ? ganz + 1 : ganz
            return min(6, max(1, ergebnis))
        case .punkte15:
            // Höher ist besser: ab ,5 wird aufgerundet.
            let ganz = schnitt.rounded(.down)
            let ergebnis = schnitt - ganz + epsilon >= 0.5 ? ganz + 1 : ganz
            return min(15, max(0, ergebnis))
        }
    }

    public static func berechne(kategorien: [KategorieDaten],
                                eintraege: [EintragDaten],
                                ueberschreibungen: Ueberschreibungen = Ueberschreibungen(),
                                regeln: Rechenregeln) -> Ergebnis {
        let fmt = { (w: Double) in Notenformat.dezimal(w) }
        // Gewichte ohne überflüssige Nachkommastellen: 50 statt 50,00, 1,5 bleibt 1,5
        let g = { (w: Double) -> String in
            abs(w - w.rounded()) < epsilon ? String(Int(w.rounded())) : Notenformat.dezimal(w, stellen: 2)
        }
        var weg: [String] = []
        var hinweise: [String] = []
        var ergebnisse: [KategorieErgebnis] = []

        for kat in kategorien {
            let zaehlende = eintraege.filter {
                $0.kategorieID == kat.id && $0.status == .gewertet && $0.wirksamerWert != nil && $0.gewicht > 0
            }
            var schnitt: Double?
            if !zaehlende.isEmpty {
                let summeGewichte = zaehlende.reduce(0) { $0 + $1.gewicht }
                let summe = zaehlende.reduce(0) { $0 + $1.wirksamerWert! * $1.gewicht }
                schnitt = summe / summeGewichte
                let teile = zaehlende.map { e -> String in
                    let w = fmt(e.wirksamerWert!)
                    let marke = e.ueberschreibung != nil ? "*" : ""
                    return e.gewicht == 1 ? "\(w)\(marke)" : "\(w)\(marke)×\(g(e.gewicht))"
                }
                weg.append("\(kat.name): (\(teile.joined(separator: " + "))) ÷ \(g(summeGewichte)) = \(fmt(schnitt!))")
            } else {
                weg.append("\(kat.name): noch keine Note")
            }
            let ue = ueberschreibungen.kategorien[kat.id]
            if let ue {
                weg.append("\(kat.name): von Hand gesetzt auf \(fmt(ue))")
            }
            ergebnisse.append(KategorieErgebnis(id: kat.id, name: kat.name, gewicht: kat.gewicht,
                                                wirksamerAnteil: nil, berechneterSchnitt: schnitt,
                                                ueberschreibung: ue, anzahlNoten: zaehlende.count))
        }

        let mitSchnitt = ergebnisse.filter { $0.schnitt != nil && $0.gewicht > 0 }
        let leere = ergebnisse.filter { $0.schnitt == nil && $0.gewicht > 0 }
        for k in leere { hinweise.append("„\(k.name)“ hat noch keine Note.") }

        var gesamt: Double?
        if !mitSchnitt.isEmpty && (leere.isEmpty || regeln.leereKategorienUmverteilen) {
            let summeGewichte = mitSchnitt.reduce(0) { $0 + $1.gewicht }
            let summe = mitSchnitt.reduce(0) { $0 + $1.schnitt! * $1.gewicht }
            gesamt = summe / summeGewichte
            for i in ergebnisse.indices where ergebnisse[i].schnitt != nil && ergebnisse[i].gewicht > 0 {
                ergebnisse[i].wirksamerAnteil = ergebnisse[i].gewicht / summeGewichte
            }
            let teile = mitSchnitt.map { "\(fmt($0.schnitt!))×\(g($0.gewicht))" }
            weg.append("Gesamt: (\(teile.joined(separator: " + "))) ÷ \(g(summeGewichte)) = \(fmt(gesamt!))")
            if !leere.isEmpty {
                weg.append("Gewicht leerer Kategorien wurde auf die übrigen verteilt.")
            }
        } else if !leere.isEmpty && !mitSchnitt.isEmpty {
            weg.append("Gesamt: noch nicht berechenbar, weil Kategorien ohne Note sind (Umverteilung ist aus).")
        }

        var gerundet: Double?
        if let g = gesamt {
            gerundet = runden(g, regeln: regeln)
            switch regeln.skala {
            case .note1bis6:
                weg.append("Gerundet (ab ,\(Int((regeln.rundungsgrenze * 100).rounded())) schlechter): \(fmt(g)) → \(Int(gerundet!))")
            case .punkte15:
                weg.append("Gerundet (ab ,5 auf): \(fmt(g)) → \(Int(gerundet!)) Punkte")
            }
        }
        if let ue = ueberschreibungen.zeugnisnote {
            weg.append("Zeugnisnote von Hand gesetzt: \(Notenformat.anzeige(ue, regeln: regeln))")
        }

        return Ergebnis(kategorien: ergebnisse, berechneterSchnitt: gesamt, berechneteZeugnisnote: gerundet,
                        ueberschriebeneZeugnisnote: ueberschreibungen.zeugnisnote,
                        rechenweg: weg, hinweise: hinweise)
    }
}
