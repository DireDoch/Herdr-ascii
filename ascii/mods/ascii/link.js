// Ctrl-click on a picture's or a PDF's path in a terminal: show it in the Images panel.
// Which paths come here: link_handlers in mod.json (view/formats.js LINK_PATTERN).
import { openImage } from "./ui/panels.js";

export function handleLink({ link }) {
  if (link.kind !== "file" || !link.path) return "pass"; // on another machine, or gone
  openImage(link.path);
  return "handled";
}
