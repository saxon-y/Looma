# Drawing on the canvas

Choose a type when you create a document. The left toolbar then shows that type’s common shapes first. Other tools live under **More**. Edit access is required to create or change shapes. Viewers and commenters can still select, pan, and use the laser pointer. The type cannot change later; create another document if you need a different kind.

## Selection and view

- `V` select and marquee
- `Shift+V` lasso select
- `H` hand pan, or hold Space and drag
- Zoom with the wheel or the bottom controls, roughly `10%–400%`
- `Ctrl/Cmd+0` fit the canvas

Alignment guides and snapping appear while you drag a node. The bottom bar can also toggle the grid and grid snapping.

## Flowchart shapes

Looma provides these standard shapes:

- Start / end (`O`)
- Process (`R`)
- Decision (`D`)
- Input / output
- Subprocess
- Text (`T`)
- Group frame (`F`)

Choose a tool, then click or drag on the canvas. Double-click a node, or select it and type, to edit the label inline. Text wraps and grows the node downward.

When a single node is selected, `+` handles appear on four sides so you can extend and connect a downstream node in one step.

Dropping a node into a group frame assigns it to that frame. Moving the frame moves its children with it.

## Whiteboard

The whiteboard toolbar is sticky note, rectangle, ellipse, text, freehand, connector, and image. New connectors default to straight lines. Whiteboards do not show the `+` extend handles. AI diagram generates whiteboard shapes.

**More** still offers:

- Line (`Shift+L`)
- Eraser (`E`)
- Fill (`B`): click a shape to apply the current fill color
- Diamond and group frame
- Web embed: enter an `https://` address and place it on the canvas

A flowchart can still use sticky notes, freehand, images, and embeds from **More**. Freehand strokes stay selectable and movable. The eraser deletes shapes under the pointer.

## Other types

- **Swimlane**: starts with a pool and two lanes. The toolbar shows connector, lane, process, decision, text, and pool.
- **Mind map**: starts with a central topic. Select a topic, then press `Tab` for a child or `Enter` for a sibling.
- **Organization chart**: starts with a root role. Select a role, then press `Tab` for a report or `Enter` for a peer.
- **UML**: class, actor, use case, note, and text are on the main bar; package and component are under **More**.
- **ER**: entity, attribute, relation, and connector are on the main bar.
- **BPMN**: start event, task, exclusive gateway, end event, and connector are on the main bar; parallel gateway, intermediate event, pool, and lane are under **More**.
- **Gantt**: starts with a timeline and two tasks. The toolbar shows task bar, milestone, timeline, and text.

The sample template currently creates flowcharts only. AI diagram follows the current document type.

## Connectors

Press `L` for connector mode. Each node has four anchors that follow its position, so connectors stay attached when a node moves. Connectors support:

- Orthogonal (default), straight, and curved routes
- Start / end arrows: none, filled, or hollow
- Solid, dashed, or dotted lines

Double-click the middle of a connector to edit a branch label such as “Yes / No”.

## Editing

- `Ctrl/Cmd+D` duplicate selected nodes
- `Ctrl/Cmd+G` group or ungroup
- `Delete` / `Backspace` delete the selection
- Right-click to add a comment, duplicate, bring forward, send back, or delete

See [Styles and layout](styles.md) for alignment, and [Shape library](library.md) for reusable groups.
