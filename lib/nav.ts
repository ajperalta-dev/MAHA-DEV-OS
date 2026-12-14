export const pages = [
  "Overview",
  "CRM",
  "Sales",
  "Projects",
  "Tasks",
  "People",
  "Teams",
  "Catalog",
  "Resources",
  "Finance",
  "Partners",
  "Recurring",
  "Knowledge",
  "Intelligence",
  "Settings",
];
export function pageFor(path: string[] = []) {
  return path.length === 0
    ? "Overview"
    : path.length === 1
      ? pages.find((p) => p.toLowerCase() === path[0])
      : undefined;
}
export type Org = { id: string; name: string; roles: string[] };
