import SwiftUI
import SwiftData
import NotenbuchKern

// MARK: - Einzelnen Eintrag bearbeiten (Tipp auf eine Zelle)

struct EintragBlatt: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @State var schueler: Schueler
    let leistung: Leistung
    @State private var eintrag: Eintrag?

    private var lerngruppe: Lerngruppe? { leistung.lerngruppe }
    private var regeln: Rechenregeln { lerngruppe?.regeln ?? Rechenregeln() }

    var body: some View {
        NavigationStack {
            Form {
                if let e = eintrag {
                    EintragEditor(eintrag: e, leistung: leistung, regeln: regeln)
                }
            }
            .formStyle(.grouped)
            .navigationTitle(schueler.name)
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .principal) {
                    HStack {
                        Avatar(schueler: schueler, groesse: 26)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(schueler.name).font(.headline)
                            Text(leistung.titel).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
                ToolbarItem(placement: .cancellationAction) {
                    Button { wechseln(-1) } label: { Label("Vorherige", systemImage: "chevron.up") }
                        .disabled(nachbar(-1) == nil)
                }
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { aufraeumen(); dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button { wechseln(1) } label: { Label("Nächste", systemImage: "chevron.down") }
                        .disabled(nachbar(1) == nil)
                        .keyboardShortcut(.return, modifiers: .command)
                }
            }
            .onAppear { eintrag = leistung.eintragAnlegen(fuer: schueler, in: context) }
            .onDisappear { aufraeumen() }
        }
        #if os(macOS)
        .frame(minWidth: 440, minHeight: 560)
        #endif
    }

    private func nachbar(_ richtung: Int) -> Schueler? {
        guard let liste = lerngruppe?.schuelerSortiert, let i = liste.firstIndex(of: schueler) else { return nil }
        let j = i + richtung
        return liste.indices.contains(j) ? liste[j] : nil
    }

    private func wechseln(_ richtung: Int) {
        guard let n = nachbar(richtung) else { return }
        aufraeumen()
        schueler = n
        eintrag = leistung.eintragAnlegen(fuer: n, in: context)
    }

    /// Leere Einträge wieder entfernen, damit „ohne Eintrag“ in der Übersicht stimmt.
    private func aufraeumen() {
        if let e = eintrag, e.istLeer, e.kommentar.isEmpty, e.modelContext != nil {
            context.delete(e)
            eintrag = nil
        }
    }
}

/// Die Eingabefelder für einen Eintrag – genutzt im Blatt und im Schüler-Detail.
struct EintragEditor: View {
    @Bindable var eintrag: Eintrag
    let leistung: Leistung
    let regeln: Rechenregeln
    @State private var ueberschreiben = false

    var body: some View {
        Section {
            Picker("Status", selection: Binding(get: { eintrag.status }, set: { eintrag.status = $0; geaendert() })) {
                Text("Gewertet").tag(Eintragsstatus.gewertet)
                Text("Fehlt").tag(Eintragsstatus.fehlt)
                Text("Nicht gewertet").tag(Eintragsstatus.nichtGewertet)
            }
            .pickerStyle(.segmented)
        } footer: {
            if eintrag.status == .fehlt { Text("„Fehlt“ zählt nicht in den Schnitt und erscheint unter „Anstehend“ als Nachschreiber.") }
        }

        if eintrag.status == .gewertet {
            switch leistung.art {
            case .note:
                Section("Note") {
                    Schnellwahl(regeln: regeln, gewaehlt: eintrag.wert) { w in
                        eintrag.wert = (eintrag.wert.map { abs($0 - w) < 1e-6 } ?? false) ? nil : w
                        geaendert()
                    }
                    LabeledContent("Freie Eingabe") {
                        NotenFeld(titel: regeln.skala == .note1bis6 ? "z. B. 2,3" : "0–15",
                                  regeln: regeln, wert: Binding(get: { eintrag.wert }, set: { eintrag.wert = $0; geaendert() }))
                    }
                }
            case .punkte:
                Section {
                    LabeledContent("Erreichte Punkte") {
                        ZahlFeld(titel: "von \(zahlText(leistung.maxPunkte))",
                                 wert: Binding(get: { eintrag.punkte }, set: { eintrag.punkte = $0; geaendert() }))
                    }
                    LabeledContent("Berechnete Note") {
                        NotenBadge(wert: eintrag.berechneterWert(regeln: regeln), regeln: regeln)
                    }
                    if let p = eintrag.punkte, leistung.maxPunkte > 0 {
                        LabeledContent("Prozent", value: "\(Notenformat.dezimal(min(p, leistung.maxPunkte) / leistung.maxPunkte * 100, stellen: 1)) %")
                    }
                } header: {
                    Text("Punkte")
                } footer: {
                    if let p = eintrag.punkte, p > leistung.maxPunkte {
                        Text("Mehr Punkte als Gesamtpunkte – es wird mit \(zahlText(leistung.maxPunkte)) gerechnet.").foregroundStyle(.orange)
                    }
                }
            }

            Section {
                Toggle("Note von Hand überschreiben", isOn: $ueberschreiben)
                    .onChange(of: ueberschreiben) { _, an in
                        if !an { eintrag.ueberschreibung = nil; geaendert() }
                        else if eintrag.ueberschreibung == nil { eintrag.ueberschreibung = eintrag.berechneterWert(regeln: regeln) }
                    }
                if ueberschreiben {
                    Schnellwahl(regeln: regeln, gewaehlt: eintrag.ueberschreibung) { w in
                        eintrag.ueberschreibung = w; geaendert()
                    }
                }
            } footer: {
                Text("Die überschriebene Note zählt statt der berechneten und wird in der Tabelle mit ☝︎ markiert.")
            }
            .onAppear { ueberschreiben = eintrag.ueberschreibung != nil }
        }

        Section("Kommentar") {
            TextField("z. B. Beobachtung, Absprache …", text: Binding(get: { eintrag.kommentar }, set: { eintrag.kommentar = $0; geaendert() }), axis: .vertical)
                .lineLimit(2...5)
        }
    }

