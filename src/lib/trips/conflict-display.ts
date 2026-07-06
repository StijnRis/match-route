export function formatConflictActionText(
  actionType: string,
  payload: Record<string, unknown> | null | undefined,
): string {
  if (!payload) return "";

  if (typeof payload.description === "string" && payload.description.trim()) {
    return payload.description;
  }
  if (typeof payload.summary === "string" && payload.summary.trim()) {
    return payload.summary;
  }
  if (typeof payload.prompt === "string" && payload.prompt.trim()) {
    return payload.prompt;
  }
  if (typeof payload.resolution === "string" && payload.resolution.trim()) {
    return payload.resolution;
  }
  if (typeof payload.response === "string" && payload.response.trim()) {
    return payload.response;
  }

  if (actionType === "group_notified") {
    return "Group notified about this conflict.";
  }

  return "";
}

export function formatConflictActionLabel(actionType: string): string {
  switch (actionType) {
    case "group_notified":
      return "Group notified";
    case "prompt_sent":
      return "Prompt sent";
    case "user_response":
      return "Member responded";
    case "resolved":
      return "Resolved";
    default:
      return actionType.replace(/_/g, " ");
  }
}
