use tauri::WebviewWindow;

/// Tells WebView2 whether the window's page is on screen. Hiding a Tauri window leaves the page
/// drawing: an animation on it kept the GPU process and a renderer busy behind a window nobody
/// saw. Not visible, the page reports itself hidden and stops producing frames; it keeps its state.
pub(crate) fn set_visible(window: &WebviewWindow, visible: bool) -> Result<(), String> {
    window
        .with_webview(move |platform| {
            // SAFETY: `with_webview` runs on the WebView2 UI thread with a live controller.
            if let Err(error) = unsafe { platform.controller().SetIsVisible(visible) } {
                eprintln!("failed to set WebView2 visibility: {error}");
            }
        })
        .map_err(|error| error.to_string())
}