    private func geaendert() { eintrag.geaendert = Date() }
}

// MARK: - Leistung: alle Schüler auf einmal erfassen

struct LeistungDetail: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Bindable var leistung: Leistung
    @State private var bearbeiten = false
    @State private var loeschenFragen = false

    private var regeln: Rechenregeln { leistung.lerngruppe?.regeln ?? Rechenregeln() }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Kategorie", value: leistung.kategorie?.name ?? "– keine (zählt nicht!) –")
                    LabeledContent("Datum", value: leistung.datum.kurz)
                    LabeledContent("Gewicht in der Kategorie", value: "×\(zahlText(leistung.gewicht))")
                    if leistung.art == .punkte { LabeledContent("Gesamtpunkte", value: zahlText(leistung.maxPunkte)) }
                    if let s = leistung.klassenschnitt(regeln: regeln) {
                        LabeledContent("Klassenschnitt") { NotenBadge(wert: s, regeln: regeln, dezimal: true) }
                    }
                    if !leistung.quelle.isEmpty { LabeledContent("Importiert aus", value: leistung.quelle) }
                    if leistung.geplant {
                        Button("Als geschrieben markieren") { leistung.geplant = false }
                    }
                }
                if !leistung.geplant {
                    Notenspiegel(leistung: leistung, regeln: regeln)
                }
                Section {
                    ForEach(leistung.lerngruppe?.schuelerSortiert ?? []) { s in
                        ErfassungsZeile(schueler: s, leistung: leistung, regeln: regeln)
                    }
                } header: {
                    Text(leistung.art == .punkte ? "Punkte erfassen" : "Noten erfassen")
                } footer: {
                    Text(leistung.art == .punkte
                         ? "Erreichte Punkte eintippen, die Note wird über den Notenschlüssel berechnet. „f“ = fehlt."
                         : "Eingabe wie „2+“, „2-“, „2,3“, „1-2“ bzw. Notenpunkte. „f“ = fehlt.")
                }
                if leistung.art == .punkte {
                    Section("Notenschlüssel") {
                        ForEach(leistung.schluessel(regeln: regeln).mindestpunkte(gesamt: leistung.maxPunkte), id: \.wert) { stufe in
                            LabeledContent {
                                Text("ab \(zahlText(stufe.abPunkte)) P")
                            } label: {
                                NotenBadge(wert: stufe.wert, regeln: regeln)
                            }
                        }
                    }
                }
                Section {
                    Button("Leistung löschen", role: .destructive) { loeschenFragen = true }
                }
            }
            .formStyle(.grouped)
            .navigationTitle(leistung.titel)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Bearbeiten") { bearbeiten = true } }
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
            .sheet(isPresented: $bearbeiten) {
                if let lg = leistung.lerngruppe {
                    LeistungFormular(lerngruppe: lg, leistung: leistung, halbjahr: leistung.halbjahr)
                }
            }
            .confirmationDialog("„\(leistung.titel)“ mit allen Noten löschen?", isPresented: $loeschenFragen, titleVisibility: .visible) {
                Button("Löschen", role: .destructive) {
                    context.delete(leistung)
                    dismiss()
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 480, minHeight: 600)
        #endif
    }
}

