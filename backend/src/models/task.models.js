import mongoose, { Schema } from "mongoose";
import { AvailableTaskStatues, TaskStatusEnum } from "../utils/constants.js";

const taskSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: String,
    project: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    // Abhi wale member ko task kab mila (apne aap set hota hai).
    // Deadline nikalne ke BAAD mila task uske on-time score me nahi ginte.
    assignedAt: {
      type: Date,
    },

    // Ye task in tasks ke complete hone ka intezaar karta hai.
    // Ulta rishta ("blocking tasks") alag save nahi hota, isi se nikalta hai.
    dependencies: [
      {
        type: Schema.Types.ObjectId,
        ref: "Task",
      },
    ],

    // Haath se lagaya blocker, jaise "Client se logo nahi mila".
    // Khaali = koi blocker nahi. Isliye alag isBlocked field ki zaroorat nahi.
    blockerReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    // Aakhri rukawat kab hati. Deadline nikalne ke baad khula task member
    // ke on-time score me nahi ginte.
    unblockedAt: {
      type: Date,
    },

    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    status: {
      type: String,
      enum: AvailableTaskStatues,
      default: TaskStatusEnum.TODO,
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },

    dueDate: {
      type: Date,
    },

    // Pehli extension approve hone se pehle ki deadline. Khaali = kabhi nahi badhi.
    originalDueDate: {
      type: Date,
      default: null,
    },

    // Deadline badhane ki saari requests (poori history)
    extensionRequests: {
      type: [
        new Schema(
          {
            requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
            currentDueDate: { type: Date, required: true },
            requestedDueDate: { type: Date, required: true },
            reason: { type: String, required: true, trim: true, maxlength: 500 },
            // cancelled = member ne wapas li, ya request ka matlab hi nahi raha
            status: {
              type: String,
              enum: ["pending", "approved", "rejected", "cancelled"],
              default: "pending",
            },
            note: { type: String, trim: true, maxlength: 500, default: "" },
            decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
            decidedAt: { type: Date },
          },
          { timestamps: { createdAt: true, updatedAt: false } },
        ),
      ],
      default: [],
    },

    // Task kab complete hua (analytics ke liye) - apne aap set hota hai
    completedAt: {
      type: Date,
      default: null,
    },

    // Kis deadline ke liye reminder bhej chuke hain (duplicate na jaaye).
    // Deadline badli to ye match nahi karega aur naya reminder jaayega.
    reminders: {
      dueSoonFor: { type: Date, default: null },
      overdueFor: { type: Date, default: null },
      // Admin ko review yaad dilaya: kis submission ke liye aur kab
      reviewFor: { type: Schema.Types.ObjectId, default: null },
      reviewSentAt: { type: Date, default: null },
    },

    // Submission ka round. Reopen hone par +1 hota hai, taaki purana
    // "approved" submission naye submission ko na roke.
    currentCycle: {
      type: Number,
      default: 1,
      min: 1,
    },

    // Kab, kisne aur kyun reopen kiya (poori history)
    reopens: {
      type: [
        {
          reason: { type: String, required: true, trim: true, maxlength: 1000 },
          reopenedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
          reopenedAt: { type: Date, default: Date.now },
          // Is reopen se kaunsa round shuru hua
          cycle: { type: Number, required: true },
          previousCompletedAt: { type: Date, default: null },
        },
      ],
      default: [],
    },

    // Member hat gaya par uska submission review me hai: changes chahiye
    // hue to task is member ko jaayega
    handoverTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    attachments: {
  type: [
    {
      filename: {
        type: String,
        required: true,
      },

      url: {
        type: String,
        required: true,
      },

      // Local storage par file ka path (Cloudinary par null)
      localPath: {
        type: String,
        default: null,
      },

      // Cloudinary par file ki id (delete karne ke liye)
      publicId: {
        type: String,
        default: null,
      },

      resourceType: {
        type: String,
        default: null,
      },

      mimetype: {
        type: String,
      },

      size: {
        type: Number,
      },

      uploadedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },

      uploadedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  default: [],
},
links: {
  type: [
    {
      title: {
        type: String,
        trim: true,
        default: "",
      },
      url: {
        type: String,
        required: true,
        trim: true,
      },
      addedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
      addedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  default: [],
},
submissions: {
    type: [
        {
            submittedBy: {
                type: Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },

            files: [
                {
                    filename: {
                        type: String,
                        required: true,
                    },

                    url: {
                        type: String,
                        required: true,
                    },

                    localPath: {
                        type: String,
                        default: null,
                    },

                    publicId: {
                        type: String,
                        default: null,
                    },

                    resourceType: {
                        type: String,
                        default: null,
                    },

                    mimetype: String,

                    size: Number,

                    // File content ka SHA-256 - do attempts compare karte waqt
                    // "file sach me badli ya wahi dobara daali" isi se pata chalta hai.
                    // Purani submissions me null hoga (tab size se compare hota hai).
                    checksum: {
                        type: String,
                        default: null,
                    },
                },
            ],

            // Files ke saath (ya bina files ke) links bhi -
            // GitHub repo, Figma, Google Drive, deployed site...
            links: {
                type: [
                    {
                        title: { type: String, trim: true, default: "" },
                        url: { type: String, trim: true, required: true },
                    },
                ],
                default: [],
            },

            // Member ka chhota message (kya kiya, kya dhyan dena hai)
            note: {
                type: String,
                trim: true,
                maxlength: 1000,
                default: "",
            },

            submittedAt: {
                type: Date,
                // Date.now() (brackets ke saath) server start ka time fix kar deta tha
                default: Date.now,
            },

            status: {
                type: String,
                // cancelled = bina review ke band (member hataya gaya ya task reopen hua)
                enum: ["pending", "approved", "rejected", "cancelled"],
                default: "pending",
            },

            // Kaunse round ka submission hai (task.currentCycle)
            cycle: {
                type: Number,
                default: 1,
            },

            // Submit karte waqt task ki deadline kya thi (null = deadline nahi thi).
            // Default jaan-boojh kar nahi hai: purani submissions me field hi nahi hai.
            dueDate: {
                type: Date,
            },

            feedback: {
                type: String,
                trim: true,
                maxlength: 2000,
                default: "",
            },

            reviewedBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
},

reviewedAt: {
    type: Date,
},
        },
    ],
    default: [],
},
  },
  // optimisticConcurrency: do log ek saath same task badlein to doosra save
  // 409 error deta hai, chup-chaap pehle ka kaam overwrite nahi karta
  { timestamps: true, optimisticConcurrency: true },
);

