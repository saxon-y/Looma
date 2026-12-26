# Sketch import

Sketch import turns a whiteboard sketch, paper flowchart, or screenshot of an older diagram into an editable vector flowchart.

## Where to start

- Workspace: **Sketch import**
- Canvas top bar: **Restore from image** (edit access required)

You can drag and drop, pick a file, or paste with `Ctrl/Cmd+V`. Supported formats are PNG, JPEG, and WebP.

## Recognition and confirm

The service detects shape types, text, groups, connectors, and branch labels, then normalizes the layout. Before writing to the canvas, you can compare the original image with the vector preview.

On the canvas you can append to the current diagram or replace it. The whole batch can be undone in one step. From the workspace, recognition can create a new document directly.

## Configuration

Sketch import uses the multimodal models configured in Settings → AI models. The feature stays unavailable until at least one model is enabled. You can enable one primary model and one backup; if the primary model fails or times out, the server retries with the backup.
