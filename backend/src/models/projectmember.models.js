import mongoose, { Schema } from "mongoose";
import { AvailableUserRole, UserRolesEnum } from "../utils/constants.js";

const projectMemberSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    role: {
      type: String,
      enum: AvailableUserRole,
      default: UserRolesEnum.MEMBER,
    },
    // Chat me maine aakhri baar kab padha (unread count ke liye)
    chatLastReadAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// Har permission check isi query se hota hai: { project, user }
// unique: ek user ek project me sirf ek baar member ho sakta hai.
// Purane DB me index badalne ke liye ek baar: npm run migrate:unique-members
projectMemberSchema.index({ project: 1, user: 1 }, { unique: true });
projectMemberSchema.index({ user: 1 });

export const ProjectMember = mongoose.model(
  "ProjectMember",
  projectMemberSchema,
);
