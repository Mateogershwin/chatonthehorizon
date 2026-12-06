export function canChangeMemberBadge(actor: { id: string; isTrueOwner: boolean }, target: { id: string; badges: string[] }, badge: string) {
  const targetIsOwner = target.badges.includes("owner");
  if (targetIsOwner && target.id !== actor.id) return false;
  if (badge === "owner") return actor.isTrueOwner && target.id === actor.id;
  return true;
}