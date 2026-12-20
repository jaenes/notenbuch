import XCTest
@testable import NotenbuchKern

final class NotenformatTests: XCTestCase {
    let r = Rechenregeln()

    func testTendenzen() {
        XCTAssertEqual(Notenformat.parse("2+", regeln: r), 1.75)
        XCTAssertEqual(Notenformat.parse("2-", regeln: r), 2.25)
        XCTAssertEqual(Notenformat.parse("2", regeln: r), 2)
        XCTAssertEqual(Notenformat.parse("2,3", regeln: r), 2.3)
        XCTAssertEqual(Notenformat.parse("1-2", regeln: r), 1.5)
        XCTAssertEqual(Notenformat.parse("1+", regeln: r), 0.75)
        XCTAssertNil(Notenformat.parse("7", regeln: r))
        XCTAssertNil(Notenformat.parse("6+x", regeln: r))
        XCTAssertEqual(Notenformat.anzeige(1.75, regeln: r), "2+")
        XCTAssertEqual(Notenformat.anzeige(2.25, regeln: r), "2-")
        XCTAssertEqual(Notenformat.anzeige(2.5, regeln: r), "2-3")
        XCTAssertEqual(Notenformat.anzeige(2.4, regeln: r), "2,40")
    }

    func testDrittelTendenz() {
        let r3 = Rechenregeln(tendenz: 1.0 / 3)
        XCTAssertEqual(Notenformat.parse("2-", regeln: r3)!, 2.3333, accuracy: 0.001)
        XCTAssertEqual(Notenformat.anzeige(Notenformat.parse("3+", regeln: r3)!, regeln: r3), "3+")
    }

    func testPunkte15() {
        let p = Rechenregeln(skala: .punkte15)
        XCTAssertEqual(Notenformat.parse("11", regeln: p), 11)
        XCTAssertNil(Notenformat.parse("16", regeln: p))
        XCTAssertEqual(Notenformat.anzeige(11, regeln: p), "11")
    }
}

final class NotenschluesselTests: XCTestCase {
    func testGanzeNoten() {
        let s = Notenschluessel.standard(fuer: Rechenregeln(), mitTendenzen: false)
        XCTAssertEqual(s.wert(erreicht: 42.5, von: 50), 1)   // genau 85 %
        XCTAssertEqual(s.wert(erreicht: 42, von: 50), 2)     // 84 %
        XCTAssertEqual(s.wert(erreicht: 20, von: 50), 4)     // genau 40 %
        XCTAssertEqual(s.wert(erreicht: 19.5, von: 50), 5)
        XCTAssertEqual(s.wert(erreicht: 0, von: 50), 6)
        XCTAssertEqual(s.wert(erreicht: 60, von: 50), 1)     // gekappt
    }

    func testGleitkommaGrenze() {
        // 0,1-Schritte: 8,5 von 10 = 85 % – darf nicht durch Rundungsrauschen auf 2 fallen.
        let s = Notenschluessel.standard(fuer: Rechenregeln(), mitTendenzen: false)
        XCTAssertEqual(s.wert(erreicht: 0.1 * 85, von: 10), 1)
        XCTAssertEqual(s.wert(erreicht: 28.9, von: 34), 1)   // 85,0 %
    }

    func testTendenzSchluessel() {
        let s = Notenschluessel.standard(fuer: Rechenregeln())
        XCTAssertEqual(s.wert(erreicht: 95, von: 100), 0.75) // 1+
        XCTAssertEqual(s.wert(erreicht: 85, von: 100), 1.25) // 1-
        XCTAssertEqual(s.wert(erreicht: 84, von: 100), 1.75) // 2+
        XCTAssertEqual(s.stufen.count, 16)
    }

    func testAbitur() {
        let s = Notenschluessel.standard(fuer: Rechenregeln(skala: .punkte15))
        XCTAssertEqual(s.wert(erreicht: 95, von: 100), 15)
        XCTAssertEqual(s.wert(erreicht: 44.9, von: 100), 4)
        XCTAssertEqual(s.wert(erreicht: 19, von: 100), 0)
    }

    func testMindestpunkte() {
        let s = Notenschluessel.standard(fuer: Rechenregeln(), mitTendenzen: false)
        let m = s.mindestpunkte(gesamt: 47)
        XCTAssertEqual(m.first?.abPunkte, 40)  // 85 % von 47 = 39,95 → 40
    }
}

final class NotenrechnerTests: XCTestCase {
    let ka = KategorieDaten(name: "Klassenarbeiten", gewicht: 50)
    let so = KategorieDaten(name: "Sonstige", gewicht: 50)

    func testHalbHalb() {
        let e = [
            EintragDaten(leistungTitel: "KA1", kategorieID: ka.id, berechneterWert: 2),
            EintragDaten(leistungTitel: "KA2", kategorieID: ka.id, berechneterWert: 3),
            EintragDaten(leistungTitel: "Mdl", kategorieID: so.id, berechneterWert: 2),
        ]
        let erg = Notenrechner.berechne(kategorien: [ka, so], eintraege: e, regeln: Rechenregeln())
        XCTAssertEqual(erg.kategorien[0].schnitt, 2.5)
        XCTAssertEqual(erg.berechneterSchnitt, 2.25)
        XCTAssertEqual(erg.berechneteZeugnisnote, 2)
    }

