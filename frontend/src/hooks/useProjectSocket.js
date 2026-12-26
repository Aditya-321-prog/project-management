import { useEffect, useRef } from "react";
import socket from "../socket/socket";

// Socket event -> [handler ka naam, ye event isi project ka hai?]
// Task aur project ke events har member ko milte hain, chahe wo kisi aur project
// ka page khole baitha ho. Isliye pehle project check hota hai. Member wale events
// sirf is project ke room me aate hain, unme check ki zaroorat nahi.
const EVENTS = {
  "task-created": ["onTaskCreated", (data, id) => data.project?.toString() === id],
  "task-updated": ["onTaskUpdated", (data, id) => data.project?.toString() === id],
  "task-deleted": ["onTaskDeleted", (data, id) => data.projectId?.toString() === id],
  "project-updated": ["onProjectUpdated", (data, id) => data?._id === id],
  "project-deleted": ["onProjectDeleted", (data, id) => data.projectId?.toString() === id],
  "member-added": ["onMemberAdded", () => true],
  "member-role-updated": ["onMemberRoleUpdated", () => true],
  "member-removed": ["onMemberRemoved", () => true],
};

/**
 * Project ke live updates. Room join / leave aur listeners lagana-hatana yahin hota hai.
 *
 * useProjectSocket(projectId, { onTaskCreated: (task) => ..., ... })
 */
export default function useProjectSocket(projectId, handlers) {
  // Handlers har render me naye bante hain. ref me rakhne se listeners baar-baar
  // hatane-lagane nahi padte, aur hamesha taaza handler chalta hai.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    if (!projectId) return;

    socket.emit("join-project", projectId);

    const listeners = Object.entries(EVENTS).map(([event, [name, isMine]]) => {
      const listener = (data) => {
        if (isMine(data, projectId)) latest.current[name]?.(data);
      };
      socket.on(event, listener);
      return [event, listener];
    });

    return () => {
      listeners.forEach(([event, listener]) => socket.off(event, listener));
      socket.emit("leave-project", projectId);
    };
  }, [projectId]);
}
