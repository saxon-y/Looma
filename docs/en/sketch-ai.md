# AI diagram

AI diagram turns an image, Markdown, or a text description into an editable vector diagram of the selected type. Valid Mermaid is still parsed locally for flowcharts only.

## Where to start

- Workspace: **AI diagram**, then choose a diagram type
- Canvas top bar: **AI diagram** (edit access required; uses the current document type)

The dialog has two tabs:

- **Image**: drag and drop, pick a file, or paste with `Ctrl/Cmd+V`. PNG, JPEG, and WebP are supported.
- **Text**: describe the diagram, or paste Markdown / Mermaid.

You can add an optional hint, for example that dashed boxes are stage groups, or that English terms should be kept.

## Generate and confirm

Images are recognized for the selected type’s shapes, text, groups, and connectors. Text is turned into the nodes and relations that type needs. Mind maps and organization charts use tree layout; Gantt charts use task bars. Valid Mermaid flowcharts are parsed first; if parsing fails, the model interprets the source. Other types do not use local Mermaid parsing.

Before writing to the canvas, you can compare the original material with the vector preview.

On the canvas you can append to the current diagram or replace it. The whole batch can be undone in one step. From the workspace, generation can create a new document directly.

A generation that calls a model counts against the current workspace AI quota. Local parsing of valid Mermaid does not. See [Plans and quotas](billing.md).

## Configuration

AI diagram uses the models configured in Settings → AI models. Image recognition needs multimodal support; text generation only needs text. Image recognition and ordinary text generation stay unavailable until at least one model is enabled. Valid Mermaid text can still be parsed without a configured model. You can enable one primary model and one backup; if the primary model fails or times out, the server retries with the backup.
