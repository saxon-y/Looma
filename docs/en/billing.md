# Plans and quotas

Looma uses one personal account for sign-in. The plan decides which workspace you can use, and whose quota is charged for documents and AI diagrams.

This page is the baseline billing policy for a hosted site. Prices and quotas can change later. The split between personal and organization billing stays the same.

## Three plans

| Plan | Billed to | Workspace | Baseline price |
| --- | --- | --- | --- |
| Personal Free | Personal account | Personal space | ¥0 |
| Personal Pro | Personal account | Personal space | ¥29 / month, or ¥290 / year |
| Enterprise | Organization | Organization space | ¥49 / seat / month, minimum 3 seats |

Personal Free and Personal Pro apply only to the personal space. Enterprise applies only to that organization space. Joining an organization does not upgrade the personal space. Buying Personal Pro does not grant an organization seat.

## Workspaces and usage

- Creating a document or running AI diagram in the personal space charges that account’s personal quota
- Creating a document or running AI diagram in an organization space charges that organization’s quota pool
- People invited to a single document do not take an organization seat, and do not switch billing to their personal quota
- One person can keep a personal plan and also belong to one or more organizations

The workspace top bar can switch between the personal space and organization spaces you have joined. See [Workspace](workspace.md).

## Baseline quotas

Document count includes documents that are not in trash. AI diagram usage is counted by calendar month and resets on the first day of each month. Local parsing of valid Mermaid does not count as an AI generation.

| Item | Personal Free | Personal Pro | Enterprise |
| --- | --- | --- | --- |
| Documents | 15 | 200 | Unlimited |
| AI diagrams | 10 / month | 150 / month | 80 / seat / month, shared in the organization |
| Seats | None | None | Active members who accepted an invite, minimum 3 seats |
| Collaboration and export | Included | Included | Included |

Enterprise AI generations go into a shared pool. A 3-seat organization has 240 generations per month. The first version does not set a per-member cap.

## Limits and expiry

After the document limit is reached, existing documents can still be opened, edited, shared, and exported. New documents and duplicates cannot be created.

After the AI limit is reached, drawing and local Mermaid parsing still work. Model-backed AI diagram runs stop.

When Personal Pro expires, the account returns to Personal Free. Existing documents above the free limit stay, but new documents cannot be created.

When Enterprise expires or is suspended, the organization space becomes read-only: members can view and export, but cannot create documents or spend organization AI quota. Personal spaces stay unchanged.

## Seats and members

An organization seat is an active owner, admin, or member. A pending invite does not take a seat. Accepting the invite takes one seat.

Removing a member frees the seat immediately. Documents that person created in the organization stay with the organization.

Guests and people invited to a single document do not take seats.

## Self-hosting

A self-hosted deployment does not enable online checkout by default, and does not enforce the document or AI limits above. The site keeps using the models configured by its operator. If hosted billing is turned on later, usage still follows the same subject and workspace rules.

## Current status

The product already stores personal plan fields, organizations, workspace switching, invites, and usage records. Online payment, writing the limits above, and blocking over-quota actions will follow this policy. Until then, the usage page shows used counts, and limits appear as unset.
