import SwiftUI
import SwiftData
import NotenbuchKern

// MARK: - Übernahme ins Notenbuch (gemeinsam für HeLP Desk und CSV)

struct ImportBericht {
    var neueLeistungen = 0
    var aktualisierteLeistungen = 0
    var eintraege = 0
    var neueSchueler = 0
    var nichtZugeordnet: [String] = []
    var ungueltig: [String] = []
}

enum Importeur {
    static func kandidaten(_ lg: Lerngruppe) -> [Namensabgleich.Kandidat] {
        lg.schuelerSortiert.map { .init(id: $0.id, vorname: $0.vorname, nachname: $0.nachname, externeID: $0.externeID) }
    }

    static func zuordnen(_ e: ImportEintrag, in lg: Lerngruppe) -> Schueler? {
        guard let id = Namensabgleich.finde(vorname: e.vorname, nachname: e.nachname, externeID: e.externeID, in: kandidaten(lg)) else { return nil }
        return lg.schuelerSortiert.first { $0.id == id }
    }

    /// Schreibt eine Bewertung als Leistung ins Notenbuch. Gleicher Titel + Quelle + Halbjahr → wird aktualisiert statt doppelt angelegt.
    static func uebernehmen(_ b: ImportBewertung, quelle: String, in lg: Lerngruppe, kategorie: Kategorie,
                            halbjahr: Int, neueSchuelerAnlegen: Bool, context: ModelContext, bericht: inout ImportBericht) {
        let regeln = lg.regeln
        let werte = b.eintraege.compactMap(\.wert)
        let allePunkte = b.maxPunkte != nil && werte.allSatisfy { if case .punkte = $0 { return true } else { return false } }
        let alleProzent = werte.allSatisfy { if case .prozent = $0 { return true } else { return false } }

        let art: Leistungsart = (allePunkte || (alleProzent && !werte.isEmpty)) ? .punkte : .note
        let maxPunkte: Double = allePunkte ? (b.maxPunkte ?? 0) : (alleProzent ? 100 : 0)

        let l: Leistung
        if let vorhanden = (lg.leistungen ?? []).first(where: { $0.quelle == quelle && $0.titel == b.titel && $0.halbjahr == halbjahr }) {
            l = vorhanden
            bericht.aktualisierteLeistungen += 1
        } else {
            l = Leistung(titel: b.titel, datum: b.datum ?? Date(), halbjahr: halbjahr, art: art)
            context.insert(l)
            l.lerngruppe = lg
            l.quelle = quelle
            bericht.neueLeistungen += 1
        }
        l.art = art
        l.maxPunkte = maxPunkte
        l.gewicht = b.gewicht > 0 ? b.gewicht : 1
        l.kategorie = kategorie
        if let d = b.datum { l.datum = d }
        if art == .punkte && l.schluesselDaten == nil {
            if let d = lg.standardSchluesselDaten { l.schluesselDaten = d } else { l.setzeSchluessel(.standard(fuer: regeln)) }
        }
        let schluessel = l.schluessel(regeln: regeln)

        for ie in b.eintraege {
            var s = zuordnen(ie, in: lg)
            if s == nil && neueSchuelerAnlegen {
                let neu = Schueler(vorname: ie.vorname, nachname: ie.nachname)
                neu.externeID = ie.externeID
                context.insert(neu)
                neu.lerngruppe = lg
                s = neu
                bericht.neueSchueler += 1
            }
            guard let s else { bericht.nichtZugeordnet.append(ie.anzeigename); continue }
            if s.externeID == nil, let ext = ie.externeID { s.externeID = ext }

            let e = l.eintragAnlegen(fuer: s, in: context)
            e.geaendert = Date()
            if let k = ie.kommentar, !k.isEmpty { e.kommentar = k }
            if ie.fehlt || ie.wert == nil {
                e.status = .fehlt; e.wert = nil; e.punkte = nil
                bericht.eintraege += 1
                continue
            }
            e.status = .gewertet
            switch (art, ie.wert!) {
            case (.punkte, .punkte(let p)): e.punkte = p
            case (.punkte, .prozent(let p)): e.punkte = p
            default:
                guard let w = umrechnen(ie.wert!, maxPunkte: b.maxPunkte, schluessel: schluessel, regeln: regeln) else {
                    bericht.ungueltig.append("\(ie.anzeigename) (\(b.titel))")
                    continue
                }
                e.wert = w
            }
            bericht.eintraege += 1
        }
    }
}

// MARK: - Vorschau für HeLP-Desk-Import