    func testRundungsgrenze() {
        XCTAssertEqual(Notenrechner.runden(2.5, regeln: Rechenregeln()), 3)
        XCTAssertEqual(Notenrechner.runden(2.4999999999, regeln: Rechenregeln()), 3) // Rauschen
        XCTAssertEqual(Notenrechner.runden(2.49, regeln: Rechenregeln()), 2)
        XCTAssertEqual(Notenrechner.runden(2.5, regeln: Rechenregeln(rundungsgrenze: 0.51)), 2)
        XCTAssertEqual(Notenrechner.runden(0.75, regeln: Rechenregeln()), 1)
        XCTAssertEqual(Notenrechner.runden(10.5, regeln: Rechenregeln(skala: .punkte15)), 11)
        XCTAssertEqual(Notenrechner.runden(10.49, regeln: Rechenregeln(skala: .punkte15)), 10)
    }

    func testDrittelSummeRauschen() {
        // (1/3 Gewichte) – typischer Fall, in dem andere Apps 2,4999 anzeigen und abrunden
        let k = KategorieDaten(name: "A", gewicht: 1)
        let e = [2.0, 2.5, 3.0].map { EintragDaten(leistungTitel: "x", kategorieID: k.id, berechneterWert: $0) }
        let erg = Notenrechner.berechne(kategorien: [k], eintraege: e, regeln: Rechenregeln())
        XCTAssertEqual(erg.berechneteZeugnisnote, 3)
    }

    func testFehltUndGewicht() {
        let e = [
            EintragDaten(leistungTitel: "KA1", kategorieID: ka.id, gewicht: 2, berechneterWert: 1),
            EintragDaten(leistungTitel: "Test", kategorieID: ka.id, gewicht: 1, berechneterWert: 4),
            EintragDaten(leistungTitel: "KA2", kategorieID: ka.id, gewicht: 2, status: .fehlt, berechneterWert: 6),
        ]
        let erg = Notenrechner.berechne(kategorien: [ka], eintraege: e, regeln: Rechenregeln())
        XCTAssertEqual(erg.kategorien[0].schnitt, 2)   // (1·2 + 4·1)/3
        XCTAssertEqual(erg.kategorien[0].anzahlNoten, 2)
    }

    func testLeereKategorie() {
        let e = [EintragDaten(leistungTitel: "KA1", kategorieID: ka.id, berechneterWert: 3)]
        let mit = Notenrechner.berechne(kategorien: [ka, so], eintraege: e, regeln: Rechenregeln())
        XCTAssertEqual(mit.berechneterSchnitt, 3)
        XCTAssertEqual(mit.kategorien[0].wirksamerAnteil, 1)
        XCTAssertEqual(mit.hinweise.count, 1)
        let ohne = Notenrechner.berechne(kategorien: [ka, so], eintraege: e,
                                         regeln: Rechenregeln(leereKategorienUmverteilen: false))
        XCTAssertNil(ohne.berechneterSchnitt)
    }

    func testUeberschreibungen() {
        let e = [
            EintragDaten(leistungTitel: "KA1", kategorieID: ka.id, berechneterWert: 4, ueberschreibung: 3),
            EintragDaten(leistungTitel: "Mdl", kategorieID: so.id, berechneterWert: 2),
        ]
        var ue = Ueberschreibungen()
        var erg = Notenrechner.berechne(kategorien: [ka, so], eintraege: e, ueberschreibungen: ue, regeln: Rechenregeln())
        XCTAssertEqual(erg.berechneterSchnitt, 2.5)
        ue.kategorien[so.id] = 1
        erg = Notenrechner.berechne(kategorien: [ka, so], eintraege: e, ueberschreibungen: ue, regeln: Rechenregeln())
        XCTAssertEqual(erg.berechneterSchnitt, 2)
        ue.zeugnisnote = 1
        erg = Notenrechner.berechne(kategorien: [ka, so], eintraege: e, ueberschreibungen: ue, regeln: Rechenregeln())
        XCTAssertEqual(erg.berechneteZeugnisnote, 2)
        XCTAssertEqual(erg.zeugnisnote, 1)
        XCTAssertTrue(erg.rechenweg.contains { $0.contains("von Hand") })
    }

    func testPunkteSkala() {
        let k = KategorieDaten(name: "Klausuren", gewicht: 1)
        let e = [11.0, 10.0].map { EintragDaten(leistungTitel: "x", kategorieID: k.id, berechneterWert: $0) }
        let erg = Notenrechner.berechne(kategorien: [k], eintraege: e, regeln: Rechenregeln(skala: .punkte15))
        XCTAssertEqual(erg.berechneteZeugnisnote, 11)
    }
}

