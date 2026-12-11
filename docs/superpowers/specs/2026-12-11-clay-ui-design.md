# Clay UI: Design

Status: approved 2026-12-11, with the visual style changed to claymorphism at the user's request.

## Intent

Make the sign-in and editor screens look and feel designed. Saving, running and the data model do not change.

## Approaches

1. **Restyle the existing components with plain CSS. Chosen.** Smallest change, no UI library.
2. Adopt a component library. Rejected: more weight, and clay would mean overriding most of it.

## Look

- Claymorphism: puffy, rounded shapes with a soft outer shadow and inner light and shade. Pressed items sink in.
- Periwinkle background, pale clay panels, ink text, and a dark indigo editor so that code stays readable.
- Sky blue and amber are the two pointers. Amber is also Run.
- Fredoka for headings and buttons, Nunito for text, JetBrains Mono for code. All are self-hosted.

## Sign-in

"codiee" is an array of six clay tiles. Pointer i searches from the left until it matches pointer j on the second "e". It plays once, and is skipped when reduced motion is preferred.

## Editor

- Panels resize by dragging or arrow keys. The sidebar can be hidden. Both are remembered on the device.
- File badges for JS, TS and PY. The folder path shows above the code.
- An error offers a button to go to its line, while that file is open.
- One button switches between Run and Stop.
- With no file open, buttons start a new file in each language, named "untitled".
- Your photo, name and Sign out sit at the bottom of the sidebar.