struct ImportVorschau: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let lerngruppe: Lerngruppe
    let paket: ImportPaket
    let halbjahr: Int

    @State private var auswahl: Set<UUID> = []
    @State private var kategorieID: UUID?
    @State private var neueKategorie = "Prozessnoten"
    @State private var hj = 1
    @State private var neueSchueler = false
    @State private var bericht: ImportBericht?

    private let neuMarke = UUID()

    var body: some View {
        NavigationStack {
            Form {
                if let skala = paket.skala, skala != lerngruppe.skalaRaw, skala != "prozent" {
                    Section {
                        Label("Die Datei ist in „\(skala)“, die Lerngruppe in „\(lerngruppe.skala.name)“. Werte werden als Text in die Skala der Lerngruppe übernommen – bitte prüfen.",
                              systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                    }
                }
                Section {
                    Picker("Kategorie", selection: $kategorieID) {
                        ForEach(lerngruppe.kategorienSortiert, id: \.id) { (k: Kategorie) in Text(k.name).tag(UUID?.some(k.id)) }
                        Text("Neue Kategorie …").tag(Optional(neuMarke))
                    }
                    if kategorieID == neuMarke { TextField("Name der neuen Kategorie", text: $neueKategorie) }
                    Picker("Halbjahr", selection: $hj) { Text("1. HJ").tag(1); Text("2. HJ").tag(2) }
                    Toggle("Unbekannte Namen als neue Schüler anlegen", isOn: $neueSchueler)
                } header: {
                    Text("Ziel")
                } footer: {
                    Text("Erneuter Import mit gleichem Titel aktualisiert die vorhandene Leistung, statt sie doppelt anzulegen.")
                }
                Section("Bewertungen aus \(paket.quelle)") {
                    ForEach(paket.bewertungen) { b in
                        let zugeordnet = b.eintraege.filter { Importeur.zuordnen($0, in: lerngruppe) != nil }.count
                        Toggle(isOn: Binding(get: { auswahl.contains(b.id) }, set: { an in
                            if an { auswahl.insert(b.id) } else { auswahl.remove(b.id) }
                        })) {
                            VStack(alignment: .leading) {
                                Text(b.titel)
                                Text("\(b.datum?.kurz ?? "ohne Datum") · \(b.eintraege.count) Einträge · \(zugeordnet) zugeordnet\(b.gewicht != 1 ? " · ×\(zahlText(b.gewicht))" : "")")
                                    .font(.caption).foregroundStyle(zugeordnet < b.eintraege.count ? .orange : .secondary)
                            }
                        }
                    }
                }
                let unbekannt = Set(paket.bewertungen.flatMap(\.eintraege).filter { Importeur.zuordnen($0, in: lerngruppe) == nil }.map(\.anzeigename))
                if !unbekannt.isEmpty {
                    Section("Nicht zugeordnet") {
                        ForEach(unbekannt.sorted(), id: \.self) { Text($0) }
                    }
                }
                if let b = bericht { BerichtSection(bericht: b) }
            }
            .formStyle(.grouped)
            .navigationTitle("Import: \(paket.quelle)")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(bericht == nil ? "Abbrechen" : "Schließen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Importieren", action: importieren).disabled(auswahl.isEmpty || kategorieID == nil || bericht != nil)
                }
            }
            .onAppear {
                hj = paket.bewertungen.compactMap(\.halbjahr).first ?? halbjahr
                auswahl = Set(paket.bewertungen.map(\.id))
                let gewuenscht = paket.bewertungen.compactMap(\.kategorie).first
                if let g = gewuenscht {
                    if let k = lerngruppe.kategorienSortiert.first(where: { Namensabgleich.normalisiert($0.name) == Namensabgleich.normalisiert(g) }) {
                        kategorieID = k.id
                    } else {
                        kategorieID = neuMarke
                        neueKategorie = g
                    }
                } else {
                    kategorieID = lerngruppe.kategorienSortiert.last?.id
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 520, minHeight: 560)
        #endif
    }

    private func importieren() {
        var kategorie = lerngruppe.kategorienSortiert.first { $0.id == kategorieID }
        if kategorieID == neuMarke {
            let k = Kategorie(name: neueKategorie, gewicht: 20, sortierung: (lerngruppe.kategorien ?? []).count)
            context.insert(k)
            k.lerngruppe = lerngruppe
            kategorie = k
        }
        guard let kategorie else { return }
        var b = ImportBericht()
        for bew in paket.bewertungen where auswahl.contains(bew.id) {
            Importeur.uebernehmen(bew, quelle: paket.quelle, in: lerngruppe, kategorie: kategorie, halbjahr: bew.halbjahr ?? hj,
                                  neueSchuelerAnlegen: neueSchueler, context: context, bericht: &b)
        }
        bericht = b
    }
}

