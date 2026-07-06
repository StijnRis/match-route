/** Widget tools that wait for the user to submit before the AI should continue. */
export const INTERACTION_WIDGET_TOOL_NAMES = [
  "showPoll",
  "showSwipeDeck",
  "showVibeSlider",
] as const;

export type InteractionWidgetToolName =
  (typeof INTERACTION_WIDGET_TOOL_NAMES)[number];

export function isInteractionWidgetTool(
  toolName: string,
): toolName is InteractionWidgetToolName {
  return (INTERACTION_WIDGET_TOOL_NAMES as readonly string[]).includes(toolName);
}
