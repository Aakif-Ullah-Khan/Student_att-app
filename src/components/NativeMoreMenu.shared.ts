import type {
  MenuAction,
  NativeActionEvent,
} from "@expo/ui/community/menu";
import type { NativeMenuActionItem } from "./NativeMoreMenu.types";

/**
 * Recursively collects leaf/item `onPress` callbacks keyed by action id.
 */
export function buildActionHandlerMap(
  actions: NativeMenuActionItem[],
  target = new Map<string, () => void>()
): Map<string, () => void> {
  for (const action of actions) {
    if (action.onPress) {
      target.set(action.id, action.onPress);
    }
    if (action.subactions?.length) {
      buildActionHandlerMap(action.subactions, target);
    }
  }
  return target;
}

/**
 * Dispatches both item-level `onPress` and menu-level `onSelectAction`.
 */
export function dispatchCommunityMenuAction(
  event: NativeActionEvent,
  actions: NativeMenuActionItem[],
  onSelectAction?: (actionId: string) => void
): void {
  const actionId = event.nativeEvent.event;
  const handlers = buildActionHandlerMap(actions);
  handlers.get(actionId)?.();
  onSelectAction?.(actionId);
}

/**
 * Maps `NativeMenuActionItem` definitions to `@expo/ui/community/menu` actions.
 */
export function toCommunityMenuActions(
  actions: NativeMenuActionItem[]
): MenuAction[] {
  return actions.map((action) => ({
    id: action.id,
    title: action.title,
    image: action.sfSymbol,
    state:
      action.checked === undefined ? undefined : action.checked ? "on" : "off",
    attributes:
      action.destructive || action.disabled || action.hidden
        ? {
            destructive: action.destructive,
            disabled: action.disabled,
            hidden: action.hidden,
          }
        : undefined,
    displayInline: action.displayInline,
    subactions: action.subactions
      ? toCommunityMenuActions(action.subactions)
      : undefined,
  }));
}