// Status "completed" hote hi completedAt set, wapas khulne par hata do.
// (Kanban, Edit, Review - sab task.save() use karte hain, isliye ek jagah kaafi hai)
// Pending extension request ka ab matlab nahi raha -> band karo (delete nahi)
taskSchema.methods.closePendingExtension = function () {
  for (const request of this.extensionRequests) {
    if (request.status !== "pending") continue;
    request.status = "cancelled";
    request.decidedAt = new Date();
  }
};

taskSchema.pre("save", function () {
  // Request us member ki thi jiske paas task tha
  if (!this.isNew && this.isModified("assignedTo")) this.closePendingExtension();
  if (this.isModified("status") && this.status === "completed") this.closePendingExtension();

  if (this.isModified("assignedTo")) {
    this.assignedAt = this.assignedTo ? new Date() : undefined;
    if (!this.isNew) {
      // Naye member ko deadline reminder fir se jaana chahiye
      this.set("reminders.dueSoonFor", null);
      this.set("reminders.overdueFor", null);
    }
  }

  if (this.isNew || this.isModified("status")) {
    if (this.status === "completed") {
      this.completedAt = this.completedAt || new Date();
    } else {
      this.completedAt = null;
    }
  }
});

// Project ke tasks jaldi dhoondne ke liye (sabse zyada use hone wali query)
taskSchema.index({ project: 1, createdAt: -1 });
taskSchema.index({ assignedTo: 1, status: 1 });
// "Is task ka intezaar kaun kar raha hai" jaldi milne ke liye
taskSchema.index({ dependencies: 1 });
// My Tasks ka "Created by me" tab
taskSchema.index({ assignedBy: 1, createdAt: -1 });

// Review Inbox: pending submissions / extension requests
taskSchema.index({ project: 1, "submissions.status": 1 });
taskSchema.index({ project: 1, "extensionRequests.status": 1 });

export const Task = mongoose.model("Task", taskSchema);
