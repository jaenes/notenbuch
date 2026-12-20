import Foundation

/// Ordnet erreichte Punkte einer Note zu. Jede Stufe gilt ab einem Mindest-Prozentsatz.
public struct Notenschluessel: Codable, Equatable, Sendable {
    public struct Stufe: Codable, Equatable, Sendable, Identifiable {
        public var id: UUID
        /// Wert in der Skala der Lerngruppe (z. B. 1,75 für 2+ oder 11 Punkte).
        public var wert: Double
        /// Ab diesem Prozentsatz (einschließlich) gibt es diese Stufe.
        public var abProzent: Double

        public init(id: UUID = UUID(), wert: Double, abProzent: Double) {
            self.id = id
            self.wert = wert
            self.abProzent = abProzent
        }
    }

    public var stufen: [Stufe]

    public init(stufen: [Stufe]) {
        self.stufen = stufen
    }

    /// Stufen nach Prozent absteigend – die beste zuerst.
    public var sortiert: [Stufe] { stufen.sorted { $0.abProzent > $1.abProzent } }

    /// Rechnet erreichte Punkte in eine Note um.
    /// Der Vergleich erfolgt exakt (erreicht·100 ≥ Grenze·Gesamt), damit 42,5 von 50 bei 85 % wirklich 85 % sind.
    public func wert(erreicht: Double, von gesamt: Double) -> Double? {
        guard gesamt > 0, erreicht >= 0 else { return nil }
        let erreichtGekappt = min(erreicht, gesamt)
        for stufe in sortiert where erreichtGekappt * 100 + epsilon >= stufe.abProzent * gesamt {
            return stufe.wert
        }
        return sortiert.last?.wert
    }

    /// Mindestpunktzahl je Stufe – praktisch für die Anzeige unter einer Klassenarbeit.
    public func mindestpunkte(gesamt: Double, schrittweite: Double = 0.5) -> [(wert: Double, abPunkte: Double)] {
        sortiert.map { stufe in
            let exakt = stufe.abProzent * gesamt / 100
            let gerundet = (exakt / schrittweite - epsilon).rounded(.up) * schrittweite
            return (stufe.wert, max(0, gerundet))
        }
    }

    // MARK: Vorlagen

    public static func standard(fuer regeln: Rechenregeln, mitTendenzen: Bool = true) -> Notenschluessel {
        switch regeln.skala {
        case .punkte15:
            // Übliche Abitur-Tabelle
            let grenzen: [Double] = [95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 33, 27, 20, 0]
            return Notenschluessel(stufen: grenzen.enumerated().map { i, p in
                Stufe(wert: Double(15 - i), abProzent: p)
            })
        case .note1bis6:
            // Ganze Noten: 1 ab 85 %, 2 ab 70 %, 3 ab 55 %, 4 ab 40 %, 5 ab 20 %
            let ganz: [(Int, Double, Double)] = [(1, 85, 100), (2, 70, 85), (3, 55, 70), (4, 40, 55), (5, 20, 40)]
            var stufen: [Stufe] = []
            for (note, von, bis) in ganz {
                if mitTendenzen {
                    let drittel = (bis - von) / 3
                    stufen.append(Stufe(wert: Double(note) - regeln.tendenz, abProzent: (von + 2 * drittel).rounded()))
                    stufen.append(Stufe(wert: Double(note), abProzent: (von + drittel).rounded()))
                    stufen.append(Stufe(wert: Double(note) + regeln.tendenz, abProzent: von))
                } else {
                    stufen.append(Stufe(wert: Double(note), abProzent: von))
                }
            }
            stufen.append(Stufe(wert: 6, abProzent: 0))
            return Notenschluessel(stufen: stufen)
        }
    }
}
