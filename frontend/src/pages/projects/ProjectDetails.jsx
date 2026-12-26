import { useNavigate, useParams } from "react-router-dom";

import { useAuthStore } from "../../store/authStore";
import useProjectData from "../../hooks/useProjectData";
import useProjectSocket from "../../hooks/useProjectSocket";
import useProjectTasks from "../../hooks/useProjectTasks";
import { PageSkeleton } from "../../components/common/Skeleton";
import ActivityFeed from "../../components/activity/ActivityFeed";
import ProjectChat from "../../components/chat/ProjectChat";
import ProjectHeader from "../../components/projects/ProjectHeader";
import ProjectMembers from "../../components/projects/ProjectMembers";
import ProjectNotes from "../../components/projects/ProjectNotes";
import ProjectSettings from "../../components/projects/ProjectSettings";
import ProjectTaskList from "../../components/projects/ProjectTaskList";

// ==========================================================
// Project page: hooks se data lo, components ko do. Bas.
//
//   useProjectTasks   tasks aur unke actions
//   useProjectData    project, role, members, notes
//   useProjectSocket  live updates
// ==========================================================
export default function ProjectDetails() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const currentUser = useAuthStore((state) => state.user);

  const taskList = useProjectTasks(projectId);
  const data = useProjectData(projectId, taskList.setTasks);
  const { project, members, setMembers } = data;

  // Member hatne par uske tasks kisi aur ko gaye / unassigned hue
  const reloadTasks = () => taskList.reload().catch(() => {});

  useProjectSocket(projectId, {
    onTaskCreated: taskList.add,
    onTaskUpdated: taskList.replace,
    onTaskDeleted: ({ taskId }) => taskList.drop(taskId),
    onProjectUpdated: data.setProject,
    // Project delete ho gaya ya mujhe project se nikal diya gaya
    onProjectDeleted: () => navigate("/projects", { replace: true }),
    onMemberAdded: (member) =>
      setMembers((prev) => [...prev.filter((m) => m.user?._id !== member.user?._id), member]),
    onMemberRoleUpdated: ({ userId, role }) => {
      setMembers((prev) => prev.map((m) => (m.user._id === userId ? { ...m, role } : m)));
      if (userId === currentUser?._id) data.setRole(role);
    },
    onMemberRemoved: ({ userId }) => {
      setMembers((prev) => prev.filter((m) => m.user._id !== userId));
      reloadTasks();
    },
  });

  if (data.loading) return <PageSkeleton />;
  if (!project) return <div className="text-center mt-20">Project not found</div>;

  const isAdmin = data.role === "admin";

  return (
    <div className="space-y-6">
      <ProjectHeader project={project} projectId={projectId}>
        {isAdmin && (
          <ProjectSettings projectId={projectId} project={project} onUpdated={data.setProject} />
        )}
      </ProjectHeader>

      <ProjectMembers
        projectId={projectId}
        projectName={project.name}
        members={members}
        isAdmin={isAdmin}
        currentUser={currentUser}
        onReload={data.reloadMembers}
        onRemoved={() => Promise.all([data.reloadMembers(), reloadTasks()])}
      />

      <ProjectTaskList
        projectId={projectId}
        tasks={taskList.tasks}
        members={members}
        isAdmin={isAdmin}
        currentUser={currentUser}
        onReload={taskList.reload}
        onMove={taskList.move}
        onRemove={taskList.remove}
        onPatch={taskList.patch}
      />

      <ProjectNotes
        projectId={projectId}
        notes={data.notes}
        isAdmin={isAdmin}
        onReload={data.reloadNotes}
      />

      <ActivityFeed projectId={projectId} />

      {/* Project group chat (neeche-right button) */}
      <ProjectChat
        projectId={projectId}
        projectName={project.name}
        currentUser={currentUser}
        isAdmin={isAdmin}
      />
    </div>
  );
}
