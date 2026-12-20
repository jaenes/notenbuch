// swift-tools-version:5.10
import PackageDescription

let package = Package(
    name: "NotenbuchKern",
    defaultLocalization: "de",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "NotenbuchKern", targets: ["NotenbuchKern"])
    ],
    targets: [
        .target(name: "NotenbuchKern"),
        .testTarget(name: "NotenbuchKernTests", dependencies: ["NotenbuchKern"])
    ]
)
