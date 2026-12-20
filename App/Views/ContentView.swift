import SwiftUI
import SwiftData
import NotenbuchKern

enum Auswahl: Hashable {
    case anstehend
    case lerngruppe(UUID)
}

struct ContentView: View {
    @Environment(\.modelContext) private var context
    @Query(sort: \Schuljahr.beginn, order: .reverse) private var schuljahre: [Schuljahr]
    @State private var auswahl: Auswahl?
    @State private var neuesSchuljahr = false
    @State private var neueLerngruppeIn: Schuljahr?
    @State private var schuljahrBearbeiten: Schuljahr?

    var body: some View {
        NavigationSplitView {
            List(selection: $auswahl) {
                NavigationLink(value: Auswahl.anstehend) {
                    Label("Anstehend", systemImage: "calendar.badge.clock")
                }
                ForEach(schuljahre) { sj in
                    Section {
                        ForEach(sj.lerngruppenSortiert) { lg in
                            NavigationLink(value: Auswahl.lerngruppe(lg.id)) {
                                Label {
                                    VStack(alignment: .leading) {
                                        Text(lg.name).font(.headline)
                                        if !lg.fach.isEmpty { Text(lg.fach).font(.caption).foregroundStyle(.secondary) }
                                    }
                                } icon: {
                                    Image(systemName: "person.3.fill").foregroundStyle(Color.lerngruppe(lg.farbe))
                                }
                            }
                        }
                        Button {
                            neueLerngruppeIn = sj
                        } label: {
                            Label("Lerngruppe hinzufügen", systemImage: "plus")
                        }
                        .buttonStyle(.borderless)
                    } header: {
                        HStack {
                            Text("Schuljahr \(sj.name)")
                            Spacer()
                            Button { schuljahrBearbeiten = sj } label: { Image(systemName: "calendar") }
                                .buttonStyle(.borderless)
                                .help("Schuljahr und Notenschluss bearbeiten")
                        }
                    }
                }
            }
            .navigationTitle("Notenbuch")
            #if os(macOS)
            .navigationSplitViewColumnWidth(min: 220, ideal: 260)
            #endif
            .toolbar {
                ToolbarItem {
                    Menu {
                        Button("Neues Schuljahr") { neuesSchuljahr = true }
                        if let sj = schuljahre.first {
                            Button("Neue Lerngruppe") { neueLerngruppeIn = sj }
                        }
                        Divider()
                        Button("Beispieldaten anlegen") { Beispieldaten.anlegen(in: context) }
                    } label: {
                        Label("Hinzufügen", systemImage: "plus")
                    }
                }
            }
        } detail: {
            switch auswahl {
            case .lerngruppe(let id):
                if let lg = schuljahre.flatMap({ $0.lerngruppen ?? [] }).first(where: { $0.id == id }) {
                    LerngruppeView(lerngruppe: lg)
                        .id(lg.id)
                } else {
                    GesamtAnstehendView()
                }
            default:
                if schuljahre.isEmpty {
                    ContentUnavailableView {
                        Label("Willkommen im Notenbuch", systemImage: "book.closed")
                    } description: {
                        Text("Lege ein Schuljahr an und trage den Notenschluss ein – oder probiere es erst mit Beispieldaten aus.")
                    } actions: {
                        Button("Schuljahr anlegen") { neuesSchuljahr = true }.buttonStyle(.borderedProminent)
                        Button("Beispieldaten ausprobieren") { Beispieldaten.anlegen(in: context) }
                    }
                } else {
                    GesamtAnstehendView()
                }
            }
        }
        .sheet(isPresented: $neuesSchuljahr) {
            SchuljahrFormular(schuljahr: nil)
        }
        .sheet(item: $schuljahrBearbeiten) { sj in
            SchuljahrFormular(schuljahr: sj)
        }
        .sheet(item: $neueLerngruppeIn) { sj in
            LerngruppeFormular(schuljahr: sj) { lg in auswahl = .lerngruppe(lg.id) }
        }
    }
}

// MARK: - Schuljahr

