import SwiftUI
import SwiftData
import NotenbuchKern

/// Die Notentabelle: Schüler in Zeilen, Leistungen gruppiert nach Kategorie in Spalten,
/// dahinter Kategorienschnitte, Gesamtschnitt und Zeugnisnote. Die Namensspalte bleibt stehen.
struct NotenbuchTabelle: View {
    let lerngruppe: Lerngruppe
    let halbjahr: Int
    @Binding var blatt: Blatt?

    private let zeilenhoehe: CGFloat = 46
    private let kopfhoehe: CGFloat = 74
    private let zellbreite: CGFloat = 62
    #if os(iOS)
    @Environment(\.horizontalSizeClass) private var sizeClass
    private var namensbreite: CGFloat { sizeClass == .compact ? 120 : 190 }
    #else
    private let namensbreite: CGFloat = 200
    #endif

    private enum Spalte: Identifiable {
        case leistung(Leistung)
        case kategorie(Kategorie)
        case gesamt
        case zeugnis
        var id: String {
            switch self {
            case .leistung(let l): return "l\(l.id)"
            case .kategorie(let k): return "k\(k.id)"
            case .gesamt: return "g"
            case .zeugnis: return "z"
            }
        }
    }

    private var spalten: [Spalte] {
        var s: [Spalte] = []
        for k in lerngruppe.kategorienSortiert {
            s += lerngruppe.leistungen(imHalbjahr: halbjahr, kategorie: k).map { .leistung($0) }
            s.append(.kategorie(k))
        }
        let ohne = lerngruppe.leistungen(imHalbjahr: halbjahr).filter { $0.kategorie == nil }
        s += ohne.map { .leistung($0) }
        s += [.gesamt, .zeugnis]
        return s
    }