/// Eine Zeile zum schnellen Eintippen (Note oder Punkte).
struct ErfassungsZeile: View {
    @Environment(\.modelContext) private var context
    let schueler: Schueler
    let leistung: Leistung
    let regeln: Rechenregeln
    @State private var text = ""
    @FocusState private var fokus: Bool

    var body: some View {
        let e = leistung.eintrag(fuer: schueler)
        HStack {
            Avatar(schueler: schueler, groesse: 28)
            Text(schueler.name).lineLimit(1)
            Spacer()
            if let e, e.status == .gewertet, leistung.art == .punkte {
                NotenBadge(wert: e.wirksamerWert(regeln: regeln), regeln: regeln, markiert: e.ueberschreibung != nil)
                    .frame(minWidth: 34)
            }
            TextField(leistung.art == .punkte ? "Punkte" : "Note", text: $text)
                .focused($fokus)
                .multilineTextAlignment(.trailing)
                .frame(width: 80)
                .foregroundStyle(gueltig ? Color.primary : Color.red)
                #if os(iOS)
                .keyboardType(.numbersAndPunctuation)
                #endif
                .allesMarkierenBeiFokus()
                .onSubmit(uebernehmen)
                .onChange(of: fokus) { _, f in if !f { uebernehmen() } }
        }
        .onAppear { text = anzeigetext(e) }
    }

    private var gueltig: Bool {
        let t = text.trimmingCharacters(in: .whitespaces).lowercased()
        if t.isEmpty || t == "f" || t == "ng" { return true }
        return leistung.art == .punkte ? zahl(t) != nil : Notenformat.parse(t, regeln: regeln) != nil
    }

    private func anzeigetext(_ e: Eintrag?) -> String {
        guard let e else { return "" }
        switch e.status {
        case .fehlt: return "f"
        case .nichtGewertet: return "ng"
        case .gewertet:
            return leistung.art == .punkte ? zahlText(e.punkte) : (e.wert.map { Notenformat.anzeige($0, regeln: regeln) } ?? "")
        }
    }

    private func uebernehmen() {
        let t = text.trimmingCharacters(in: .whitespaces).lowercased()
        guard gueltig else { return }
        if t.isEmpty {
            if let e = leistung.eintrag(fuer: schueler), e.kommentar.isEmpty, e.ueberschreibung == nil { context.delete(e) }
            else if let e = leistung.eintrag(fuer: schueler) { e.wert = nil; e.punkte = nil; e.status = .gewertet }
            return
        }
        let e = leistung.eintragAnlegen(fuer: schueler, in: context)
        e.geaendert = Date()
        switch t {
        case "f": e.status = .fehlt
        case "ng": e.status = .nichtGewertet
        default:
            e.status = .gewertet
            if leistung.art == .punkte { e.punkte = zahl(t) } else { e.wert = Notenformat.parse(t, regeln: regeln) }
        }
    }
}

struct Notenspiegel: View {
    let leistung: Leistung
    let regeln: Rechenregeln

