import { ProjectMember } from "../models/projectmember.models.js";
import { UserRolesEnum } from "./constants.js";

// Is task ka review kaun karega?
// 1. Jisne task diya, agar wo abhi bhi is project ka admin hai
// 2. Warna project ke saare admins (task dene wala hat gaya / member ban gaya)
// Khud ka submission khud ko yaad dilane se pehle doosre admin ko dhoondte hain.
export const pickReviewers = (adminIds, { assignedBy, submittedBy }) => {
  const admins = adminIds.map(String);
  const owner = assignedBy?.toString();
  const submitter = submittedBy?.toString();

  if (owner && owner !== submitter && admins.includes(owner)) return [owner];

  const others = admins.filter((id) => id !== submitter);
  return others.length ? others : admins;
};

export const getAdminIds = async (projectId) => {
  const admins = await ProjectMember.find({ project: projectId, role: UserRolesEnum.ADMIN })
    .select("user")
    .lean();
  return admins.map((m) => m.user.toString());
};
