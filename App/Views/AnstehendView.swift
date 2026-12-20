import SwiftUI
import SwiftData
import NotenbuchKern

extension Lerngruppe {
    /// Alle offenen Punkte bis zum Notenschluss dieses Halbjahres.
    func anstehend(halbjahr: Int, heute: Date = Date()) -> [Notenschlussplaner.Punkt] {
        let schueler = schuelerSortiert
        let infos = leistungen(imHalbjahr: halbjahr).map { l -> Notenschlussplaner.LeistungInfo in
            var ohne: [UUID] = []
            var fehlt: [UUID] = []
            for s in schueler {
                if let e = l.eintrag(fuer: s) {
                    if e.status == .fehlt { fehlt.append(s.id) }
                    else if e.status == .gewertet && e.wirksamerWert(regeln: regeln) == nil { ohne.append(s.id) }
                } else {
                    ohne.append(s.id)
                }
            }
            return .init(titel: l.titel, datum: l.datum, geplant: l.geplant, ohneEintrag: ohne, fehlend: fehlt)
        }
        let namen = Dictionary(uniqueKeysWithValues: schueler.map { ($0.id, $0.name) })
        let leereKategorien = kategorienSortiert.filter { k in
            k.gewicht > 0 && !leistungen(imHalbjahr: halbjahr, kategorie: k).contains { !$0.geplant }
        }.map(\.name)
        return Notenschlussplaner.uebersicht(notenschluss: schuljahr?.notenschluss(halbjahr), heute: heute,
                                             leistungen: infos, schuelerNamen: namen, kategorienOhneNote: leereKategorien)
    }
}

struct PunktZeile: View {
    let punkt: Notenschlussplaner.Punkt

    var body: some View {
        Label {
            Text(punkt.text)
        } icon: {
            switch punkt.dringlichkeit {
            case .verpasst: Image(systemName: "exclamationmark.octagon.fill").foregroundStyle(.red)
            case .dringend: Image(systemName: "exclamationmark.circle.fill").foregroundStyle(.orange)
            case .bald: Image(systemName: "clock").foregroundStyle(.yellow)
            case .info: Image(systemName: "info.circle").foregroundStyle(.secondary)
            }
        }
    }
}

struct AnstehendView: View {
    let lerngruppe: Lerngruppe
    let halbjahr: Int
    @Binding var blatt: Blatt?
    @State private var schuljahrBearbeiten = false

    var body: some View {
        let punkte = lerngruppe.anstehend(halbjahr: halbjahr)
        let geplant = lerngruppe.leistungen(imHalbjahr: halbjahr).filter(\.geplant)
        List {
            Section {
                if let ns = lerngruppe.schuljahr?.notenschluss(halbjahr) {
                    LabeledContent("Notenschluss \(halbjahr). Halbjahr", value: ns.formatted(date: .long, time: .omitted))
                }
                Button("Notenschluss eintragen/ändern") { schuljahrBearbeiten = true }
            }
            Section("Was noch ansteht") {
                ForEach(punkte) { PunktZeile(punkt: $0) }
            }
            if !geplant.isEmpty {
                Section("Geplante Leistungen") {
                    ForEach(geplant) { l in
                        Button { blatt = .leistung(l) } label: {
                            LabeledContent(l.titel, value: l.datum.kurz)
                        }
                    }
                }
            }
            Section {
                Button { blatt = .neueLeistung } label: { Label("Leistung planen", systemImage: "calendar.badge.plus") }
            }
        }
        .sheet(isPresented: $schuljahrBearbeiten) {
            if let sj = lerngruppe.schuljahr { SchuljahrFormular(schuljahr: sj) }
        }
    }
}

/// Startseite: alles, was in allen Lerngruppen des aktuellen Schuljahres ansteht.
struct GesamtAnstehendView: View {
    @Query(sort: \Schuljahr.beginn, order: .reverse) private var schuljahre: [Schuljahr]

    var body: some View {
        if let sj = schuljahre.first {
            let hj = aktuellesHalbjahr(sj)
            List {
                Section("Schuljahr \(sj.name)") {
                    if let ns = sj.notenschluss(hj) {
                        let tage = Notenschlussplaner.tageBis(ns, heute: Date())
                        VStack(alignment: .leading, spacing: 4) {
                            Text(tage >= 0 ? "\(tage)" : "–").font(.system(size: 48, weight: .bold, design: .rounded))
                            Text(tage >= 0 ? "Tage bis zum Notenschluss (\(hj). Halbjahr, \(ns.formatted(date: .abbreviated, time: .omitted)))"
                                           : "Notenschluss \(hj). Halbjahr ist vorbei")
                                .foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 6)
                    } else {
                        Text("Für das \(hj). Halbjahr ist kein Notenschluss eingetragen. Tippe in der Seitenleiste auf das Kalendersymbol beim Schuljahr.")
                            .foregroundStyle(.secondary)
                    }
                }
                ForEach(sj.lerngruppenSortiert) { lg in
                    let punkte = lg.anstehend(halbjahr: hj).filter { $0.dringlichkeit >= .bald && !$0.text.contains("Notenschluss") }
                    Section(lg.anzeigename) {
                        if punkte.isEmpty {
                            Label("Alles erledigt", systemImage: "checkmark.circle.fill").foregroundStyle(.green)
                        } else {
                            ForEach(punkte) { PunktZeile(punkt: $0) }
                        }
                    }
                }
            }
            .navigationTitle("Anstehend")
        } else {
            ContentUnavailableView("Willkommen", systemImage: "book.closed",
                                   description: Text("Lege links ein Schuljahr und deine Lerngruppen an."))
        }
    }

    private func aktuellesHalbjahr(_ sj: Schuljahr) -> Int {
        if let ns1 = sj.notenschlussHJ1 { return Date() > ns1.addingTimeInterval(14 * 86400) ? 2 : 1 }
        return (2...7).contains(Calendar.current.component(.month, from: Date())) ? 2 : 1
    }
}
