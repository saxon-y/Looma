# Live collaboration

Looma syncs a document with Yjs and Hocuspocus. Node attributes merge by field, and node text merges by character.

## Presence

The top bar shows online members. The canvas shows remote cursors and selection outlines. A cursor fades after about 10 seconds of stillness. Click a member avatar to follow that viewport; local pan or zoom exits follow mode.

## Sync status

The top bar shows three states:

- Synced
- Syncing
- Offline · saved locally

While offline, unsent changes stay on the device. Closing the page then asks for confirmation.

## Undo

The undo stack records only local actions. `Ctrl/Cmd+Z` does not revert someone else’s edits. A continuous node drag becomes one undo step when you release the pointer.

## Language

Each collaborator can use a different interface language. Node text, comments, and document titles stay in the author’s original language.
