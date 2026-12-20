import Foundation
import SwiftData
import NotenbuchKern

/// Legt ein Schuljahr mit zwei Lerngruppen an – zum Ausprobieren.
enum Beispieldaten {
    static func anlegen(in context: ModelContext) {
        let kal = Calendar.current
        let heute = Date()
        let sj = Schuljahr(name: "Beispiel 2026/27")
        sj.notenschlussHJ1 = kal.date(byAdding: .day, value: 24, to: heute)
        sj.notenschlussHJ2 = kal.date(byAdding: .month, value: 6, to: heute)
        context.insert(sj)

        // 7b Mathe, Noten 1–6
        let m = Lerngruppe(name: "7b", fach: "Mathematik", skala: .note1bis6)
        context.insert(m); m.schuljahr = sj
        let ka = Kategorie(name: "Klassenarbeiten", gewicht: 50, sortierung: 0)
        let so = Kategorie(name: "Sonstige Noten", gewicht: 50, sortierung: 1)
        for k in [ka, so] { context.insert(k); k.lerngruppe = m }
        let namen = [("Anna", "Bauer"), ("Ben", "Celik"), ("Clara", "Diaz"), ("David", "Engel"), ("Emma", "Fischer"),
                     ("Finn", "Günther"), ("Greta", "Hoffmann"), ("Hamza", "Ibrahim"), ("Ida", "Jung"), ("Jonas", "Klein")]
        let schueler = namen.map { v, n -> Schueler in
            let s = Schueler(vorname: v, nachname: n); context.insert(s); s.lerngruppe = m; return s
        }
        let r = m.regeln
        let ka1 = Leistung(titel: "1. Klassenarbeit", datum: kal.date(byAdding: .day, value: -60, to: heute)!, halbjahr: 1, art: .punkte)
        ka1.maxPunkte = 48
        ka1.setzeSchluessel(.standard(fuer: r))
        let ka2 = Leistung(titel: "2. Klassenarbeit", datum: kal.date(byAdding: .day, value: -12, to: heute)!, halbjahr: 1, art: .punkte)
        ka2.maxPunkte = 52
        ka2.setzeSchluessel(.standard(fuer: r))
        let mdl = Leistung(titel: "Mündlich Okt.", datum: kal.date(byAdding: .day, value: -40, to: heute)!, halbjahr: 1, art: .note)
        let hue = Leistung(titel: "HÜ Brüche", datum: kal.date(byAdding: .day, value: -25, to: heute)!, halbjahr: 1, art: .note)
        let ka3 = Leistung(titel: "3. Klassenarbeit", datum: kal.date(byAdding: .day, value: 10, to: heute)!, halbjahr: 1, art: .punkte)
        ka3.maxPunkte = 50; ka3.geplant = true
        for (l, k) in [(ka1, ka), (ka2, ka), (mdl, so), (hue, so), (ka3, ka)] {
            context.insert(l); l.lerngruppe = m; l.kategorie = k
        }
        let p1: [Double] = [45, 31, 40.5, 22, 38, 17, 44, 29.5, 35, 26]
        let p2: [Double] = [49, 28, 44, 25.5, 41, 21, 47.5, 33, -1, 30]
        let n1 = ["1-", "3", "2+", "4", "2", "4-", "1", "3+", "2-", "3"]
        let n2 = ["2+", "3-", "2", "3", "1-", "5+", "1", "3", "2", "4+"]
        for (i, s) in schueler.enumerated() {
            let e1 = ka1.eintragAnlegen(fuer: s, in: context); e1.punkte = p1[i]
            let e2 = ka2.eintragAnlegen(fuer: s, in: context)
            if p2[i] < 0 { e2.status = .fehlt } else { e2.punkte = p2[i] }
            mdl.eintragAnlegen(fuer: s, in: context).wert = Notenformat.parse(n1[i], regeln: r)
            if i != 3 { hue.eintragAnlegen(fuer: s, in: context).wert = Notenformat.parse(n2[i], regeln: r) }
        }

        // Q1 Deutsch, Punkte 0–15
        let d = Lerngruppe(name: "Q1", fach: "Deutsch LK", skala: .punkte15)
        d.farbe = "lila"
        context.insert(d); d.schuljahr = sj
        let kl = Kategorie(name: "Klausuren", gewicht: 50, sortierung: 0)
        let mu = Kategorie(name: "Mündlich / Sonstige", gewicht: 50, sortierung: 1)
        for k in [kl, mu] { context.insert(k); k.lerngruppe = d }
        let q = [("Lea", "Albrecht"), ("Mats", "Brandt"), ("Nora", "Conrad"), ("Ole", "Dietrich")].map { v, n -> Schueler in
            let s = Schueler(vorname: v, nachname: n); context.insert(s); s.lerngruppe = d; return s
        }
        let kla = Leistung(titel: "Klausur 1", datum: kal.date(byAdding: .day, value: -30, to: heute)!, halbjahr: 1, art: .note)
        let son = Leistung(titel: "Mitarbeit", datum: kal.date(byAdding: .day, value: -5, to: heute)!, halbjahr: 1, art: .note)
        for (l, k) in [(kla, kl), (son, mu)] { context.insert(l); l.lerngruppe = d; l.kategorie = k }
        for (i, s) in q.enumerated() {
            kla.eintragAnlegen(fuer: s, in: context).wert = [12, 8, 14, 5][i]
            son.eintragAnlegen(fuer: s, in: context).wert = [11, 9, 13, 7][i]
        }
    }
}
