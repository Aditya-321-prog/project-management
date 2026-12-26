import mongoose from "mongoose";

// ==========================================================
// Task page ki aggregation: ek hi query me task + users + checklist + submissions
//
// Sirf DB se data laane ka kaam. Kaun kya dekh sakta hai, ye
// task.service.js ka getTaskDetails decide karta hai.
// ==========================================================
export const taskDetailsPipeline = (taskId, projectId) => [
  // 1. Find the task (sirf isi project ka)
  {
    $match: {
      _id: new mongoose.Types.ObjectId(taskId),
      project: new mongoose.Types.ObjectId(projectId),
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "assignedTo",
      foreignField: "_id",
      as: "assignedToUser",
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "assignedBy",
      foreignField: "_id",
      as: "assignedByUser",
    },
  },
  {
    $lookup: {
      from: "subtasks",
      localField: "_id",
      foreignField: "task",
      as: "subtasks",
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "subtasks.createdBy",
      foreignField: "_id",
      as: "subtaskCreators",
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "submissions.submittedBy",
      foreignField: "_id",
      as: "submissionUsers",
    },
  },
  {
    $lookup: {
      from: "users",
      localField: "submissions.reviewedBy",
      foreignField: "_id",
      as: "reviewUsers",
    },
  },
  {
    $addFields: {
      assignedTo: {
        $arrayElemAt: ["$assignedToUser", 0],
      },
      assignedBy: {
        $arrayElemAt: ["$assignedByUser", 0],
      },
    },
  },
  {
    $addFields: {
      subtasks: {
        $map: {
          input: "$subtasks",
          as: "subtask",
          in: {
            $mergeObjects: [
              "$$subtask",
              {
                createdBy: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$subtaskCreators",
                        as: "creator",
                        cond: {
                          $eq: ["$$creator._id", "$$subtask.createdBy"],
                        },
                      },
                    },
                    0,
                  ],
                },
              },
            ],
          },
        },
      },
    },
  },
  {
    $addFields: {
      submissions: {
        $map: {
          input: {
            $ifNull: ["$submissions", []],
          },
          as: "submission",
          in: {
            $mergeObjects: [
              "$$submission",
              {
                submittedBy: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$submissionUsers",
                        as: "user",
                        cond: {
                          $eq: ["$$user._id", "$$submission.submittedBy"],
                        },
                      },
                    },
                    0,
                  ],
                },
                reviewedBy: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$reviewUsers",
                        as: "user",
                        cond: {
                          $eq: ["$$user._id", "$$submission.reviewedBy"],
                        },
                      },
                    },
                    0,
                  ],
                },
              },
            ],
          },
        },
      },
    },
  },
  {
    $project: {
      _id: 1,
      title: 1,
      description: 1,
      status: 1,
      // Ye 3 fields pehle missing the - Task Details page par
      // priority khaali aur "No due date" hi dikhta tha
      priority: 1,
      dueDate: 1,
      completedAt: 1,
      currentCycle: { $ifNull: ["$currentCycle", 1] },
      originalDueDate: 1,
      extensionRequests: { $ifNull: ["$extensionRequests", []] },
      reopens: { $ifNull: ["$reopens", []] },
      dependencies: { $ifNull: ["$dependencies", []] },
      blockerReason: { $ifNull: ["$blockerReason", ""] },
      project: 1,
      createdAt: 1,
      updatedAt: 1,
      attachments: 1,
      links: 1,
      assignedTo: {
        _id: "$assignedTo._id",
        username: "$assignedTo.username",
        fullName: "$assignedTo.fullName",
        avatar: "$assignedTo.avatar",
      },
      // creator
      assignedBy: {
        _id: "$assignedBy._id",
        username: "$assignedBy.username",
        fullName: "$assignedBy.fullName",
        avatar: "$assignedBy.avatar",
      },
      // Subtasks
      subtasks: {
        $map: {
          input: {
            $ifNull: ["$subtasks", []],
          },
          as: "subtask",
          in: {
            _id: "$$subtask._id",
            title: "$$subtask.title",
            status: "$$subtask.status",
            isCompleted: "$$subtask.isCompleted",
            createdAt: "$$subtask.createdAt",
            updatedAt: "$$subtask.updatedAt",
            createdBy: {
              _id: "$$subtask.createdBy._id",
              username: "$$subtask.createdBy.username",
              fullName: "$$subtask.createdBy.fullName",
              avatar: "$$subtask.createdBy.avatar",
            },
          },
        },
      },
      // Submissions
      submissions: {
        $map: {
          input: {
            $ifNull: ["$submissions", []],
          },
          as: "submission",
          in: {
            _id: "$$submission._id",
            status: "$$submission.status",
            cycle: { $ifNull: ["$$submission.cycle", 1] },
            files: "$$submission.files",
            submittedAt: "$$submission.submittedAt",
            reviewedAt: "$$submission.reviewedAt",
            feedback: "$$submission.feedback",
            note: "$$submission.note",
            links: "$$submission.links",
            submittedBy: {
              _id: "$$submission.submittedBy._id",
              username: "$$submission.submittedBy.username",
              fullName: "$$submission.submittedBy.fullName",
              avatar: "$$submission.submittedBy.avatar",
            },
            reviewedBy: {
              _id: "$$submission.reviewedBy._id",
              username: "$$submission.reviewedBy.username",
              fullName: "$$submission.reviewedBy.fullName",
              avatar: "$$submission.reviewedBy.avatar",
            },
          },
        },
      },
    },
  },
];
