export const UserRolesEnum = {
  ADMIN: "admin",
  MEMBER: "member",
};

export const AvailableUserRole = Object.values(UserRolesEnum);

export const TaskStatusEnum = {
  TODO: "todo",
  IN_PROGRESS: "in_progress",
  IN_REVIEW: "in_review",
  COMPLETED: "completed",
};

export const AvailableTaskStatues = Object.values(TaskStatusEnum);