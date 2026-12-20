import SwiftUI
import SwiftData
import PhotosUI
import NotenbuchKern

struct SchuelerListe: View {
    @Environment(\.modelContext) private var context
    let lerngruppe: Lerngruppe
    let halbjahr: Int
    @Binding var blatt: Blatt?

    var body: some View {
        let regeln = lerngruppe.regeln
        List {
            ForEach(lerngruppe.schuelerSortiert) { s in
                let erg = lerngruppe.ergebnis(fuer: s, halbjahr: halbjahr)
                Button { blatt = .schueler(s) } label: {
                    HStack(spacing: 12) {
                        Avatar(schueler: s, groesse: 44)
                        VStack(alignment: .leading) {
                            Text(s.name).font(.headline)
                            if let g = erg.berechneterSchnitt {
                                Text("Schnitt \(Notenformat.dezimal(g))").font(.caption).foregroundStyle(.secondary)
                            } else {
                                Text("noch keine Noten").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        NotenBadge(wert: erg.zeugnisnote, regeln: regeln, markiert: erg.ueberschriebeneZeugnisnote != nil)
                            .font(.title2)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .onDelete { idx in
                let liste = lerngruppe.schuelerSortiert
                for i in idx { context.delete(liste[i]) }
            }
            Button { blatt = .neuerSchueler } label: { Label("Schüler hinzufügen", systemImage: "person.badge.plus") }
        }
    }
}

// MARK: - Schüler anlegen (einzeln oder als Liste)

struct SchuelerFormular: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let lerngruppe: Lerngruppe
    @State private var text = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text).frame(minHeight: 160)
                } footer: {
                    Text("Eine Person pro Zeile: „Vorname Nachname“ oder „Nachname, Vorname“. Fotos kannst du danach beim Schüler hinzufügen.")
                }
            }
            .formStyle(.grouped)
            .navigationTitle("Schüler hinzufügen")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Hinzufügen") {
                        for (v, n) in Namensliste.zerlegen(text) {
                            let s = Schueler(vorname: v, nachname: n)
                            context.insert(s)
                            s.lerngruppe = lerngruppe
                        }
                        dismiss()
                    }
                    .disabled(Namensliste.zerlegen(text).isEmpty)
                }
            }
        }
        #if os(macOS)
        .frame(minWidth: 420, minHeight: 340)
        #endif
    }
}

// MARK: - Schüler-Detail mit Foto, Rechenweg und Überschreibungen