    var body: some View {
        let werte = (leistung.eintraege ?? []).filter { $0.status == .gewertet }.compactMap { $0.wirksamerWert(regeln: regeln) }
        let stufen: [(String, Int)] = {
            switch regeln.skala {
            case .note1bis6:
                return (1...6).map { g in (String(g), werte.filter { Int(Notenrechner.runden($0, regeln: Rechenregeln(rundungsgrenze: 0.5))) == g }.count) }
            case .punkte15:
                let baender = [(13, 15, "15–13"), (10, 12, "12–10"), (7, 9, "9–7"), (4, 6, "6–4"), (1, 3, "3–1"), (0, 0, "0")]
                return baender.map { b in (b.2, werte.filter { Int($0.rounded()) >= b.0 && Int($0.rounded()) <= b.1 }.count) }
            }
        }()
        let maxAnzahl = max(1, stufen.map(\.1).max() ?? 1)
        Section("Notenspiegel (\(werte.count) Noten)") {
            HStack(alignment: .bottom, spacing: 10) {
                ForEach(stufen, id: \.0) { s in
                    VStack(spacing: 4) {
                        Text("\(s.1)").font(.caption.monospacedDigit())
                        RoundedRectangle(cornerRadius: 4)
                            .fill(Color.accentColor.opacity(0.7))
                            .frame(height: max(3, CGFloat(s.1) / CGFloat(maxAnzahl) * 70))
                        Text(s.0).font(.caption2).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
            .frame(height: 110)
        }
    }
}

// MARK: - Leistung anlegen / bearbeiten

struct LeistungFormular: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let lerngruppe: Lerngruppe
    let leistung: Leistung?
    let halbjahr: Int

    @State private var titel = ""
    @State private var datum = Date()
    @State private var hj = 1
    @State private var kategorieID: UUID?
    @State private var art = Leistungsart.note
    @State private var maxPunkte: Double? = nil
    @State private var gewicht: Double = 1
    @State private var geplant = false
    @State private var notiz = ""
    @State private var schluessel = Notenschluessel(stufen: [])
    @State private var alsStandard = false

    private var regeln: Rechenregeln { lerngruppe.regeln }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Titel, z. B. 1. Klassenarbeit", text: $titel)
                    DatePicker("Datum", selection: $datum, displayedComponents: .date)
                    Picker("Halbjahr", selection: $hj) { Text("1. Halbjahr").tag(1); Text("2. Halbjahr").tag(2) }
                    Picker("Kategorie", selection: $kategorieID) {
                        ForEach(lerngruppe.kategorienSortiert, id: \.id) { (k: Kategorie) in Text(k.name).tag(UUID?.some(k.id)) }
                    }
                    Toggle("Noch nicht geschrieben (geplant)", isOn: $geplant)
                }
                Section {
                    Picker("Bewertung", selection: $art) {
                        ForEach(Leistungsart.allCases) { Text($0.name).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    if art == .punkte {
                        LabeledContent("Gesamtpunkte") { ZahlFeld(titel: "z. B. 48", wert: $maxPunkte) }
                    }
                    LabeledContent("Gewicht in der Kategorie") { ZahlFeld(titel: "1", wert: $gewicht.optional) }
                } footer: {
                    Text(art == .punkte
                         ? "Du trägst je Schüler die erreichten Punkte ein, die Note ergibt sich aus dem Notenschlüssel."
                         : "Gewicht 2 zählt doppelt so viel wie eine Leistung mit Gewicht 1 in derselben Kategorie.")
                }
                if art == .punkte {
                    Section {
                        NavigationLink {
                            NotenschluesselEditor(schluessel: $schluessel, regeln: regeln, maxPunkte: maxPunkte ?? 0)
                        } label: {
                            LabeledContent("Notenschlüssel", value: schluesselBeschreibung)
                        }
                        Toggle("Als Standard dieser Lerngruppe merken", isOn: $alsStandard)
                    }
                }
                Section("Notiz") {
                    TextField("Thema, Hinweise …", text: $notiz, axis: .vertical).lineLimit(1...4)
                }
            }
            .formStyle(.grouped)
            .navigationTitle(leistung == nil ? "Neue Leistung" : "Leistung bearbeiten")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") { sichern() }.disabled(!gueltig)
                }
            }
            .onAppear(perform: laden)
        }
        #if os(macOS)
        .frame(minWidth: 460, minHeight: 560)
        #endif
    }

    private var gueltig: Bool {
        !titel.trimmingCharacters(in: .whitespaces).isEmpty && kategorieID != nil && gewicht > 0
            && (art == .note || (maxPunkte ?? 0) > 0)
    }

    private var schluesselBeschreibung: String {
        let sortiert = schluessel.sortiert
        guard let beste = sortiert.first else { return "" }
        // „bestanden“: schlechteste Stufe, die noch ausreichend (≤ 4,x bzw. ≥ 5 Punkte) ist
        let bestehen = sortiert.last { regeln.skala == .note1bis6 ? $0.wert < 4.5 : $0.wert >= 5 }
        return "beste ab \(zahlText(beste.abProzent)) %, ausreichend ab \(zahlText(bestehen?.abProzent ?? 0)) %"
    }

    private func laden() {
        hj = halbjahr
        if let l = leistung {
            titel = l.titel; datum = l.datum; hj = l.halbjahr; kategorieID = l.kategorie?.id
            art = l.art; maxPunkte = l.maxPunkte > 0 ? l.maxPunkte : nil; gewicht = l.gewicht
            geplant = l.geplant; notiz = l.notiz
            schluessel = l.schluessel(regeln: regeln)
        } else {
            kategorieID = lerngruppe.kategorienSortiert.first?.id
            if let d = lerngruppe.standardSchluesselDaten, let s = try? JSONDecoder().decode(Notenschluessel.self, from: d) {
                schluessel = s
            } else {
                schluessel = Notenschluessel.standard(fuer: regeln)
            }
        }
    }

    private func sichern() {
        let l = leistung ?? {
            let neu = Leistung(titel: titel, datum: datum, halbjahr: hj, art: art)
            context.insert(neu)
            neu.lerngruppe = lerngruppe
            return neu
        }()
        l.titel = titel.trimmingCharacters(in: .whitespaces)
        l.datum = datum
        l.halbjahr = hj
        l.art = art
        l.maxPunkte = maxPunkte ?? 0
        l.gewicht = gewicht
        l.geplant = geplant
        l.notiz = notiz
        l.kategorie = lerngruppe.kategorienSortiert.first { $0.id == kategorieID }
        if art == .punkte {
            l.setzeSchluessel(schluessel)
            if alsStandard { lerngruppe.standardSchluesselDaten = try? JSONEncoder().encode(schluessel) }
        }
        dismiss()
    }
}