    var body: some View {
        let schueler = lerngruppe.schuelerSortiert
        let regeln = lerngruppe.regeln
        let ergebnisse = Dictionary(uniqueKeysWithValues: schueler.map { ($0.id, lerngruppe.ergebnis(fuer: $0, halbjahr: halbjahr)) })
        let spalten = self.spalten

        if schueler.isEmpty {
            ContentUnavailableView {
                Label("Noch keine Schüler", systemImage: "person.2")
            } actions: {
                Button("Schüler hinzufügen") { blatt = .neuerSchueler }.buttonStyle(.borderedProminent)
            }
        } else {
            ScrollView(.vertical) {
                HStack(alignment: .top, spacing: 0) {
                    // Feste Namensspalte
                    VStack(spacing: 0) {
                        Text("\(schueler.count) Schüler")
                            .font(.caption).foregroundStyle(.secondary)
                            .frame(width: namensbreite, height: kopfhoehe, alignment: .bottomLeading)
                            .padding(.leading, 12)
                        ForEach(schueler) { s in
                            Button { blatt = .schueler(s) } label: {
                                HStack(spacing: 8) {
                                    Avatar(schueler: s, groesse: 30)
                                    VStack(alignment: .leading, spacing: 0) {
                                        Text(s.nachname).font(.subheadline.weight(.semibold)).lineLimit(1)
                                        Text(s.vorname).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(.leading, 12)
                                .frame(width: namensbreite + 12, height: zeilenhoehe)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .background(zeilenfarbe(s, in: schueler))
                        }
                        fusszeileName
                    }
                    .background(.background)
                    .overlay(alignment: .trailing) { Divider() }

                    ScrollView(.horizontal) {
                        VStack(spacing: 0) {
                            HStack(spacing: 0) {
                                ForEach(spalten) { kopf($0, regeln: regeln) }
                            }
                            ForEach(schueler) { s in
                                HStack(spacing: 0) {
                                    ForEach(spalten) { sp in
                                        zelle(sp, schueler: s, ergebnis: ergebnisse[s.id]!, regeln: regeln)
                                    }
                                }
                                .background(zeilenfarbe(s, in: schueler))
                            }
                            HStack(spacing: 0) {
                                ForEach(spalten) { fuss($0, schueler: schueler, ergebnisse: ergebnisse, regeln: regeln) }
                            }
                        }
                    }
                }
            }
            .overlay {
                if lerngruppe.leistungen(imHalbjahr: halbjahr).isEmpty {
                    VStack {
                        Spacer()
                        Button {
                            blatt = .neueLeistung
                        } label: {
                            Label("Erste Leistung im \(halbjahr). Halbjahr anlegen", systemImage: "doc.badge.plus")
                        }
                        .buttonStyle(.borderedProminent)
                        .padding()
                    }
                }
            }
        }
    }

    private func zeilenfarbe(_ s: Schueler, in liste: [Schueler]) -> Color {
        (liste.firstIndex(of: s) ?? 0) % 2 == 1 ? Color.secondary.opacity(0.06) : Color.clear
    }

    private var fusszeileName: some View {
        Text("Klassenschnitt")
            .font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            .frame(width: namensbreite, height: 36, alignment: .leading)
            .padding(.leading, 12)
    }

    // MARK: Kopf

    @ViewBuilder
    private func kopf(_ sp: Spalte, regeln: Rechenregeln) -> some View {
        switch sp {
        case .leistung(let l):
            Button { blatt = .leistung(l) } label: {
                VStack(spacing: 2) {
                    Spacer(minLength: 0)
                    Text(l.titel).font(.caption.weight(.semibold)).lineLimit(2).multilineTextAlignment(.center)
                    Text(l.datum.formatted(.dateTime.day().month(.twoDigits))).font(.caption2).foregroundStyle(.secondary)
                    HStack(spacing: 3) {
                        if l.art == .punkte { Text("/\(zahlText(l.maxPunkte))") }
                        if l.gewicht != 1 { Text("×\(zahlText(l.gewicht))") }
                        if l.kategorie == nil { Image(systemName: "exclamationmark.triangle") }
                        if !l.quelle.isEmpty { Image(systemName: "arrow.down.doc") }
                    }
                    .font(.caption2).foregroundStyle(.secondary)
                }
                .padding(.horizontal, 3).padding(.bottom, 6)
                .frame(width: zellbreite + 8, height: kopfhoehe)
                .background(l.geplant ? Color.yellow.opacity(0.15) : Color.clear)
                .overlay(alignment: .top) {
                    if l.geplant { Text("geplant").font(.system(size: 9)).foregroundStyle(.orange).padding(.top, 2) }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        case .kategorie(let k):
            VStack(spacing: 2) {
                Spacer(minLength: 0)
                Text("Ø").font(.headline)
                Text(k.name).font(.caption2).lineLimit(2).multilineTextAlignment(.center)
                Text(anteil(k)).font(.caption2).foregroundStyle(.secondary)
            }
            .padding(.bottom, 6)
            .frame(width: zellbreite + 8, height: kopfhoehe)
            .background(Color.accentColor.opacity(0.08))
        case .gesamt:
            kopfText("Schnitt", unter: "ungerundet")
                .background(Color.accentColor.opacity(0.12))
        case .zeugnis:
            kopfText("Zeugnis", unter: "\(halbjahr). HJ")
                .background(Color.accentColor.opacity(0.18))
        }
    }

    private func kopfText(_ titel: String, unter: String) -> some View {
        VStack(spacing: 2) {
            Spacer(minLength: 0)
            Text(titel).font(.caption.weight(.bold))
            Text(unter).font(.caption2).foregroundStyle(.secondary)
        }
        .padding(.bottom, 6)
        .frame(width: zellbreite + 14, height: kopfhoehe)
    }

    private func anteil(_ k: Kategorie) -> String {
        let summe = lerngruppe.kategorienSortiert.reduce(0) { $0 + $1.gewicht }
        guard summe > 0 else { return "" }
        return "\(Int((k.gewicht / summe * 100).rounded())) %"
    }

    // MARK: Zellen

    @ViewBuilder
    private func zelle(_ sp: Spalte, schueler s: Schueler, ergebnis: Ergebnis, regeln: Rechenregeln) -> some View {
        switch sp {
        case .leistung(let l):
            let e = l.eintrag(fuer: s)
            Button { blatt = .eintrag(s, l) } label: {
                EintragZelle(eintrag: e, leistung: l, regeln: regeln)
                    .frame(width: zellbreite + 8, height: zeilenhoehe)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        case .kategorie(let k):
            let ke = ergebnis.kategorien.first { $0.id == k.id }
            Button { blatt = .schueler(s) } label: {
                NotenBadge(wert: ke?.schnitt, regeln: regeln, markiert: ke?.ueberschreibung != nil, dezimal: true)
                    .font(.callout)
                    .frame(width: zellbreite + 8, height: zeilenhoehe)
                    .background(Color.accentColor.opacity(0.08))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        case .gesamt:
            Button { blatt = .schueler(s) } label: {
                NotenBadge(wert: ergebnis.berechneterSchnitt, regeln: regeln, dezimal: true)
                    .frame(width: zellbreite + 14, height: zeilenhoehe)
                    .background(Color.accentColor.opacity(0.12))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        case .zeugnis:
            Button { blatt = .schueler(s) } label: {
                NotenBadge(wert: ergebnis.zeugnisnote, regeln: regeln, markiert: ergebnis.ueberschriebeneZeugnisnote != nil)
                    .font(.title3)
                    .frame(width: zellbreite + 14, height: zeilenhoehe)
                    .background(Color.accentColor.opacity(0.18))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    @ViewBuilder
    private func fuss(_ sp: Spalte, schueler: [Schueler], ergebnisse: [UUID: Ergebnis], regeln: Rechenregeln) -> some View {
        let breite = zellbreite + ({ if case .leistung = sp { return 8 } else if case .kategorie = sp { return 8 } else { return 14 } }())
        Group {
            switch sp {
            case .leistung(let l):
                NotenBadge(wert: l.klassenschnitt(regeln: regeln), regeln: regeln, dezimal: true)
            case .kategorie(let k):
                NotenBadge(wert: mittel(schueler.compactMap { s in ergebnisse[s.id]?.kategorien.first { $0.id == k.id }?.schnitt }),
                           regeln: regeln, dezimal: true)
            case .gesamt:
                NotenBadge(wert: mittel(schueler.compactMap { ergebnisse[$0.id]?.berechneterSchnitt }), regeln: regeln, dezimal: true)
            case .zeugnis:
                NotenBadge(wert: mittel(schueler.compactMap { ergebnisse[$0.id]?.zeugnisnote }), regeln: regeln, dezimal: true)
            }
        }
        .font(.caption)
        .frame(width: breite, height: 36)
        .overlay(alignment: .top) { Divider() }
    }

    private func mittel(_ w: [Double]) -> Double? { w.isEmpty ? nil : w.reduce(0, +) / Double(w.count) }
}

struct EintragZelle: View {
    let eintrag: Eintrag?
    let leistung: Leistung
    let regeln: Rechenregeln

    var body: some View {
        if let e = eintrag {
            switch e.status {
            case .fehlt:
                Text("fehlt").font(.caption2.weight(.medium)).foregroundStyle(.orange)
            case .nichtGewertet:
                Text("n. g.").font(.caption2).foregroundStyle(.secondary)
            case .gewertet:
                VStack(spacing: 0) {
                    NotenBadge(wert: e.wirksamerWert(regeln: regeln), regeln: regeln, markiert: e.ueberschreibung != nil)
                    if leistung.art == .punkte, let p = e.punkte {
                        Text("\(zahlText(p)) P").font(.system(size: 10)).foregroundStyle(.secondary)
                    }
                }
                .overlay(alignment: .topTrailing) {
                    if !e.kommentar.isEmpty {
                        Image(systemName: "text.bubble.fill").font(.system(size: 7)).foregroundStyle(.secondary).offset(x: 14, y: -2)
                    }
                }
            }
        } else {
            Text(leistung.geplant ? "" : "·").foregroundStyle(.tertiary)
        }
    }
}
