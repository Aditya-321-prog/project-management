import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getProjectById, getProjectMembers } from "../services/projectService";
import { getTasks } from "../services/taskService";
import { getNotes } from "../services/noteService";

// ==========================================================
// Project page ka shuruaati data: project, mera role, members, notes
// (tasks bhi yahin se aate hain aur onTasks ko de diye jaate hain, taaki
// chaaron requests ek saath chalein aur page ek hi baar me poora dikhe)
// ==========================================================
export default function useProjectData(projectId, onTasks) {
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [role, setRole] = useState("");
  const [members, setMembers] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId) return;

    const load = async () => {
      try {
        const [projectRes, membersRes, tasksRes, notesRes] = await Promise.all([
          getProjectById(projectId),
          getProjectMembers(projectId),
          getTasks(projectId),
          getNotes(projectId),
        ]);
        setProject(projectRes.data.data.project);
        setRole(projectRes.data.data.currentUserRole);
        setMembers(membersRes.data.data);
        onTasks(tasksRes.data.data);
        setNotes(notesRes.data.data);
      } catch (error) {
        // Project nahi hai, ya main iska member nahi hoon
        if ([403, 404].includes(error.response?.status)) {
          navigate("/projects");
          return;
        }
        console.log(error);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [projectId, onTasks, navigate]);

  const reloadMembers = useCallback(async () => {
    const res = await getProjectMembers(projectId);
    setMembers(res.data.data);
  }, [projectId]);

  const reloadNotes = useCallback(async () => {
    const res = await getNotes(projectId);
    setNotes(res.data.data);
  }, [projectId]);

  return {
    project,
    setProject,
    role,
    setRole,
    members,
    setMembers,
    notes,
    loading,
    reloadMembers,
    reloadNotes,
  };
}
