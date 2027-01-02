# FAQ

## Can I change the diagram type later?

No. The type is chosen when the document is created. Create another document if you need a different kind. When you import `.looma.json`, the file type must match the current document.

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

## Does joining an organization upgrade my personal space to Pro?

No. A personal plan applies only to the personal space. An organization plan applies only to that organization space. See [Plans and quotas](billing.md).

## Does a teammate invited to one document take an organization seat?

No. Seats count only organization members who accepted an invite. People invited to a single document do not take a seat, and usage stays on the workspace that owns the document.

## Are plan limits enforced yet?

Not yet. The product records document counts and AI diagram runs. Numeric limits are not written yet, and online checkout is not connected. See [Plans and quotas](billing.md) for the baseline.

## How do I host Looma myself?

Use Docker Compose in the repository to start the app, MySQL, and Redis together. A self-hosted site does not enable online checkout by default, and does not enforce the hosted plan limits. See [Self-hosting](self-host.md).
