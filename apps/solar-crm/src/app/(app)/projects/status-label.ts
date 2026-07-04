/** Human-readable label for a ProjectStatus enum value (NewLead → New Lead). */
export function statusLabel(status: string): string {
  return status.replace(/([a-z])([A-Z])/g, '$1 $2');
}