// MARK: - Notenschlüssel-Editor

struct NotenschluesselEditor: View {
    @Binding var schluessel: Notenschluessel
    let regeln: Rechenregeln
    let maxPunkte: Double

    var body: some View {
        Form {
            Section {
                Menu("Vorlage laden") {
                    if regeln.skala == .note1bis6 {
                        Button("Standard mit Tendenzen (1 ab 85 %, 4 ab 40 %)") { schluessel = .standard(fuer: regeln, mitTendenzen: true) }
                        Button("Standard ganze Noten") { schluessel = .standard(fuer: regeln, mitTendenzen: false) }
                        Button("Streng (1 ab 92 %, 4 ab 50 %)") { schluessel = streng() }
                    } else {
                        Button("Abitur-Tabelle (15 ab 95 %, 05 ab 45 %)") { schluessel = .standard(fuer: regeln) }
                    }
                }
            } footer: {
                Text("Eine Stufe gilt ab dem eingetragenen Prozentsatz (einschließlich). Es wird exakt gerechnet: 42,5 von 50 sind genau 85 %.")
            }
            Section {
                ForEach(reihenfolge, id: \.self) { i in
                    HStack {
                        NotenBadge(wert: schluessel.stufen[i].wert, regeln: regeln).frame(width: 44, alignment: .leading)
                        Spacer()
                        Text("ab")
                        ZahlFeld(titel: "%", wert: $schluessel.stufen[i].abProzent.optional).frame(width: 64)
                        Text("%")
                        if maxPunkte > 0 {
                            Text("= \(zahlText(mindest(schluessel.stufen[i].abProzent))) P")
                                .foregroundStyle(.secondary).frame(width: 74, alignment: .trailing)
                        }
                    }
                }
            } header: {
                Text("Stufen")
            }
        }
        .formStyle(.grouped)
        .navigationTitle("Notenschlüssel")
    }

    /// Stufen nach Note geordnet (beste oben) – ändert sich beim Tippen nicht.
    private var reihenfolge: [Int] {
        schluessel.stufen.indices.sorted {
            regeln.skala.kleinerIstBesser ? schluessel.stufen[$0].wert < schluessel.stufen[$1].wert
                                          : schluessel.stufen[$0].wert > schluessel.stufen[$1].wert
        }
    }

    private func mindest(_ prozent: Double) -> Double {
        ((prozent * maxPunkte / 100) / 0.5 - 1e-9).rounded(.up) * 0.5
    }

    private func streng() -> Notenschluessel {
        let grenzen: [(Int, Double)] = [(1, 92), (2, 81), (3, 67), (4, 50), (5, 30)]
        var stufen = grenzen.map { Notenschluessel.Stufe(wert: Double($0.0), abProzent: $0.1) }
        stufen.append(.init(wert: 6, abProzent: 0))
        return Notenschluessel(stufen: stufen)
    }
}
