import SwiftUI
#if os(iOS)
import UIKit
#endif
import ImageIO
import UniformTypeIdentifiers
import NotenbuchKern

// MARK: - Farben

extension Color {
    /// Grün für gute, Rot für schwache Leistungen – unabhängig von der Skala.
    static func fuerNote(_ wert: Double?, skala: Notenskala) -> Color {
        guard let w = wert else { return .secondary }
        let guete: Double = skala == .note1bis6 ? (6 - w) / 5 : w / 15  // 1 = sehr gut, 0 = schwach
        switch guete {
        case 0.75...: return .green
        case 0.55..<0.75: return .teal
        case 0.4..<0.55: return .orange
        default: return .red
        }
    }

    static func lerngruppe(_ name: String) -> Color {
        switch name {
        case "rot": return .red
        case "orange": return .orange
        case "gruen": return .green
        case "lila": return .purple
        case "pink": return .pink
        case "grau": return .gray
        default: return .blue
        }
    }
}

let lerngruppenFarben = ["blau", "rot", "orange", "gruen", "lila", "pink", "grau"]

// MARK: - Zahlen

func zahl(_ text: String) -> Double? {
    let t = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
    return t.isEmpty ? nil : Double(t)
}

func zahlText(_ wert: Double?) -> String {
    guard let w = wert else { return "" }
    if abs(w - w.rounded()) < 1e-9 { return String(Int(w.rounded())) }
    return Notenformat.dezimal(w, stellen: w * 10 == (w * 10).rounded() ? 1 : 2)
}

extension Date {
    var kurz: String { formatted(.dateTime.day().month(.twoDigits).year(.twoDigits)) }
}

// MARK: - Bilder (plattformübergreifend über ImageIO)

enum Bild {
    /// Verkleinert ein Foto auf max. Kantenlänge und speichert es als JPEG – hält den iCloud-Sync klein.
    static func verkleinern(_ daten: Data, maxKante: Int = 600) -> Data? {
        guard let quelle = CGImageSourceCreateWithData(daten as CFData, nil) else { return nil }
        let optionen: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxKante,
        ]
        guard let bild = CGImageSourceCreateThumbnailAtIndex(quelle, 0, optionen as CFDictionary) else { return nil }
        let ausgabe = NSMutableData()
        guard let ziel = CGImageDestinationCreateWithData(ausgabe, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(ziel, bild, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
        guard CGImageDestinationFinalize(ziel) else { return nil }
        return ausgabe as Data
    }

    static func image(_ daten: Data) -> Image? {
        guard let quelle = CGImageSourceCreateWithData(daten as CFData, nil),
              let cg = CGImageSourceCreateImageAtIndex(quelle, 0, nil) else { return nil }
        return Image(decorative: cg, scale: 1)
    }
}

struct Avatar: View {
    let schueler: Schueler
    var groesse: CGFloat = 32

    var body: some View {
        Group {
            if let d = schueler.foto, let img = Bild.image(d) {
                img.resizable().scaledToFill()
            } else {
                ZStack {
                    Circle().fill(Color.accentColor.opacity(0.18))
                    Text(schueler.initialen)
                        .font(.system(size: groesse * 0.38, weight: .semibold))
                        .foregroundStyle(Color.accentColor)
                }
            }
        }
        .frame(width: groesse, height: groesse)
        .clipShape(Circle())
    }
}

// MARK: - Notenanzeige

struct NotenBadge: View {
    let wert: Double?
    let regeln: Rechenregeln
    var markiert = false
    var dezimal = false

    var body: some View {
        if let w = wert {
            Text(dezimal ? Notenformat.dezimal(w) : Notenformat.anzeige(w, regeln: regeln))
                .font(.body.monospacedDigit().weight(.semibold))
                .foregroundStyle(Color.fuerNote(w, skala: regeln.skala))
                .overlay(alignment: .topTrailing) {
                    if markiert {
                        Image(systemName: "hand.point.up.left.fill")
                            .font(.system(size: 8))
                            .foregroundStyle(.orange)
                            .offset(x: 9, y: -4)
                    }
                }
        } else {
            Text("–").foregroundStyle(.tertiary)
        }
    }
}

/// Raster mit Schnelleingabe-Knöpfen (1+ … 6 bzw. 15 … 0).
struct Schnellwahl: View {
    let regeln: Rechenregeln
    let gewaehlt: Double?
    let waehlen: (Double) -> Void

