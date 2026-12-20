import Foundation

/// Erstellt die „Was steht noch an?“-Übersicht bis zum Notenschluss.
public enum Notenschlussplaner {

    public struct LeistungInfo: Sendable {
        public var titel: String
        public var datum: Date?
        public var geplant: Bool
        /// Schüler-IDs, die noch keinen Eintrag haben (weder Note noch „fehlt“).
        public var ohneEintrag: [UUID]
        /// Schüler-IDs mit Status „fehlt“ – Nachschreiber.
        public var fehlend: [UUID]

        public init(titel: String, datum: Date?, geplant: Bool, ohneEintrag: [UUID], fehlend: [UUID]) {
            self.titel = titel
            self.datum = datum
            self.geplant = geplant
            self.ohneEintrag = ohneEintrag
            self.fehlend = fehlend
        }
    }

    public enum Dringlichkeit: Int, Sendable, Comparable {
        case info, bald, dringend, verpasst
        public static func < (a: Self, b: Self) -> Bool { a.rawValue < b.rawValue }
    }

    public struct Punkt: Sendable, Identifiable {
        public var id = UUID()
        public var text: String
        public var dringlichkeit: Dringlichkeit
    }

    public static func tageBis(_ datum: Date, heute: Date, kalender: Calendar = .current) -> Int {
        kalender.dateComponents([.day], from: kalender.startOfDay(for: heute), to: kalender.startOfDay(for: datum)).day ?? 0
    }

    public static func uebersicht(notenschluss: Date?, heute: Date, leistungen: [LeistungInfo],
                                  schuelerNamen: [UUID: String], kategorienOhneNote: [String] = [],
                                  kalender: Calendar = .current) -> [Punkt] {
        var punkte: [Punkt] = []
        var tage: Int?
        if let ns = notenschluss {
            let t = tageBis(ns, heute: heute, kalender: kalender)
            tage = t
            let d: Dringlichkeit = t < 0 ? .verpasst : (t <= 7 ? .dringend : (t <= 21 ? .bald : .info))
            let text = t < 0 ? "Notenschluss war vor \(-t) Tagen." : (t == 0 ? "Heute ist Notenschluss." : "Noch \(t) Tage bis Notenschluss.")
            punkte.append(Punkt(text: text, dringlichkeit: d))
        } else {
            punkte.append(Punkt(text: "Kein Notenschluss eingetragen.", dringlichkeit: .info))
        }

        for l in leistungen {
            if l.geplant {
                if let datum = l.datum, let ns = notenschluss, datum > ns {
                    punkte.append(Punkt(text: "„\(l.titel)“ ist nach dem Notenschluss geplant.", dringlichkeit: .dringend))
                } else if let datum = l.datum {
                    let f = DateFormatter(); f.locale = Locale(identifier: "de_DE"); f.dateFormat = "dd.MM."
                    let d: Dringlichkeit = (tage ?? 99) <= 7 ? .dringend : .bald
                    punkte.append(Punkt(text: "Geplant: „\(l.titel)“ am \(f.string(from: datum))", dringlichkeit: d))
                } else {
                    punkte.append(Punkt(text: "Geplant ohne Datum: „\(l.titel)“.", dringlichkeit: .bald))
                }
                continue
            }
            if !l.ohneEintrag.isEmpty {
                let namen = l.ohneEintrag.compactMap { schuelerNamen[$0] }.sorted()
                punkte.append(Punkt(text: "„\(l.titel)“: \(namen.count) ohne Eintrag (\(namen.joined(separator: ", "))).",
                                    dringlichkeit: (tage ?? 99) <= 7 ? .dringend : .bald))
            }
            if !l.fehlend.isEmpty {
                let namen = l.fehlend.compactMap { schuelerNamen[$0] }.sorted()
                punkte.append(Punkt(text: "Nachschreiben „\(l.titel)“: \(namen.joined(separator: ", ")).",
                                    dringlichkeit: (tage ?? 99) <= 14 ? .dringend : .bald))
            }
        }
        for k in kategorienOhneNote {
            punkte.append(Punkt(text: "In „\(k)“ gibt es noch keine Note.", dringlichkeit: (tage ?? 99) <= 14 ? .dringend : .bald))
        }
        return punkte
    }
}