struct BerichtSection: View {
    let bericht: ImportBericht
    var body: some View {
        Section("Ergebnis") {
            Label("\(bericht.neueLeistungen) neu, \(bericht.aktualisierteLeistungen) aktualisiert, \(bericht.eintraege) Einträge übernommen",
                  systemImage: "checkmark.circle.fill").foregroundStyle(.green)
            if bericht.neueSchueler > 0 { Text("\(bericht.neueSchueler) Schüler neu angelegt") }
            if !bericht.nichtZugeordnet.isEmpty {
                Text("Nicht übernommen (unbekannt): \(Set(bericht.nichtZugeordnet).sorted().joined(separator: ", "))").foregroundStyle(.orange)
            }
            if !bericht.ungueltig.isEmpty {
                Text("Ungültige Werte: \(bericht.ungueltig.joined(separator: ", "))").foregroundStyle(.red)
            }
        }
    }
}

// MARK: - CSV / Correcto

struct CSVImportView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let lerngruppe: Lerngruppe
    let tabelle: CSVTabelle
    let dateiname: String
    let halbjahr: Int

    @State private var z = CSVImport.Zuordnung()
    @State private var titel = ""
    @State private var maxPunkte: Double?
    @State private var kategorieID: UUID?
    @State private var hj = 1
    @State private var bericht: ImportBericht?

    var body: some View {
        let bewertung = CSVImport.zuBewertung(tabelle, zuordnung: z, titel: titel, maxPunkte: maxPunkte)
        NavigationStack {
            Form {
                Section {
                    TextField("Titel der Leistung", text: $titel)
                    Picker("Kategorie", selection: $kategorieID) {
                        ForEach(lerngruppe.kategorienSortiert, id: \.id) { (k: Kategorie) in Text(k.name).tag(UUID?.some(k.id)) }
                    }
                    Picker("Halbjahr", selection: $hj) { Text("1. HJ").tag(1); Text("2. HJ").tag(2) }
                    if z.punkte != nil {
                        LabeledContent("Gesamtpunkte") { ZahlFeld(titel: "nötig für Punkte", wert: $maxPunkte) }
                    }
                } header: {
                    Text("Leistung")
                } footer: {
                    Text("Für Exporte aus Correcto: Datei als CSV exportieren und hier öffnen. Die Spalten werden nach Überschrift erkannt; prüfe die Zuordnung unten.")
                }
                Section("Spalten") {
                    spalte("Vorname", $z.vorname)
                    spalte("Nachname", $z.nachname)
                    spalte("Ganzer Name", $z.name)
                    spalte("Punkte", $z.punkte)
                    spalte("Note", $z.note)
                    spalte("Prozent", $z.prozent)
                }
                Section("Vorschau (\(bewertung.eintraege.count) Zeilen)") {
                    ForEach(bewertung.eintraege.prefix(40)) { e in
                        HStack {
                            Image(systemName: Importeur.zuordnen(e, in: lerngruppe) != nil ? "checkmark.circle.fill" : "questionmark.circle")
                                .foregroundStyle(Importeur.zuordnen(e, in: lerngruppe) != nil ? .green : .orange)
                            Text(e.anzeigename)
                            Spacer()
                            Text(beschreibung(e.wert)).foregroundStyle(.secondary)
                        }
                    }
                }
                if let b = bericht { BerichtSection(bericht: b) }
            }
            .formStyle(.grouped)
            .navigationTitle("Import: \(dateiname)")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(bericht == nil ? "Abbrechen" : "Schließen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Importieren") {
                        guard let k = lerngruppe.kategorienSortiert.first(where: { $0.id == kategorieID }) else { return }
                        var b = ImportBericht()
                        Importeur.uebernehmen(bewertung, quelle: "Correcto/CSV", in: lerngruppe, kategorie: k, halbjahr: hj,
                                              neueSchuelerAnlegen: false, context: context, bericht: &b)
                        bericht = b
                    }
                    .disabled(titel.isEmpty || kategorieID == nil || bericht != nil || (z.punkte != nil && (maxPunkte ?? 0) <= 0))
                }
            }
            .onAppear {
                z = CSVImport.vorschlag(fuer: tabelle.kopf)
                titel = dateiname
                hj = halbjahr
                kategorieID = lerngruppe.kategorienSortiert.first?.id
            }
        }
        #if os(macOS)
        .frame(minWidth: 520, minHeight: 600)
        #endif
    }

    private func spalte(_ titel: String, _ wert: Binding<Int?>) -> some View {
        Picker(titel, selection: wert) {
            Text("—").tag(Int?.none)
            ForEach(tabelle.kopf.indices, id: \.self) { i in Text(tabelle.kopf[i]).tag(Optional(i)) }
        }
    }

    private func beschreibung(_ w: Rohwert?) -> String {
        switch w {
        case .note(let t): return "Note \(t)"
        case .punkte(let p): return "\(zahlText(p)) P"
        case .prozent(let p): return "\(zahlText(p)) %"
        case nil: return "fehlt"
        }
    }
}