final class ImportTests: XCTestCase {
    func testHelpDesk() throws {
        let json = """
        {"format":"help-desk/prozessnoten","version":1,"skala":"note1bis6",
         "schueler":[{"id":"s1","vorname":"Anna","nachname":"Müller"},{"id":"s2","vorname":"Ben","nachname":"Schulz"}],
         "bewertungen":[{"titel":"Projekt","datum":"2026-11-10","kategorie":"Prozessnoten","gewicht":2,"halbjahr":1,
           "noten":[{"schuelerId":"s1","note":"2+"},{"schuelerId":"s2","prozent":72},{"vorname":"Cem","nachname":"Kaya","note":3,"fehlt":false}]}]}
        """
        let p = try HelpDeskImport.lese(Data(json.utf8))
        XCTAssertEqual(p.bewertungen.count, 1)
        let b = p.bewertungen[0]
        XCTAssertEqual(b.gewicht, 2)
        XCTAssertEqual(b.eintraege[0].vorname, "Anna")
        XCTAssertEqual(b.eintraege[0].wert, .note("2+"))
        XCTAssertEqual(b.eintraege[1].wert, .prozent(72))
        XCTAssertEqual(b.eintraege[2].wert, .note("3.0"))
        let r = Rechenregeln()
        let s = Notenschluessel.standard(fuer: r, mitTendenzen: false)
        XCTAssertEqual(umrechnen(.prozent(72), maxPunkte: nil, schluessel: s, regeln: r), 2)
        XCTAssertEqual(umrechnen(.note("3.0"), maxPunkte: nil, schluessel: s, regeln: r), 3)
        XCTAssertNotNil(b.datum)
    }

    func testBeispielDateiAusDocs() throws {
        let url = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Docs/beispiel-helpdesk.json")
        let p = try HelpDeskImport.lese(try Data(contentsOf: url))
        XCTAssertEqual(p.bewertungen.count, 2)
        XCTAssertTrue(p.bewertungen[0].eintraege[2].fehlt)
        XCTAssertEqual(p.bewertungen[1].eintraege[2].vorname, "Clara")
    }

    func testHelpDeskFalschesFormat() {
        XCTAssertThrowsError(try HelpDeskImport.lese(Data(#"{"format":"x","version":1,"bewertungen":[]}"#.utf8)))
    }

    func testNamensabgleich() {
        let k = [
            Namensabgleich.Kandidat(id: UUID(), vorname: "Jörg", nachname: "Weiß"),
            Namensabgleich.Kandidat(id: UUID(), vorname: "Anna-Lena", nachname: "Meier"),
        ]
        XCTAssertEqual(Namensabgleich.finde(vorname: "jorg", nachname: "weiss", externeID: nil, in: k), k[0].id)
        XCTAssertEqual(Namensabgleich.finde(vorname: "Meier", nachname: "Anna-Lena", externeID: nil, in: k), k[1].id)
        XCTAssertNil(Namensabgleich.finde(vorname: "Tom", nachname: "Meier", externeID: nil, in: k))
    }

    func testCSV() {
        let csv = "\u{FEFF}Nachname;Vorname;Erreichte Punkte\r\nMüller;Anna;\"38,5\"\r\nSchulz;Ben;\r\n"
        let t = CSVImport.lese(csv)
        XCTAssertEqual(t.kopf, ["Nachname", "Vorname", "Erreichte Punkte"])
        XCTAssertEqual(t.zeilen.count, 2)
        let z = CSVImport.vorschlag(fuer: t.kopf)
        XCTAssertEqual(z.nachname, 0); XCTAssertEqual(z.vorname, 1); XCTAssertEqual(z.punkte, 2)
        let b = CSVImport.zuBewertung(t, zuordnung: z, titel: "KA", maxPunkte: 50)
        XCTAssertEqual(b.eintraege[0].wert, .punkte(38.5))
        XCTAssertTrue(b.eintraege[1].fehlt)
    }

    func testCSVVollerName() {
        let t = CSVImport.lese("Name,Score\n\"Müller, Anna\",12\nBen Schulz,9\n")
        let z = CSVImport.vorschlag(fuer: t.kopf)
        let b = CSVImport.zuBewertung(t, zuordnung: z, titel: "T", maxPunkte: 20)
        XCTAssertEqual(b.eintraege[0].nachname, "Müller")
        XCTAssertEqual(b.eintraege[1].vorname, "Ben")
    }
}

final class NotenschlussTests: XCTestCase {
    func testUebersicht() {
        var kal = Calendar(identifier: .gregorian); kal.timeZone = TimeZone(identifier: "Europe/Berlin")!
        let heute = kal.date(from: DateComponents(year: 2027, month: 1, day: 10))!
        let ns = kal.date(from: DateComponents(year: 2027, month: 1, day: 15))!
        let a = UUID()
        let p = Notenschlussplaner.uebersicht(
            notenschluss: ns, heute: heute,
            leistungen: [.init(titel: "KA3", datum: nil, geplant: false, ohneEintrag: [], fehlend: [a])],
            schuelerNamen: [a: "Anna Müller"], kalender: kal)
        XCTAssertEqual(p[0].text, "Noch 5 Tage bis Notenschluss.")
        XCTAssertEqual(p[0].dringlichkeit, .dringend)
        XCTAssertTrue(p[1].text.contains("Anna Müller"))
    }
}
