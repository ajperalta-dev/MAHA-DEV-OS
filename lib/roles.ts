export const roles = [
  "Owner",
  "Administrator",
  "Sales Partner",
  "Account Manager",
  "Consultant",
  "Project Manager",
  "Team Lead",
  "Collaborator",
  "Finance Manager",
  "Client",
] as const;
export const assignable = (owner: boolean) =>
  roles.filter(
    (r) =>
      r !== "Owner" &&
      (owner || !["Administrator", "Finance Manager"].includes(r)),
  );