struct SchuljahrFormular: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let schuljahr: Schuljahr?

    @State private var name = ""
    @State private var hatHJ1 = false
    @State private var hj1 = Date()
    @State private var hatHJ2 = false
    @State private var hj2 = Date()
    @State private var loeschenFragen = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Schuljahr") {
                    TextField("Name, z. B. 2026/27", text: $name)
                }
                Section {
                    Toggle("1. Halbjahr", isOn: $hatHJ1)
                    if hatHJ1 { DatePicker("Notenschluss", selection: $hj1, displayedComponents: .date) }
                    Toggle("2. Halbjahr", isOn: $hatHJ2)
                    if hatHJ2 { DatePicker("Notenschluss", selection: $hj2, displayedComponents: .date) }
                } header: {
                    Text("Notenschluss")
                } footer: {
                    Text("Unter „Anstehend“ siehst du dann, was bis dahin noch fehlt.")
                }
                if schuljahr != nil {
                    Section {
                        Button("Schuljahr löschen", role: .destructive) { loeschenFragen = true }
                    }
                }
            }
            .formStyle(.grouped)
            .navigationTitle(schuljahr == nil ? "Neues Schuljahr" : "Schuljahr")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") { sichern() }.disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .confirmationDialog("Schuljahr mit allen Lerngruppen und Noten löschen?", isPresented: $loeschenFragen, titleVisibility: .visible) {
                Button("Endgültig löschen", role: .destructive) {
                    if let sj = schuljahr { context.delete(sj) }
                    dismiss()
                }
            }
            .onAppear(perform: laden)
        }
        #if os(macOS)
        .frame(minWidth: 420, minHeight: 360)
        #endif
    }

    private func laden() {
        if let sj = schuljahr {
            name = sj.name
            if let d = sj.notenschlussHJ1 { hatHJ1 = true; hj1 = d }
            if let d = sj.notenschlussHJ2 { hatHJ2 = true; hj2 = d }
        } else {
            let jahr = Calendar.current.component(.year, from: Date())
            let monat = Calendar.current.component(.month, from: Date())
            let start = monat >= 8 ? jahr : jahr - 1
            name = "\(start)/\(String(start + 1).suffix(2))"
        }
    }

    private func sichern() {
        let sj = schuljahr ?? {
            let neu = Schuljahr(name: name)
            context.insert(neu)
            return neu
        }()
        sj.name = name
        sj.notenschlussHJ1 = hatHJ1 ? hj1 : nil
        sj.notenschlussHJ2 = hatHJ2 ? hj2 : nil
        dismiss()
    }
}

// MARK: - Lerngruppe anlegen

struct LerngruppeFormular: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let schuljahr: Schuljahr
    var fertig: (Lerngruppe) -> Void = { _ in }

    @State private var name = ""
    @State private var fach = ""
    @State private var skala = Notenskala.note1bis6
    @State private var farbe = "blau"
    @State private var vorlage = 0
    @State private var schuelerText = ""

    static let vorlagen: [(String, [(String, Double)])] = [
        ("Klassenarbeiten 50 % · Sonstige 50 %", [("Klassenarbeiten", 50), ("Sonstige Noten", 50)]),
        ("Klassenarbeiten 60 % · Sonstige 40 %", [("Klassenarbeiten", 60), ("Sonstige Noten", 40)]),
        ("Schriftlich 50 % · Mündlich 30 % · Prozess 20 %", [("Schriftlich", 50), ("Mündlich", 30), ("Prozessnoten", 20)]),
        ("Nur eine Kategorie", [("Noten", 100)]),
    ]

    var body: some View {
        NavigationStack {
            Form {
                Section("Lerngruppe") {
                    TextField("Klasse/Kurs, z. B. 7b", text: $name)
                    TextField("Fach", text: $fach)
                    Picker("Skala", selection: $skala) {
                        ForEach(Notenskala.allCases) { Text($0.name).tag($0) }
                    }
                    Picker("Farbe", selection: $farbe) {
                        ForEach(lerngruppenFarben, id: \.self) { f in
                            Label(f.capitalized, systemImage: "circle.fill").foregroundStyle(Color.lerngruppe(f)).tag(f)
                        }
                    }
                }
                Section {
                    Picker("Gewichtung", selection: $vorlage) {
                        ForEach(Self.vorlagen.indices, id: \.self) { Text(Self.vorlagen[$0].0).tag($0) }
                    }
                } footer: {
                    Text("Kategorien und Gewichte kannst du später in den Einstellungen der Lerngruppe ändern.")
                }
                Section {
                    TextEditor(text: $schuelerText)
                        .frame(minHeight: 120)
                        .font(.body)
                } header: {
                    Text("Schüler (optional)")
                } footer: {
                    Text("Eine Person pro Zeile: „Vorname Nachname“ oder „Nachname, Vorname“. Du kannst eine Liste einfach hineinkopieren.")
                }
            }
            .formStyle(.grouped)
            .navigationTitle("Neue Lerngruppe")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Anlegen") { anlegen() }.disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 460, minHeight: 520)
        #endif
    }

    private func anlegen() {
        let lg = Lerngruppe(name: name.trimmingCharacters(in: .whitespaces), fach: fach.trimmingCharacters(in: .whitespaces), skala: skala)
        lg.farbe = farbe
        context.insert(lg)
        lg.schuljahr = schuljahr
        for (i, k) in Self.vorlagen[vorlage].1.enumerated() {
            let kat = Kategorie(name: k.0, gewicht: k.1, sortierung: i)
            context.insert(kat)
            kat.lerngruppe = lg
        }
        for (vorname, nachname) in Namensliste.zerlegen(schuelerText) {
            let s = Schueler(vorname: vorname, nachname: nachname)
            context.insert(s)
            s.lerngruppe = lg
        }
        fertig(lg)
        dismiss()
    }
}

enum Namensliste {
    static func zerlegen(_ text: String) -> [(String, String)] {
        text.split(whereSeparator: \.isNewline).compactMap { zeile in
            let z = zeile.trimmingCharacters(in: .whitespaces)
            guard !z.isEmpty else { return nil }
            if z.contains(",") {
                let t = z.split(separator: ",", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
                return (t.count > 1 ? t[1] : "", t[0])
            }
            var w = z.split(separator: " ").map(String.init)
            let nach = w.popLast() ?? ""
            return (w.joined(separator: " "), nach)
        }
    }
}
