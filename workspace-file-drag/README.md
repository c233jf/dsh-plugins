# Workspace file drag

Drag a file or folder out of the workspace file tree, or an open file's tab in
the right sidebar, and drop it on the message composer. The composer receives
the same `@path` reference the `@` menu inserts for that entry: an atomic
reference chip you can send, and a sent message whose file or folder is a
recognized reference.

## Use it

1. Open a Session whose workspace holds the files you want to reference.
2. Show the workspace file tree: open the **Files** view in the right sidebar,
   or a file preview's navigator beside the preview.
3. Press the primary button on a file or folder row and drag it onto the
   composer capsule.
4. Drop it. The composer gains the reference chip and a separating space, ready
   for the rest of your message.

## Drag an open file tab

The tabs across the top of the right sidebar name the files open in this
Session. Press the primary button on a file tab's title, drag it onto the
composer capsule, and release: the composer gains that file's reference chip,
and the tab stays open in its strip. The close button on a tab is not a drag
handle.

The tabs keep their own gestures inside the sidebar: dragging a tab within the
strip still reorders it, and dragging it elsewhere still floats it as before.
Once the pointer reaches a composer capsule, the drag belongs to the reference
drop: releasing there inserts the chip, and releasing anywhere else cancels the
drag instead of floating the tab. Page tabs such as the Files guide are not
file entries and keep the host's gestures.

Folders keep a trailing separator and become the same folder chip the `@` menu
inserts (`@src/`). A path containing spaces is written with the quoted
`@"path with spaces"` form, matching the host's own grammar. The reference is
inserted at the composer's caret, or at the end of the draft when the editor
holds no selection, and the caret returns to the composer, so you can keep
typing the message without clicking back into it.

After sending, a referenced file opens in the sidebar when clicked, and a
referenced folder shows as a folder chip.

## What stays the same

- Clicking a row still opens that file.
- Dragging an OS file onto the composer still uploads it as an attachment; this
  plugin only handles its own workspace rows.
- Dropping anywhere other than a composer capsule does nothing.
- The `@` menu remains the keyboard path for inserting references.

## Behavior and limits

- A row becomes draggable only while the primary button is pressed on it, and is
  inert again when the gesture ends, so idle rows keep their normal selection
  and focus behavior.
- The drag works inside this application window. It does not hand a native file
  to another application, and it does not start a drag from the left sidebar's
  Session or Workspace rows.
- While a tree row is dragged over the capsule, the native drag image and the
  copy cursor are the drop feedback. While an open file tab is dragged over the
  capsule, the capsule shows a brand-colored outline.
- While the composer is busy sending a message, nothing is inserted: the drop is
  refused with a composer notice instead of being queued.
- Turning the plugin off removes the gesture and leaves drafts, attachments, and
  the `@` menu untouched.

## Compatibility

Built for DSH 0.3.0-rc.4. `package.json` declares `engines.dsh: ^0.3.0-rc.4`,
so a later 0.4 release refuses the bundle instead of loading it untested.
