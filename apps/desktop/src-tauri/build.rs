fn main() {
    // Naming the app commands gives each one a permission (`allow-start-handoff`, ...), so
    // capabilities/remote-app.json can grant exactly these three to the hosted site and the
    // bundled loader page gets none (docs/11 section 6). Tauri refuses app commands from a
    // remote page unless a capability names them.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "start_handoff",
            "cancel_handoff",
            "open_external",
        ]),
    ))
    .expect("failed to run tauri-build");
}
