import Foundation

/// Die Skala, in der eine Lerngruppe bewertet wird.
/// Alle Rechnungen laufen in genau dieser Skala – es wird nie still zwischen Skalen umgerechnet.
public enum Notenskala: String, Codable, CaseIterable, Sendable, Identifiable {
    /// Noten 1–6, intern als Dezimalwert (1 = sehr gut). Tendenzen (2+, 2-) sind feste Abstände.
    case note1bis6
    /// Notenpunkte 0–15 (Oberstufe), höher = besser.
    case punkte15

    public var id: String { rawValue }

    public var name: String {
        switch self {
        case .note1bis6: return "Noten 1–6"
        case .punkte15: return "Punkte 0–15"
        }
    }

    /// true, wenn ein kleinerer Wert besser ist.
    public var kleinerIstBesser: Bool { self == .note1bis6 }

    public var minimum: Double { self == .note1bis6 ? 1 : 0 }
    public var maximum: Double { self == .note1bis6 ? 6 : 15 }
}

/// Einstellungen, die bestimmen, wie gerechnet wird. Alles explizit, nichts versteckt.
public struct Rechenregeln: Codable, Equatable, Sendable {
    public var skala: Notenskala
    /// Abstand einer Tendenz vom ganzen Wert: 0,25 → 2+ = 1,75 und 2- = 2,25; 0,33 → 2+ = 1,67.
    public var tendenz: Double
    /// Ab welchem Nachkommaanteil auf die schlechtere ganze Note gerundet wird (nur 1–6).
    /// 0,5 → 2,50 wird 3. 0,51 → 2,50 wird 2 („zugunsten des Schülers“).
    public var rundungsgrenze: Double
    /// Fehlt in einer Kategorie noch jede Note, wird deren Gewicht auf die übrigen verteilt.
    /// Ist das aus, gibt es keine Zeugnisnote, solange eine Kategorie leer ist.
    public var leereKategorienUmverteilen: Bool

    public init(skala: Notenskala = .note1bis6,
                tendenz: Double = 0.25,
                rundungsgrenze: Double = 0.5,
                leereKategorienUmverteilen: Bool = true) {
        self.skala = skala
        self.tendenz = tendenz
        self.rundungsgrenze = rundungsgrenze
        self.leereKategorienUmverteilen = leereKategorienUmverteilen
    }
}

/// Toleranz gegen Gleitkomma-Rauschen (2,4999999 soll als 2,5 gelten).
let epsilon = 1e-9

public enum Notenformat {
    /// Wandelt Eingaben wie "2+", "2-", "2", "2,3", "1-2", "1.7" bzw. "12" in einen Wert um.
    public static func parse(_ text: String, regeln: Rechenregeln) -> Double? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
        guard !t.isEmpty else { return nil }
        switch regeln.skala {
        case .punkte15:
            guard let v = Double(t), v >= 0, v <= 15 else { return nil }
            return v
        case .note1bis6:
            // Zwischennote "1-2" = 1,5
            let teile = t.split(separator: "-", omittingEmptySubsequences: false)
            if teile.count == 2, let a = Int(teile[0]), let b = Int(teile[1]), b == a + 1, (1...5).contains(a) {
                return Double(a) + 0.5
            }
            if t.hasSuffix("+"), let g = Int(t.dropLast()), (1...6).contains(g) {
                return Double(g) - regeln.tendenz
            }
            if t.hasSuffix("-"), let g = Int(t.dropLast()), (1...6).contains(g) {
                return Double(g) + regeln.tendenz
            }
            guard let v = Double(t) else { return nil }
            let minimum = 1 - regeln.tendenz
            guard v >= minimum - epsilon, v <= 6 + epsilon else { return nil }
            return v
        }
    }

    /// Zeigt einen Einzelwert an: wenn er genau einer Tendenznote entspricht, als "2+", sonst dezimal.
    public static func anzeige(_ wert: Double, regeln: Rechenregeln) -> String {
        switch regeln.skala {
        case .punkte15:
            if abs(wert - wert.rounded()) < epsilon { return String(Int(wert.rounded())) }
            return dezimal(wert)
        case .note1bis6:
            let ganz = wert.rounded()
            if abs(wert - ganz) < epsilon { return String(Int(ganz)) }
            if abs(wert - (ganz - regeln.tendenz)) < 1e-6 { return "\(Int(ganz))+" }
            if abs(wert - (ganz + regeln.tendenz)) < 1e-6 { return "\(Int(ganz))-" }
            let unten = wert.rounded(.down)
            if abs(wert - (unten + 0.5)) < epsilon { return "\(Int(unten))-\(Int(unten) + 1)" }
            return dezimal(wert)
        }
    }

    public static func dezimal(_ wert: Double, stellen: Int = 2) -> String {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.minimumFractionDigits = stellen
        f.maximumFractionDigits = stellen
        return f.string(from: NSNumber(value: wert)) ?? String(format: "%.\(stellen)f", wert)
    }

    /// Alle Werte, die als Schnelleingabe-Knöpfe angeboten werden.
    public static func schnellwerte(regeln: Rechenregeln) -> [Double] {
        switch regeln.skala {
        case .punkte15:
            return (0...15).reversed().map(Double.init)
        case .note1bis6:
            var werte: [Double] = []
            for g in 1...5 {
                werte += [Double(g) - regeln.tendenz, Double(g), Double(g) + regeln.tendenz]
            }
            werte.append(6)
            return werte
        }
    }
}