struct SchuelerDetail: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Bindable var schueler: Schueler
    @State var halbjahr: Int
    @State private var fotoAuswahl: PhotosPickerItem?
    @State private var kamera = false
    @State private var eintragBearbeiten: Leistung?
    @State private var loeschenFragen = false

    var body: some View {
        NavigationStack {
            if let lg = schueler.lerngruppe {
                inhalt(lg)
            }
        }
        #if os(macOS)
        .frame(minWidth: 520, minHeight: 640)
        #endif
    }

    @ViewBuilder
    private func inhalt(_ lg: Lerngruppe) -> some View {
        let regeln = lg.regeln
        let erg = lg.ergebnis(fuer: schueler, halbjahr: halbjahr)
        Form {
            Section {
                HStack(spacing: 16) {
                    Avatar(schueler: schueler, groesse: 88)
                    VStack(alignment: .leading, spacing: 8) {
                        PhotosPicker(selection: $fotoAuswahl, matching: .images) {
                            Label("Foto wählen", systemImage: "photo")
                        }
                        #if os(iOS)
                        if UIImagePickerController.isSourceTypeAvailable(.camera) {
                            Button { kamera = true } label: { Label("Foto aufnehmen", systemImage: "camera") }
                        }
                        #endif
                        if schueler.foto != nil {
                            Button(role: .destructive) { schueler.foto = nil } label: { Label("Foto entfernen", systemImage: "trash") }
                        }
                    }
                    .buttonStyle(.borderless)
                }
                TextField("Vorname", text: $schueler.vorname)
                TextField("Nachname", text: $schueler.nachname)
                TextField("Notiz", text: $schueler.notiz, axis: .vertical).lineLimit(1...4)
            }

            Section {
                Picker("Halbjahr", selection: $halbjahr) { Text("1. HJ").tag(1); Text("2. HJ").tag(2) }
                    .pickerStyle(.segmented)
                LabeledContent("Schnitt (ungerundet)") {
                    NotenBadge(wert: erg.berechneterSchnitt, regeln: regeln, dezimal: true)
                }
                LabeledContent("Berechnete Zeugnisnote") {
                    NotenBadge(wert: erg.berechneteZeugnisnote, regeln: regeln)
                }
                UeberschreibungZeile(schueler: schueler, halbjahr: halbjahr, kategorieID: nil,
                                     titel: "Zeugnisnote von Hand", regeln: regeln, vorschlag: erg.berechneteZeugnisnote)
            } header: {
                Text("Zeugnis")
            } footer: {
                if lg.jahresnoteAusBeidenHalbjahren && halbjahr == 2 {
                    Text("Im 2. Halbjahr zählen die Leistungen beider Halbjahre (Jahresnote).")
                }
            }

            ForEach(erg.kategorien) { k in
                Section {
                    ForEach(lg.leistungen(fuerZeugnis: halbjahr).filter { $0.kategorie?.id == k.id && !$0.geplant }
                        .sorted { $0.datum < $1.datum }) { l in
                        Button { eintragBearbeiten = l } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(l.titel)
                                    Text("\(l.datum.kurz)\(l.gewicht != 1 ? " · ×\(zahlText(l.gewicht))" : "")\(l.halbjahr != halbjahr ? " · \(l.halbjahr). HJ" : "")")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                EintragZelle(eintrag: l.eintrag(fuer: schueler), leistung: l, regeln: regeln)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    LabeledContent("Schnitt \(k.name)") {
                        NotenBadge(wert: k.berechneterSchnitt, regeln: regeln, dezimal: true)
                    }
                    UeberschreibungZeile(schueler: schueler, halbjahr: halbjahr, kategorieID: k.id,
                                         titel: "Schnitt von Hand", regeln: regeln, vorschlag: k.berechneterSchnitt, dezimal: true)
                } header: {
                    HStack {
                        Text(k.name)
                        Spacer()
                        if let a = k.wirksamerAnteil { Text("zählt \(Int((a * 100).rounded())) %") }
                    }
                }
            }

            Section {
                ForEach(Array(erg.rechenweg.enumerated()), id: \.offset) { _, zeile in
                    Text(zeile).font(.callout.monospacedDigit())
                }
                ForEach(erg.hinweise, id: \.self) { h in
                    Label(h, systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                }
            } header: {
                Text("Rechenweg")
            } footer: {
                Text("* = von Hand überschriebene Einzelnote. So wird gerechnet – Schritt für Schritt, ohne versteckte Rundungen.")
            }

            Section {
                Button("Schüler löschen", role: .destructive) { loeschenFragen = true }
            }
        }
        .formStyle(.grouped)
        .navigationTitle(schueler.name)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
        }
        .confirmationDialog("\(schueler.name) mit allen Noten löschen?", isPresented: $loeschenFragen, titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                context.delete(schueler)
                dismiss()
            }
        }
        .sheet(item: $eintragBearbeiten) { l in
            EintragBlatt(schueler: schueler, leistung: l)
        }
        .onChange(of: fotoAuswahl) { _, item in
            guard let item else { return }
            Task {
                if let daten = try? await item.loadTransferable(type: Data.self) {
                    schueler.foto = Bild.verkleinern(daten)
                }
                fotoAuswahl = nil
            }
        }
        #if os(iOS)
        .fullScreenCover(isPresented: $kamera) {
            KameraView { daten in schueler.foto = Bild.verkleinern(daten) }
                .ignoresSafeArea()
        }
        #endif
    }
}

/// Setzt oder entfernt eine Überschreibung (Kategorienschnitt oder Zeugnisnote).
struct UeberschreibungZeile: View {
    @Environment(\.modelContext) private var context
    let schueler: Schueler
    let halbjahr: Int
    let kategorieID: UUID?
    let titel: String
    let regeln: Rechenregeln
    let vorschlag: Double?
    var dezimal = false

    var body: some View {
        let vorhanden = schueler.ueberschreibung(halbjahr: halbjahr, kategorieID: kategorieID)
        Toggle(titel, isOn: Binding(
            get: { vorhanden != nil },
            set: { an in
                if an {
                    let start = vorschlag.map { dezimal ? $0 : Notenrechner.runden($0, regeln: regeln) } ?? (regeln.skala == .note1bis6 ? 3 : 8)
                    let u = Ueberschreibung(halbjahr: halbjahr, kategorieID: kategorieID, wert: start)
                    context.insert(u)
                    u.schueler = schueler
                } else if let v = vorhanden {
                    context.delete(v)
                }
            }))
        if let u = vorhanden {
            UeberschreibungWert(ueberschreibung: u, regeln: regeln)
        }
    }
}

struct UeberschreibungWert: View {
    @Bindable var ueberschreibung: Ueberschreibung
    let regeln: Rechenregeln

    var body: some View {
        LabeledContent("Wert") {
            NotenFeld(titel: "Note", regeln: regeln, wert: $ueberschreibung.wert.optional)
        }
        TextField("Begründung (z. B. pädagogische Gesamtwürdigung)", text: $ueberschreibung.begruendung, axis: .vertical)
            .font(.callout)
    }
}

#if os(iOS)
import UIKit

struct KameraView: UIViewControllerRepresentable {
    let fertig: (Data) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let p = UIImagePickerController()
        p.sourceType = .camera
        p.cameraDevice = .rear
        p.delegate = context.coordinator
        return p
    }

    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Koordinator { Koordinator(self) }

    final class Koordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let eltern: KameraView
        init(_ e: KameraView) { eltern = e }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let bild = info[.originalImage] as? UIImage, let daten = bild.jpegData(compressionQuality: 0.9) {
                eltern.fertig(daten)
            }
            eltern.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { eltern.dismiss() }
    }
}
#endif