    var body: some View {
        let spalten = regeln.skala == .note1bis6 ? 3 : 4
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: spalten), spacing: 6) {
            ForEach(Notenformat.schnellwerte(regeln: regeln), id: \.self) { w in
                let aktiv = gewaehlt.map { abs($0 - w) < 1e-6 } ?? false
                Button {
                    waehlen(w)
                } label: {
                    Text(Notenformat.anzeige(w, regeln: regeln))
                        .font(.headline.monospacedDigit())
                        .frame(maxWidth: .infinity, minHeight: 36)
                        .background(aktiv ? Color.fuerNote(w, skala: regeln.skala) : Color.fuerNote(w, skala: regeln.skala).opacity(0.12),
                                    in: RoundedRectangle(cornerRadius: 8))
                        .foregroundStyle(aktiv ? .white : Color.fuerNote(w, skala: regeln.skala))
                }
                .buttonStyle(.plain)
            }
        }
    }
}

/// Textfeld für eine Note in der Skala der Lerngruppe; akzeptiert „2+“, „2,3“, „11“ …
struct NotenFeld: View {
    let titel: String
    let regeln: Rechenregeln
    @Binding var wert: Double?
    @State private var text = ""
    @FocusState private var fokus: Bool

    var body: some View {
        let ungueltig = !text.isEmpty && Notenformat.parse(text, regeln: regeln) == nil
        TextField(titel, text: $text)
            .focused($fokus)
            .multilineTextAlignment(.trailing)
            .foregroundStyle(ungueltig ? .red : .primary)
            #if os(iOS)
            .keyboardType(.numbersAndPunctuation)
            #endif
            .allesMarkierenBeiFokus()
            .onAppear { text = wert.map { Notenformat.anzeige($0, regeln: regeln) } ?? "" }
            .onChange(of: wert) { _, neu in
                if !fokus { text = neu.map { Notenformat.anzeige($0, regeln: regeln) } ?? "" }
            }
            .onChange(of: text) { _, neu in
                if neu.trimmingCharacters(in: .whitespaces).isEmpty { wert = nil }
                else if let w = Notenformat.parse(neu, regeln: regeln) { wert = w }
            }
    }
}

/// Textfeld für eine Dezimalzahl (Punkte, Gewichte).
struct ZahlFeld: View {
    let titel: String
    @Binding var wert: Double?
    @State private var text = ""
    @FocusState private var fokus: Bool

    var body: some View {
        TextField(titel, text: $text)
            .focused($fokus)
            .multilineTextAlignment(.trailing)
            #if os(iOS)
            .keyboardType(.decimalPad)
            #endif
            .allesMarkierenBeiFokus()
            .onAppear { text = zahlText(wert) }
            .onChange(of: wert) { _, neu in if !fokus { text = zahlText(neu) } }
            .onChange(of: text) { _, neu in wert = zahl(neu) }
    }
}

extension View {
    /// iPhone/iPad: Beim Antippen eines Zahlenfelds den alten Wert markieren, damit man ihn direkt überschreibt.
    func allesMarkierenBeiFokus() -> some View {
        #if os(iOS)
        return self.onReceive(NotificationCenter.default.publisher(for: UITextField.textDidBeginEditingNotification)) { n in
            guard let feld = n.object as? UITextField, feld.keyboardType != .default else { return }
            DispatchQueue.main.async { feld.selectAll(nil) }
        }
        #else
        return self
        #endif
    }
}

extension Binding where Value == Double {
    /// Macht aus einem Double eine optionale Bindung (leer = alter Wert bleibt).
    var optional: Binding<Double?> {
        Binding<Double?>(get: { wrappedValue }, set: { if let v = $0 { wrappedValue = v } })
    }
}
