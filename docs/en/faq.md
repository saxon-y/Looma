# FAQ

## Why can guests only view?

A share link can open the document, but commenting and editing require a registered account. Even if the link is set to comment or edit, a signed-out guest can only view. See [Sharing and roles](sharing.md).

## Why is AI diagram unavailable?

Image recognition and ordinary text generation need at least one enabled model in **Settings → AI models**. Valid Mermaid text can still be parsed without a configured model. See [AI diagram](sketch-ai.md).

## Why are comment pins missing from exports?

SVG, PNG, PDF, and PPTX export canvas shapes and connectors only. Remote cursors and comment pins stay out, so the file is ready for the next step of the work.

## Does my personal library sync to teammates?

No. The personal library stays in this browser. Public shapes are available to every editor. To share a group, copy the nodes, export JSON, or share the document.

## Does the interface language rewrite node text?

No. Each collaborator can use a different interface language. Node text, comments, and titles stay in the author’s original language.

## How do I host Looma myself?

Use Docker Compose in the repository to start the app, MySQL, and Redis together. See [Self-hosting](self-host.md).
