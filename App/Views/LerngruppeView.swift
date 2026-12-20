import SwiftUI
import SwiftData
import UniformTypeIdentifiers
import NotenbuchKern

enum LerngruppenTab: String, CaseIterable, Identifiable {
    case notenbuch = "Notenbuch"
    case schueler = "Schüler"
    case anstehend = "Anstehend"
    case einstellungen = "Gewichtung"
    var id: String { rawValue }
    var symbol: String {
        switch self {
        case .notenbuch: return "tablecells"
        case .schueler: return "person.2"
        case .anstehend: return "calendar.badge.clock"
        case .einstellungen: return "slider.horizontal.3"
        }
    }
}

/// Was in einem Blatt geöffnet wird.
enum Blatt: Identifiable {
    case eintrag(Schueler, Leistung)
    case leistung(Leistung)
    case neueLeistung
    case schueler(Schueler)
    case neuerSchueler
    case helpDesk(ImportPaket)
    case csv(CSVTabelle, String)

    var id: String {
        switch self {
        case .eintrag(let s, let l): return "e\(s.id)\(l.id)"
        case .leistung(let l): return "l\(l.id)"
        case .neueLeistung: return "nl"
        case .schueler(let s): return "s\(s.id)"
        case .neuerSchueler: return "ns"
        case .helpDesk: return "hd"
        case .csv: return "csv"
        }
    }
}

enum DateiImport { case helpDesk, csv }

struct LerngruppeView: View {
    @Bindable var lerngruppe: Lerngruppe
    @State private var tab: LerngruppenTab = .notenbuch
    @State private var halbjahr = 1
    @State private var blatt: Blatt?
    @State private var dateiImport: DateiImport?
    @State private var importFehler: String?

    var body: some View {
        VStack(spacing: 0) {
            Picker("Ansicht", selection: $tab) {
                ForEach(LerngruppenTab.allCases) { Label($0.rawValue, systemImage: $0.symbol).tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .padding(.horizontal)
            .padding(.vertical, 8)

            Group {
                switch tab {
                case .notenbuch: NotenbuchTabelle(lerngruppe: lerngruppe, halbjahr: halbjahr, blatt: $blatt)
                case .schueler: SchuelerListe(lerngruppe: lerngruppe, halbjahr: halbjahr, blatt: $blatt)
                case .anstehend: AnstehendView(lerngruppe: lerngruppe, halbjahr: halbjahr, blatt: $blatt)
                case .einstellungen: EinstellungenView(lerngruppe: lerngruppe)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .navigationTitle(lerngruppe.anzeigename)
        #if os(iOS)
        .navigationBarTitleDisplayMode(.inline)
        #endif
        .toolbar {
            ToolbarItem {
                Picker("Halbjahr", selection: $halbjahr) {
                    Text("1. HJ").tag(1)
                    Text("2. HJ").tag(2)
                }
                .pickerStyle(.segmented)
                .fixedSize()
            }
            ToolbarItem {
                Menu {
                    Button { blatt = .neueLeistung } label: { Label("Leistung / Klassenarbeit", systemImage: "doc.badge.plus") }
                    Button { blatt = .neuerSchueler } label: { Label("Schüler", systemImage: "person.badge.plus") }
                    Divider()
                    Button { dateiImport = .helpDesk } label: { Label("Prozessnoten aus HeLP Desk (JSON) …", systemImage: "square.and.arrow.down") }
                    Button { dateiImport = .csv } label: { Label("Ergebnisse aus Correcto / CSV …", systemImage: "tablecells.badge.ellipsis") }
                } label: {
                    Label("Hinzufügen", systemImage: "plus")
                }
            }
        }
        .fileImporter(isPresented: Binding(get: { dateiImport != nil }, set: { if !$0 { dateiImport = nil } }),
                      allowedContentTypes: dateiImport == .helpDesk ? [.json] : [.commaSeparatedText, .tabSeparatedText, .plainText]) { ergebnis in
            let art = dateiImport
            dateiImport = nil
            importieren(ergebnis, art: art)
        }
        .alert("Import nicht möglich", isPresented: Binding(get: { importFehler != nil }, set: { if !$0 { importFehler = nil } })) {
            Button("OK") {}
        } message: {
            Text(importFehler ?? "")
        }
        .sheet(item: $blatt) { b in
            switch b {
            case .eintrag(let s, let l): EintragBlatt(schueler: s, leistung: l)
            case .leistung(let l): LeistungDetail(leistung: l)
            case .neueLeistung: LeistungFormular(lerngruppe: lerngruppe, leistung: nil, halbjahr: halbjahr)
            case .schueler(let s): SchuelerDetail(schueler: s, halbjahr: halbjahr)
            case .neuerSchueler: SchuelerFormular(lerngruppe: lerngruppe)
            case .helpDesk(let p): ImportVorschau(lerngruppe: lerngruppe, paket: p, halbjahr: halbjahr)
            case .csv(let t, let name): CSVImportView(lerngruppe: lerngruppe, tabelle: t, dateiname: name, halbjahr: halbjahr)
            }
        }
        .onAppear { halbjahr = aktuellesHalbjahr() }
    }

    private func aktuellesHalbjahr() -> Int {
        if let ns1 = lerngruppe.schuljahr?.notenschlussHJ1 {
            return Date() > ns1.addingTimeInterval(14 * 86400) ? 2 : 1
        }
        let monat = Calendar.current.component(.month, from: Date())
        return (2...7).contains(monat) ? 2 : 1
    }

    private func importieren(_ ergebnis: Result<URL, Error>, art: DateiImport?) {
        do {
            let url = try ergebnis.get()
            let zugriff = url.startAccessingSecurityScopedResource()
            defer { if zugriff { url.stopAccessingSecurityScopedResource() } }
            let daten = try Data(contentsOf: url)
            switch art {
            case .helpDesk:
                blatt = .helpDesk(try HelpDeskImport.lese(daten))
            case .csv:
                let text = String(data: daten, encoding: .utf8) ?? String(data: daten, encoding: .isoLatin1) ?? ""
                let tabelle = CSVImport.lese(text)
                guard !tabelle.kopf.isEmpty else { importFehler = "Die Datei enthält keine Tabelle."; return }
                blatt = .csv(tabelle, url.deletingPathExtension().lastPathComponent)
            case nil: break
            }
        } catch let f as DecodingError {
            importFehler = "Die JSON-Datei passt nicht zum HeLP-Desk-Format: \(f.localizedDescription)"
        } catch {
            importFehler = error.localizedDescription
        }
    }
}
