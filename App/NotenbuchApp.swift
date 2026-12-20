import SwiftUI
import SwiftData

@main
struct NotenbuchApp: App {
    let container: ModelContainer

    init() {
        let schema = Schema(Schema1.modelle)
        // Mit iCloud-Entitlement wird automatisch über CloudKit synchronisiert (private Datenbank des Nutzers).
        // Fehlt es (z. B. ohne Developer-Team), läuft die App lokal weiter.
        let cloud = ModelConfiguration(schema: schema, cloudKitDatabase: .automatic)
        if let c = try? ModelContainer(for: schema, configurations: cloud) {
            container = c
        } else {
            let lokal = ModelConfiguration(schema: schema, cloudKitDatabase: .none)
            container = try! ModelContainer(for: schema, configurations: lokal)
        }
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .modelContainer(container)
        #if os(macOS)
        .defaultSize(width: 1200, height: 800)
        #endif
    }
}
