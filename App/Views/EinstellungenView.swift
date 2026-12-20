import SwiftUI
import SwiftData
import NotenbuchKern

struct EinstellungenView: View {
    @Environment(\.modelContext) private var context
    @Bindable var lerngruppe: Lerngruppe
    @State private var loeschenFragen = false

    var body: some View {
        let summe = lerngruppe.kategorienSortiert.reduce(0) { $0 + $1.gewicht }
        Form {
            Section {
                ForEach(lerngruppe.kategorienSortiert) { k in
                    KategorieZeile(kategorie: k, summe: summe)
                }
                .onDelete { idx in
                    let liste = lerngruppe.kategorienSortiert
                    for i in idx { context.delete(liste[i]) }
                }
                Button {
                    let k = Kategorie(name: "Neue Kategorie", gewicht: 1, sortierung: (lerngruppe.kategorien ?? []).count)
                    context.insert(k)
                    k.lerngruppe = lerngruppe
                } label: { Label("Kategorie hinzufügen", systemImage: "plus") }
            } header: {
                Text("Kategorien und Gewichtung")
            } footer: {
                Text("Gewichte sind relativ: 50/50, 1/1 oder 2/2 bedeuten dasselbe. Innerhalb einer Kategorie zählt jede Leistung mit ihrem eigenen Gewicht (Standard 1).")
            }

            Section {
                Toggle("Gewicht leerer Kategorien verteilen", isOn: $lerngruppe.leereKategorienUmverteilen)
            } footer: {
                Text(lerngruppe.leereKategorienUmverteilen
                     ? "Hat ein Schüler in einer Kategorie noch keine Note, zählen nur die übrigen Kategorien. Das wird im Rechenweg angezeigt."
                     : "Solange eine Kategorie leer ist, wird keine Zeugnisnote berechnet.")
            }

            Section {
                Picker("Rundung", selection: $lerngruppe.rundungsgrenze) {
                    Text("ab ,50 zur schlechteren Note").tag(0.5)
                    Text("erst ab ,51 schlechter (zugunsten)").tag(0.51)
                    Text("ab ,45 zur schlechteren Note").tag(0.45)
                }
                .disabled(lerngruppe.skala == .punkte15)
                Toggle("2. Halbjahr = Jahresnote (beide Halbjahre)", isOn: $lerngruppe.jahresnoteAusBeidenHalbjahren)
            } header: {
                Text("Zeugnisnote")
            } footer: {
                Text(lerngruppe.skala == .punkte15
                     ? "Notenpunkte werden ab ,5 aufgerundet (10,5 → 11)."
                     : "Beispiel: Schnitt 2,50 → \(Int(Notenrechner.runden(2.5, regeln: lerngruppe.regeln))), Schnitt 2,49 → \(Int(Notenrechner.runden(2.49, regeln: lerngruppe.regeln))).")
            }

            Section {
                Picker("Skala", selection: Binding(get: { lerngruppe.skala }, set: { lerngruppe.skala = $0 })) {
                    ForEach(Notenskala.allCases) { Text($0.name).tag($0) }
                }
                if lerngruppe.skala == .note1bis6 {
                    Picker("Tendenzen", selection: $lerngruppe.tendenz) {
                        Text("2+ = 1,75 · 2- = 2,25").tag(0.25)
                        Text("2+ = 1,7 · 2- = 2,3").tag(0.3)
                        Text("2+ = 1,67 · 2- = 2,33").tag(1.0 / 3)
                    }
                }
            } header: {
                Text("Notenskala")
            } footer: {
                Text("Achtung: Beim Wechsel der Skala werden bereits eingetragene Noten nicht umgerechnet. Der Tendenz-Abstand gilt für neu eingegebene Noten.")
            }

            Section("Lerngruppe") {
                TextField("Name", text: $lerngruppe.name)
                TextField("Fach", text: $lerngruppe.fach)
                Picker("Farbe", selection: $lerngruppe.farbe) {
                    ForEach(lerngruppenFarben, id: \.self) { f in Text(f.capitalized).tag(f) }
                }
                Button("Lerngruppe löschen", role: .destructive) { loeschenFragen = true }
            }
        }
        .formStyle(.grouped)
        .confirmationDialog("Lerngruppe mit allen Schülern und Noten löschen?", isPresented: $loeschenFragen, titleVisibility: .visible) {
            Button("Endgültig löschen", role: .destructive) { context.delete(lerngruppe) }
        }
    }
}

struct KategorieZeile: View {
    @Bindable var kategorie: Kategorie
    let summe: Double

    var body: some View {
        HStack {
            TextField("Name", text: $kategorie.name)
            Spacer()
            ZahlFeld(titel: "Gewicht", wert: $kategorie.gewicht.optional).frame(width: 60)
            Text(summe > 0 ? "= \(Int((kategorie.gewicht / summe * 100).rounded())) %" : "")
                .foregroundStyle(.secondary)
                .frame(width: 60, alignment: .trailing)
        }
    }
}
